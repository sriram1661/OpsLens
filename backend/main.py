import json
from pathlib import Path

from fastapi import FastAPI, UploadFile
from fastapi.openapi.docs import get_redoc_html, get_swagger_ui_html
from fastapi.responses import FileResponse, RedirectResponse
from .ingestion import GUIDE, MAX_BYTES, SCHEMA, parse_upload
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "frontend" / "public"
app = FastAPI(title="OpsLens", docs_url=None, redoc_url=None)


@app.get("/docs", include_in_schema=False)
def swagger_docs():
    return get_swagger_ui_html(openapi_url=app.openapi_url, title=f"{app.title} API · Swagger UI",
                               swagger_favicon_url="/opslens.svg")


@app.get("/redoc", include_in_schema=False)
def redoc_docs():
    return get_redoc_html(openapi_url=app.openapi_url, title=f"{app.title} API · ReDoc",
                          redoc_favicon_url="/opslens.svg")


def clean(rows):
    records, issues = [], []
    seen = {}
    for row in rows:
        r = dict(row, service=row["service"].strip().lower())
        key = (r["date"], r["service"], r["region"])
        label = f'{r["date"]} · {row["service"]}'
        if key in seen:
            reason = "Exact duplicate" if seen[key] == r else "Conflicting service entry"
            issues.append(f"{label} — {reason} excluded. Kept the first record.")
            continue
        seen[key] = r.copy()
        if r["cost_usd"] < 0:
            issues.append(f'{label} — Negative cost (-${abs(r["cost_usd"]):.2f}) excluded pending review.')
            r["cost_usd"] = None
        if r["p95_ms"] is None:
            issues.append(f"{label} — Missing p95 omitted from latency averages.")
        records.append(r)

    coverage = {}
    names = set()
    for r in records:
        names.add(r["service"])
        coverage.setdefault(r["date"], set()).add(r["service"])
    for day, present in sorted(coverage.items()):
        absent = len(names) - len(present)
        if absent > 10:
            issues.append(f"{day} — {absent} services missing. No usage inferred.")
        elif absent:
            for service in sorted(names - present):
                issues.append(f"{day} · {service} — Missing day. No usage inferred.")
    return {"records": records, "issues": issues}


data = clean(json.loads((ROOT / "data" / "service-usage.json").read_text(encoding="utf-8")))


@app.get("/api/usage")
def usage():
    return data


@app.get("/api/schema")
def schema():
    return SCHEMA


@app.post("/api/upload", description=GUIDE, responses={
    413: {"description": "File or row limit exceeded"},
    415: {"description": "Unsupported file extension"},
    422: {"description": "Unreadable data, invalid schema or invalid field value"},
})
def upload(file: UploadFile):
    rows = parse_upload(file.filename, file.file.read(MAX_BYTES + 1))
    return clean(rows)


@app.get("/", include_in_schema=False)
def home():
    return RedirectResponse("/reference")


@app.get("/reference", include_in_schema=False)
@app.get("/upload", include_in_schema=False)
@app.get("/results", include_in_schema=False)
def page():
    return FileResponse(PUBLIC / "index.html")


app.mount("/", StaticFiles(directory=PUBLIC, html=True))
