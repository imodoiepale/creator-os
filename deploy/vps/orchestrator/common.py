"""Shared helpers for the orchestrator and the dan-autopilot skill script: db, storage, alerts."""
from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import shutil
import time
from pathlib import Path

import psycopg
import requests
from psycopg.rows import dict_row

log = logging.getLogger("common")

STATE_SQL = """CREATE TABLE IF NOT EXISTS autopilot_state (
  key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())"""


def connect() -> psycopg.Connection:
    return psycopg.connect(os.environ["DATABASE_URL"], autocommit=True, row_factory=dict_row)


# ------------------------------------------------------------------ storage: R2, or a local folder in tests
class Storage:
    """R2 via the S3 API. STORAGE_DIR=/path swaps it for a local folder (mock mode)."""

    def __init__(self) -> None:
        self.local = os.environ.get("STORAGE_DIR")
        if self.local:
            Path(self.local).mkdir(parents=True, exist_ok=True)
            return
        import boto3
        from botocore.config import Config

        self.bucket = os.environ["R2_BUCKET"]
        self.s3 = boto3.client(
            "s3",
            endpoint_url=f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
            aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
            aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
            region_name="auto",
            config=Config(retries={"max_attempts": 8, "mode": "adaptive"}),
        )

    def _p(self, key: str) -> Path:
        return Path(self.local, key)

    def presign(self, key: str, seconds: int = 600) -> str:
        """A short-lived GET URL (ffprobe reads only the header of a multi-GB raw file); a path in mock mode."""
        if self.local:
            return str(self._p(key))
        return self.s3.generate_presigned_url("get_object", Params={"Bucket": self.bucket, "Key": key}, ExpiresIn=seconds)

    def put_file(self, path: str, key: str) -> None:
        if self.local:
            self._p(key).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, self._p(key))
        else:
            self.s3.upload_file(str(path), self.bucket, key)

    def put_bytes(self, data: bytes, key: str) -> None:
        if self.local:
            self._p(key).parent.mkdir(parents=True, exist_ok=True)
            self._p(key).write_bytes(data)
        else:
            self.s3.put_object(Bucket=self.bucket, Key=key, Body=data)

    def get_file(self, key: str, path: str) -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        if self.local:
            shutil.copyfile(self._p(key), path)
        else:
            self.s3.download_file(self.bucket, key, str(path))

    def get_bytes(self, key: str) -> bytes | None:
        try:
            if self.local:
                return self._p(key).read_bytes()
            return self.s3.get_object(Bucket=self.bucket, Key=key)["Body"].read()
        except Exception:  # noqa: BLE001 - missing key = None
            return None

    def exists(self, key: str) -> bool:
        if self.local:
            return self._p(key).exists()
        try:
            self.s3.head_object(Bucket=self.bucket, Key=key)
            return True
        except Exception:  # noqa: BLE001
            return False


# ------------------------------------------------------------------ alerts: Hermes webhook, Telegram fallback
def alert(text: str) -> None:
    """Send one operator alert to Dan's Telegram and WhatsApp chats. Never raises.

    Telegram: 1) Hermes webhook route `dan-alerts` (deliver_only, no LLM tokens), HMAC-signed;
              2) if Hermes is down or not set up yet, the Telegram Bot API directly.
    WhatsApp: the wa-bridge /notify endpoint -> every chat in WA_ALERT_JIDS (Evolution API).
    Always:   the orchestrator log, and ALERT_LOG file if set (tests).
    """
    log.warning("ALERT: %s", text)
    if os.environ.get("ALERT_LOG"):
        with open(os.environ["ALERT_LOG"], "a") as fh:
            fh.write(text.replace("\n", " | ") + "\n")
    _whatsapp(text)
    _telegram(text)


def _whatsapp(text: str) -> None:
    url, token = os.environ.get("WA_NOTIFY_URL"), os.environ.get("WA_BRIDGE_TOKEN")
    if not (url and token):
        return
    try:
        r = requests.post(url, json={"text": text}, headers={"X-Bridge-Token": token}, timeout=15)
        if r.status_code >= 300:
            log.warning("whatsapp bridge answered %s", r.status_code)
    except requests.RequestException as e:
        log.warning("whatsapp bridge unreachable: %s", type(e).__name__)


def _telegram(text: str) -> None:
    url, secret = os.environ.get("HERMES_WEBHOOK_URL"), os.environ.get("HERMES_WEBHOOK_SECRET")
    if url and secret:
        body = json.dumps({"text": text, "message": text, "source": "dan-autopilot"}).encode()
        ts = str(int(time.time()))
        sig = hmac.new(secret.encode(), f"{ts}.".encode() + body, hashlib.sha256).hexdigest()
        try:
            r = requests.post(url, data=body, timeout=10, headers={
                "Content-Type": "application/json", "X-Webhook-Timestamp": ts,
                "X-Webhook-Signature-V2": sig})
            if r.status_code < 300:
                return
            log.warning("hermes webhook answered %s", r.status_code)
        except requests.RequestException as e:
            log.warning("hermes webhook unreachable: %s", e)
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    chat = os.environ.get("TELEGRAM_ALERT_CHAT_ID") or os.environ.get("TELEGRAM_CHAT_ID")
    if token and chat:
        try:
            requests.post(f"https://api.telegram.org/bot{token}/sendMessage",
                          json={"chat_id": chat, "text": text, "disable_web_page_preview": True},
                          timeout=10)
        except requests.RequestException as e:
            log.warning("telegram fallback failed: %s", type(e).__name__)


# ------------------------------------------------------------------ usage meter (schema.sql usage_events)
def record_usage(db, provider: str, kind: str, *, job_id=None, piece_id=None, source_id=None, brand=None,
                 model=None, tokens_in=0, tokens_out=0, cached_tokens=0, gpu_s=0, chars=0, usd=0, est=False) -> None:
    """One usage_events row (its trigger NOTIFYs the app's live meter). Brand comes from the piece or source when
    not given. Never raises: a meter must not stop the pipeline."""
    try:
        db.execute(
            "INSERT INTO usage_events (brand, piece_id, job_id, provider, model, kind, tokens_in, tokens_out, "
            "cached_tokens, gpu_s, chars, usd, est) VALUES (coalesce(%s, (SELECT brand FROM pieces WHERE id=%s), "
            "(SELECT brand FROM sources WHERE id=%s)), %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (brand, piece_id, source_id, piece_id, job_id, provider, model, kind, int(tokens_in or 0),
             int(tokens_out or 0), int(cached_tokens or 0), float(gpu_s or 0), int(chars or 0), float(usd or 0), est))
    except Exception as e:  # noqa: BLE001
        log.warning("usage_events insert failed (%s %s): %s", provider, kind, e)


def claude_usage(res: dict) -> dict:
    """Token counts from a `claude -p --output-format json|stream-json` result object (its `usage` totals)."""
    u = res.get("usage") or {}
    return {"tokens_in": (u.get("input_tokens") or 0) + (u.get("cache_creation_input_tokens") or 0),
            "tokens_out": u.get("output_tokens") or 0, "cached_tokens": u.get("cache_read_input_tokens") or 0,
            "usd": res.get("total_cost_usd") or 0}
