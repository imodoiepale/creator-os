"""usage meter helpers (orchestrator/common.py): claude_usage() and record_usage() never break the pipeline.
Run: python -m pytest deploy/vps/tests/test_usage.py  (or python deploy/vps/tests/test_usage.py)"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "orchestrator"))
from common import claude_usage, record_usage  # noqa: E402


def test_claude_usage():
    res = {"total_cost_usd": 1.25, "usage": {"input_tokens": 10, "cache_creation_input_tokens": 5,
                                             "cache_read_input_tokens": 100, "output_tokens": 7}}
    assert claude_usage(res) == {"tokens_in": 15, "tokens_out": 7, "cached_tokens": 100, "usd": 1.25}
    assert claude_usage({}) == {"tokens_in": 0, "tokens_out": 0, "cached_tokens": 0, "usd": 0}


def test_record_usage_swallows_db_errors():
    class Boom:
        def execute(self, *a):
            raise RuntimeError("db down")
    record_usage(Boom(), "runpod", "render", gpu_s=3)  # must not raise


def test_record_usage_args():
    seen = []

    class Db:
        def execute(self, sql, params):
            seen.append(params)
    record_usage(Db(), "claude", "plan", piece_id="p", source_id="s", tokens_in=3.7, usd=0.5)
    p = seen[0]
    assert p[0] is None and p[1] == "p" and p[2] == "s" and p[3] == "p"   # brand, then piece/source lookups
    assert p[5:8] == ("claude", None, "plan") and p[8] == 3 and p[13] == 0.5


if __name__ == "__main__":
    test_claude_usage(); test_record_usage_swallows_db_errors(); test_record_usage_args()
    print("test_usage: ok")
