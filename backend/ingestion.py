"""Convert supported uploads to the same seven columns before cleaning."""
import csv
import io
import json
import math
import re
import zipfile
from datetime import date, datetime
from pathlib import Path

from fastapi import HTTPException
from python_calamine import CalamineWorkbook

MAX_BYTES = 4_000_000
MAX_ROWS = 10000
EXAMPLE = dict(date="2026-10-01", service="auth-api", region="ap-south-1",
               requests=179502, errors=263, p95_ms=89, cost_usd=39.13)
FIELDS = list(EXAMPLE)
NOTES = [
    "YYYY-MM-DD or a native Excel date",
    "Nonempty service name",
    "Nonempty region name",
    "Whole number, zero or more",
    "Whole number from 0 to requests",
    "Nonnegative milliseconds, blank or null if unknown",
    "USD amount. Negative values are flagged and excluded",
]
SCHEMA = {"example": EXAMPLE, "fields": dict(zip(FIELDS, NOTES)), "maxBytes": MAX_BYTES}
CSV_SAMPLE = ",".join(FIELDS) + "\n" + ",".join(map(str, EXAMPLE.values()))
GUIDE = f"""Upload a single JSON array, UTF-8 CSV, or Excel workbook (.xlsx or .xls).
Use exactly these seven fields. CSV and the first Excel sheet start with a header row.
Maximum {MAX_BYTES // 1_000_000} MB ({MAX_BYTES:,} bytes) and 10,000 records. Use values instead of spreadsheet formulas.

| Field | Expected value |
|---|---|
""" + "\n".join(f"| {key} | {note} |" for key, note in SCHEMA["fields"].items()) + f"""

**JSON example**
```json
{json.dumps([EXAMPLE], indent=2)}
```
**CSV example and Excel column order**
```csv
{CSV_SAMPLE}
```
Returns cleaned records and data quality notes. Service names are lowercased.
The first row per date, service and region wins. Missing days are never filled with zero.
"""


def check_fields(keys, location):
    if len(keys) != len(FIELDS) or set(keys) != set(FIELDS):
        missing = ", ".join(k for k in FIELDS if k not in keys)
        hint = f" Missing {missing}." if missing else " Remove extra or repeated fields."
        raise HTTPException(422, f"{location} must contain exactly seven fields.{hint}")


def spreadsheet(raw, ext):
    if ext == ".xlsx":
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            if "xl/workbook.xml" not in archive.namelist():
                raise ValueError()
            if sum(item.file_size for item in archive.infolist()) > 32 * 1024**2:
                raise HTTPException(413, "Expanded workbook exceeds 32 MiB.")
    elif not raw.startswith(bytes.fromhex("D0CF11E0A1B11AE1")):
        raise ValueError()
    with CalamineWorkbook.from_filelike(io.BytesIO(raw)) as book:
        sheet = book.get_sheet_by_index(0)
        if sheet.width != len(FIELDS) or sheet.height > MAX_ROWS + 1:
            raise HTTPException(422, "The first sheet needs seven columns and at most 10,000 data rows.")
        return sheet.to_python()


def validate(row, number, tabular):
    def invalid(field, note):
        raise HTTPException(422, f"Row {number}, {field} — {note}.")

    day = row["date"]
    if isinstance(day, datetime):
        day = day.date()
    if isinstance(day, date):
        day = day.isoformat()
    try:
        if not isinstance(day, str) or date.fromisoformat(day).isoformat() != day:
            raise ValueError()
    except ValueError:
        invalid("date", "use a valid YYYY-MM-DD date")
    result = {"date": day}
    for field in ("service", "region"):
        text = row[field]
        if not isinstance(text, str) or not text.strip() or not text.isprintable():
            invalid(field, "enter a nonempty text value")
        result[field] = text.strip()
    for field in FIELDS[3:]:
        value = row[field]
        if field == "p95_ms" and (value is None or (tabular and value == "")):
            result[field] = None
            continue
        if tabular and isinstance(value, str) and re.fullmatch(r"[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?", value.strip()):
            value = float(value)
        if type(value) not in (int, float) or abs(value) > 2**53-1 or not math.isfinite(value):
            invalid(field, "enter a finite number within the supported range")
        if field != "cost_usd" and value < 0:
            invalid(field, "negative values are invalid")
        if field in ("requests", "errors"):
            if int(value) != value:
                invalid(field, "enter a whole number")
            value = int(value)
        result[field] = value
    if result["errors"] > result["requests"]:
        invalid("errors", "cannot exceed requests")
    return result


def unique_keys(pairs):
    row = dict(pairs)
    if len(row) != len(pairs):
        raise HTTPException(422, "Remove repeated JSON field names.")
    return row


def parse_upload(filename, raw):
    ext = Path(filename or "").suffix.lower()
    if ext not in {".json", ".csv", ".xls", ".xlsx"}:
        raise HTTPException(415, "Choose a JSON, CSV, XLS or XLSX file.")
    if not raw:
        raise HTTPException(422, "The file is empty.")
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, f"Choose a file up to {MAX_BYTES // 1_000_000} MB.")
    try:
        if ext == ".json":
            items = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique_keys)
            if not isinstance(items, list):
                raise HTTPException(422, "JSON must contain an array of usage objects.")
            source = enumerate(items, 1)
        else:
            if ext == ".csv":
                table = csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)
            else:
                table = iter(spreadsheet(raw, ext))
            header = [str(k).strip() for k in next(table)]
            check_fields(header, "Header")
            source = ((i, dict(zip(header, cells, strict=True)))
                      for i, cells in enumerate(table, 2) if any(c != "" for c in cells))
        rows = []
        for i, row in source:
            if len(rows) >= MAX_ROWS:
                raise HTTPException(413, "Upload at most 10,000 records.")
            if not isinstance(row, dict):
                raise HTTPException(422, f"Row {i} must be a JSON object.")
            check_fields(row, f"Row {i}")
            rows.append(validate(row, i, ext != ".json"))
        if not rows:
            raise HTTPException(422, "Include at least one data row.")
        return rows
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(422, f"Cannot read {ext} data. Check the file format and row structure.") from exc
