import csv
import io
import json
import unittest
from datetime import date
from fastapi.testclient import TestClient
from openpyxl import Workbook
from backend.main import app, usage
from backend.ingestion import EXAMPLE, FIELDS


class UploadTests(unittest.TestCase):
    client = TestClient(app)

    def post(self, name, content):
        return self.client.post("/api/upload", files={"file": (name, content)})

    def test_upload_limit(self):
        limit = self.client.get("/api/schema").json()["maxBytes"]
        self.assertEqual(limit, 4_000_000)
        payload = json.dumps([EXAMPLE]).encode().ljust(limit)
        self.assertEqual(self.post("usage.json", payload).status_code, 200)
        rejected = self.post("usage.json", payload + b" ")
        self.assertEqual(rejected.status_code, 413)
        self.assertIn("4 MB", rejected.json()["detail"])

    def test_equivalent_cleaning(self):
        records = [EXAMPLE, EXAMPLE, dict(EXAMPLE, service="AUTH-API", requests=900),
                   dict(EXAMPLE, date="2026-10-02", p95_ms=None, cost_usd=-3)]
        csvfile = io.StringIO()
        writer = csv.DictWriter(csvfile, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(records)
        workbook = Workbook()
        sheet = workbook.active
        sheet.append(FIELDS)
        for record in records:
            sheet.append([date.fromisoformat(record["date"]), *list(record.values())[1:]])
        binary = io.BytesIO()
        workbook.save(binary)
        baseline = usage()
        for name, content in [("test.json", json.dumps(records)), ("test.csv", csvfile.getvalue()),
                              ("test.xlsx", binary.getvalue())]:
            with self.subTest(name=name):
                res = self.post(name, content)
                self.assertEqual(res.status_code, 200, res.text)
                data = res.json()
                self.assertEqual(data["records"], [EXAMPLE, dict(records[-1], cost_usd=None)])
                self.assertEqual(len(data["issues"]), 4)
        self.assertEqual(self.client.get("/api/usage").json(), baseline)

    def test_excel_sample_round_trip(self):
        response = self.client.get("/usage-sample.xlsx")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["content-type"],
                         "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        result = self.post("usage-sample.xlsx", response.content)
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json(), {"records": [EXAMPLE], "issues": []})

    def test_invalid_uploads(self):
        for name, content, code in [
            ("data.txt", "text", 415), ("data.csv", "bad,header\nx,y", 422),
            ("data.xlsx", "not excel", 422), ("data.xls", "not excel", 422),
            ("data.json", "[]", 422), ("data.json", "{}", 422),
            ("data.json", json.dumps([dict(EXAMPLE, errors=-1)]), 422),
            ("data.json", json.dumps([dict(EXAMPLE, date="2025-02-29")]), 422),
            ("data.json", json.dumps([dict(EXAMPLE, requests=True)]), 422)]:
            with self.subTest(content=content):
                result = self.post(name, content)
                self.assertEqual(result.status_code, code)
                self.assertTrue(result.json()["detail"])

    def test_branding(self):
        self.assertEqual(self.client.get("/openapi.json").json()["info"]["title"], "OpsLens")
        for path in ("/docs", "/redoc", "/reference", "/upload", "/results"):
            page = self.client.get(path).text
            self.assertIn("<title>OpsLens", page)
            self.assertIn("/opslens.svg", page)
        self.assertEqual(self.client.get("/opslens.svg").status_code, 200)

    def test_route_loader(self):
        for path in ("/reference", "/upload", "/results"):
            with self.subTest(path=path):
                page = self.client.get(path).text
                self.assertIn('role="status" aria-label="Loading OpsLens"', page)
                self.assertIn('class="lensRing"', page)
                self.assertNotIn("Loading service data", page)

    def test_reference_and_docs(self):
        for path in ["/reference", "/upload", "/results"]:
            self.assertEqual(self.client.get(path).status_code, 200)
        self.assertEqual(self.client.get("/api/schema").json()["example"], EXAMPLE)
        doc = self.client.get("/openapi.json").json()["paths"]["/api/upload"]["post"]
        self.assertIn("auth-api", doc["description"])
        with open("data/service-usage.json", "rb") as f:
            self.assertEqual(self.post("usage.json", f.read()).json(), usage())

