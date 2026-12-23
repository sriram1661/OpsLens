import base64
import csv
import io
import json
from pathlib import Path
import subprocess
import unittest

from openpyxl import load_workbook

from backend.main import usage


class ExportTests(unittest.TestCase):
    def test_filtered_exports(self):
        rows = [row for row in usage()["records"]
                if row["service"] == "media-resize" and row["region"] == "us-east-1"
                and "2026-10-04" <= row["date"] <= "2026-10-06"]
        self.assertEqual(len(rows), 3)
        self.assertIsNone(rows[1]["p95_ms"])
        script = """
            import {exportBlob} from './exports.mjs'
            import {readFileSync} from 'node:fs'
            const rows = JSON.parse(readFileSync(0, 'utf8'))
            for (const format of ['json','csv','xlsx']) {
              const blob = await exportBlob(rows,format)
              console.log(Buffer.from(await blob.arrayBuffer()).toString('base64'))
            }
        """
        output = subprocess.check_output(
            ["node", "--input-type=module", "-e", script],
            input=json.dumps(rows).encode(), cwd=Path(__file__).resolve().parents[1] / "frontend" / "src" / "lib")
        data, text, workbook = map(base64.b64decode, output.splitlines())
        self.assertEqual(json.loads(data), rows)
        self.assertEqual(list(csv.DictReader(io.StringIO(text.decode()))),
                         [{k: "" if v is None else str(v) for k,v in r.items()} for r in rows])
        sheet = load_workbook(io.BytesIO(workbook)).active
        header, *values = sheet.values
        self.assertEqual([dict(zip(header, row)) for row in values], rows)

    def test_pdf_service_comparison_and_filters(self):
        from pypdf import PdfReader
        script = """
            import {exportBlob} from './exports.mjs'
            import {summarize,comparisonChart} from './dashboard.mjs'
            import {readFileSync} from 'node:fs'
            const rows = JSON.parse(readFileSync(0, 'utf8'))
            const dates = [...new Set(rows.map(r=>r.date))].sort()
            const begin='2026-10-15', end='2026-10-30'
            const selected=['search','auth-api','reports'], query='ap-s'
            const report={...summarize(rows,dates,begin,end,selected,query),
                          begin,end,selected,query,filename:'demo.csv'}
            const assert = (await import('node:assert/strict')).default
            for(const metric of [0,1,2,3]){
              const chart=comparisonChart(report.comparison,metric,report.days)
              assert.deepEqual(chart.lines.map(line=>line.name),['auth-api','search'])
              assert.equal(new Set(chart.lines.map(line=>line.color)).size,2)
              for(const line of chart.lines){
                const first=report.rows.find(r=>r.service===line.name&&r.date===begin)
                assert.equal(line.values.get(0)??null,[first.requests,100*first.errors/first.requests,first.cost_usd,first.p95_ms][metric])
              }
            }
            const full=summarize(rows,dates,dates[0],end,['auth-api','search'])
            const latency=comparisonChart(full.comparison,3,full.days)
            assert.equal(latency.lines[0].segments.length,2)
            assert.equal(latency.lines[0].values.has(14),false)
            assert.equal(latency.lines[1].values.get(29),1389)
            assert.equal(summarize(rows,dates,end,end,['search']).series[0][3],1389)
            const cost=comparisonChart(full.comparison,2,full.days)
            assert.equal(cost.lines[1].values.has(8),false)
            assert.equal(cost.lines[1].segments.length,2)
            assert.equal(summarize(rows,dates,begin,end,['auth-api']).comparison.length,0)
            assert.equal(summarize(rows,dates,begin,end).comparison.length,0)
            console.log(JSON.stringify(report.rows))
            const blob=await exportBlob(report.rows,'pdf',report)
            console.log(Buffer.from(await blob.arrayBuffer()).toString('base64'))
        """
        records = usage()["records"]
        output = subprocess.check_output(
            ["node", "--input-type=module", "-e", script],
            input=json.dumps(records).encode(), cwd=Path(__file__).resolve().parents[1] / "frontend" / "src" / "lib")
        rows, encoded = output.splitlines()
        expected = [r for r in records if r["service"] in ("search", "auth-api")
                    and r["date"] >= "2026-10-15"]
        self.assertEqual(json.loads(rows), expected)
        pdf = PdfReader(io.BytesIO(base64.b64decode(encoded)))
        self.assertEqual(pdf.metadata.title, "OpsLens service usage report")
        text = pdf.pages[0].extract_text()
        self.assertIn("OpsLens", text)
        for label in ("demo.csv", "Daily trends", "P95 latency", "Service comparison", "Service breakdown", "Needs attention",
                      "2.70%", "6,279,796", "ap-southeast-1", "ap-south-1"):
            self.assertIn(label, text)
        self.assertNotIn("eu-west-1", text)
