"""RunPod serverless client and a mock for local tests.

Queue API  https://api.runpod.ai/v2/<endpoint>: /run, /status/<id>, /cancel/<id>, /health, /purge-queue
Management https://api.runpod.io/v2/serverless/<endpoint>: PATCH {"workers": {"max": N}} (the hard stop)
(The old rest.runpod.io v1 API is retired.) /status returns executionTime and delayTime in ms.

The request we send is {"input": <job.json> + {"bundle_key": "bundles/<job_id>.tar.gz" | null}}.
The worker (lane B, deploy/runpod/) returns, as `output`:
    {"job_id", "ok": bool, "outputs": [{"path", "r2_key"}...], "seconds": n, "log_tail": "...",
     "qa": {...optional, same as out/qa.json}}
"""
from __future__ import annotations

import json
import os
import time
import uuid

import requests

TERMINAL = {"COMPLETED", "FAILED", "CANCELLED", "TIMED_OUT"}


class RunPod:
    def __init__(self) -> None:
        self.endpoint = os.environ["RUNPOD_ENDPOINT_ID"]
        self.base = f"https://api.runpod.ai/v2/{self.endpoint}"
        self.mgmt = f"https://api.runpod.io/v2/serverless/{self.endpoint}"
        self.h = {"Authorization": f"Bearer {os.environ['RUNPOD_API_KEY']}",
                  "Content-Type": "application/json"}

    def health(self) -> dict:
        """{"jobs": {"inQueue", "inProgress", ...}, "workers": {"idle", "running", ...}}"""
        r = requests.get(f"{self.base}/health", headers=self.h, timeout=30)
        r.raise_for_status()
        return r.json()

    def set_max_workers(self, n: int) -> None:
        """Hard stop (n=0) or restore. The API key needs the serverless:write scope."""
        r = requests.patch(self.mgmt, headers=self.h, timeout=30, json={"workers": {"max": int(n)}})
        r.raise_for_status()

    def set_idle_timeout(self, seconds: int) -> None:
        """Keep workers warm between the renders of one batch (no new cold start per render), short again after."""
        r = requests.patch(self.mgmt, headers=self.h, timeout=30, json={"workers": {"idleTimeout": int(seconds)}})
        r.raise_for_status()

    def purge_queue(self) -> int:
        """Drops jobs still waiting in RunPod's queue (running jobs continue)."""
        r = requests.post(f"{self.base}/purge-queue", headers=self.h, timeout=30)
        r.raise_for_status()
        return int(r.json().get("removed") or 0)

    def run(self, job_input: dict) -> str:
        timeout_ms = int(job_input.get("timeout_s") or 3600) * 1000
        r = requests.post(f"{self.base}/run", headers=self.h, timeout=30,
                          json={"input": job_input, "policy": {"executionTimeout": timeout_ms}})
        r.raise_for_status()
        return r.json()["id"]

    def status(self, run_id: str) -> dict:
        r = requests.get(f"{self.base}/status/{run_id}", headers=self.h, timeout=30)
        if r.status_code == 404:
            return {"status": "FAILED", "error": "unknown RunPod job id (expired?)"}
        r.raise_for_status()
        return r.json()

    def cancel(self, run_id: str) -> None:
        try:
            requests.post(f"{self.base}/cancel/{run_id}", headers=self.h, timeout=30)
        except requests.RequestException:
            pass


