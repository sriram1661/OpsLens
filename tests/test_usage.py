import unittest
from backend.main import clean, usage


class UsageTests(unittest.TestCase):
    def test_duplicate_and_conflict(self):
        row = dict(service="api", date="2026-10-01", region="west", requests=10,
                   errors=1, cost_usd=7, p95_ms=20)
        result = clean([row, row, dict(row, service="API", requests=100)])
        self.assertEqual(result["records"], [row])
        self.assertEqual(len(result["issues"]), 2)

    def test_source_coverage_and_partial_metrics(self):
        rows = usage()["records"]
        self.assertEqual(len(rows), 239)
        self.assertEqual(len({r["service"] for r in rows}), 8)
        self.assertEqual(sum(r["p95_ms"] is None for r in rows), 2)
        self.assertEqual([r["requests"] for r in rows if r["cost_usd"] is None], [273809])