class MockRunPod:
    """Pretends to be the 5090 worker: after MOCK_RUNPOD_DELAY_S it 'renders' by writing small
    placeholder files to storage. MOCK_QA_FAIL_FIRST=1 makes the first render of every piece fail
    QA once, to exercise the retry path; MOCK_QA_FAIL_ALWAYS=1 fails every render (parking path)."""

    def __init__(self, storage) -> None:
        self.store = storage
        self.delay = float(os.environ.get("MOCK_RUNPOD_DELAY_S", "2"))
        self.qa_fail_first = os.environ.get("MOCK_QA_FAIL_FIRST") == "1"
        self.jobs: dict[str, tuple[float, dict]] = {}
        self.seen_pieces: set[str] = set()
        # workers stay "up" after the queue drains until the max is set to 0 (to test the hard stop)
        self.max_workers = int(os.environ.get("RUNPOD_MAX_WORKERS", "10"))
        self.workers_up = 0
        self.log_path = os.environ.get("MOCK_RUNPOD_LOG")

    def _log(self, line: str) -> None:
        if self.log_path:
            with open(self.log_path, "a") as fh:
                fh.write(line + "\n")

    def run(self, job_input: dict) -> str:
        if self.max_workers == 0:
            raise RuntimeError("mock: endpoint max workers is 0, nothing would ever run")
        rid = "mock-" + uuid.uuid4().hex[:12]
        self.jobs[rid] = (time.time(), job_input)
        self.workers_up = min(self.max_workers, max(self.workers_up, len(self.jobs)))
        self._log(f"run {job_input.get('kind')} {job_input.get('piece_id') or ''}".rstrip())
        return rid

    def cancel(self, run_id: str) -> None:
        self.jobs.pop(run_id, None)

    def health(self) -> dict:
        busy = len(self.jobs)
        return {"jobs": {"inQueue": 0, "inProgress": busy, "completed": 0, "failed": 0, "retried": 0},
                "workers": {"idle": max(0, self.workers_up - busy), "running": min(busy, self.workers_up)}}

    def set_max_workers(self, n: int) -> None:
        self.max_workers = int(n)
        if n == 0:
            self.workers_up = 0
        self._log(f"max_workers {n}")

    def purge_queue(self) -> int:
        self._log("purge")
        return 0

    def status(self, run_id: str) -> dict:
        if run_id not in self.jobs:
            return {"status": "FAILED", "error": "unknown RunPod job id (expired?)"}
        t0, job = self.jobs[run_id]
        if time.time() - t0 < self.delay:
            return {"id": run_id, "status": "IN_PROGRESS"}
        del self.jobs[run_id]
        return {"id": run_id, "status": "COMPLETED", "output": self._execute(job),
                "executionTime": int(self.delay * 1000), "delayTime": 200}

    def _execute(self, job: dict) -> dict:
        for inp in job.get("inputs", []):
            if not self.store.exists(inp["r2_key"]):
                return {"job_id": job["job_id"], "ok": False, "outputs": [], "seconds": 0,
                        "log_tail": f"missing input {inp['r2_key']}"}
        if job.get("bundle_key") and not self.store.exists(job["bundle_key"]):
            return {"job_id": job["job_id"], "ok": False, "outputs": [], "seconds": 0,
                    "log_tail": f"missing bundle {job['bundle_key']}"}
        qa = None
        if job["kind"] == "tts":
            words = [{"w": w, "s": i * 0.4, "e": i * 0.4 + 0.35}
                     for i, w in enumerate(str((job.get("tts") or {}).get("text", "")).split())]
            for out in job.get("outputs", []):
                body = json.dumps(words).encode() if out["path"].endswith(".json") else b"RIFF mock voice"
                self.store.put_bytes(body, out["r2_key"])
            self._log(f"tts done {job.get('piece_id')}")
        elif job["kind"] == "transcribe":
            words = [{"word": w, "start": i * 0.4, "end": i * 0.4 + 0.35}
                     for i, w in enumerate("the mind is a guest house every morning a new arrival".split())]
            self.store.put_bytes(json.dumps({"language": "en", "duration": 4.4,
                                             "segments": [{"start": 0, "end": 4.4, "words": words,
                                                           "text": " ".join(w["word"] for w in words)}]}).encode(),
                                 job["outputs"][0]["r2_key"])
        else:
            pid = job.get("piece_id") or "x"
            fail = (self.qa_fail_first and pid not in self.seen_pieces) or os.environ.get("MOCK_QA_FAIL_ALWAYS") == "1"
            self.seen_pieces.add(pid)
            qa = {"pass": not fail, "failures": ["freeze 3.2s at 00:41"] if fail else [],
                  "duration_s": 74.5, "lufs": -14.1}
            for out in job.get("outputs", []):
                body = json.dumps(qa).encode() if out["path"].endswith("qa.json") else b"MOCK " + out["path"].encode()
                self.store.put_bytes(body, out["r2_key"])
        return {"job_id": job["job_id"], "ok": True, "outputs": job.get("outputs", []),
                "seconds": round(self.delay, 1), "log_tail": "mock worker ok", "qa": qa}
