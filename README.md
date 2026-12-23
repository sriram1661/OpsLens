# OpsLens

OpsLens is a React and FastAPI dashboard for reviewing service traffic, reliability, latency and cost. Explore 30 days of data for eight services in [service-usage.json](data/service-usage.json), or upload your own data for a separate analysis.

## Run locally

Install Node.js 20+ with npm and Python 3.11+ with pip and venv. From the project root, run

```sh
npm start
```

In Windows PowerShell, use `npm.cmd start` if script execution is restricted. The launcher creates a local Python environment, installs dependencies, builds React and starts FastAPI. The first run needs internet access.

Open [OpsLens](http://127.0.0.1:8000) once the server starts. Press **Ctrl+C** in the terminal to stop it. Restart after changing the source or replacing the reference file.

## Deploy on Vercel

Import the GitHub repository with the repository root as the project directory. Use the FastAPI preset and leave the output directory unset. The root `requirements.txt` loads the backend dependencies. Vercel runs `npm ci && npm run build` and loads the FastAPI application from `app.py`. Keep using `npm start` for local development.

Check `/reference`, `/docs` and a sample upload at `/upload` after deploying. The 4 MB file limit leaves room for multipart headers. Compressed workbooks can produce much larger JSON responses. Split the data if results exceed [Vercel's response limit](https://vercel.com/docs/functions/limitations).

The app has no built-in authentication. A public deployment exposes the reference dataset and upload endpoint. Use sample data or restrict access before handling private records.

## Project layout

Run the commands in this guide from the repository root.

```text
backend/             FastAPI routes, ingestion and Python requirements
data/                Reference usage data
frontend/
  public/            HTML, CSS, logo, sample workbook and generated app.js
  src/
    main.jsx         React entry point and dashboard
    components/      Service filter, comparison chart, upload and export UI
    lib/             Metrics, data exports and PDF generation
scripts/             One-command startup script
tests/               API, data quality and export tests
```

FastAPI serves static files from `frontend/public/`. Edit the React source under `frontend/src/` and run `npm run build` to regenerate the ignored JavaScript bundle.

## A morning review

1. Open [Reference](http://127.0.0.1:8000/reference). Check total requests, error rate and cost. Read **Needs attention** for a service worth investigating, or **Trend check** when no service meets the alert criteria.
2. Set an inclusive date range and search by service or region. In **All services**, select two or more services to compare. The cards summarize all matching records. **Reset** clears all filters.
3. In **Daily trends**, switch between requests, error rate, cost and P95 latency. The legend identifies each selected service by color. Hover, tap or use the arrow keys to inspect a date.
4. Sort **Service breakdown** to see which services contribute most. Open **Data quality** to review exclusions and missing readings across the full dataset.
5. Choose **Export** to save the filtered data or share a report.

Both dashboards support phone, tablet and desktop layouts. Use the sun or moon button in the navigation bar to switch themes.

## Analyze a file

Open [Upload](http://127.0.0.1:8000/upload). Choose **JSON**, **CSV** or **Excel** under **Sample schema** to preview, download or try a sample in that format. You can also drop a file onto the page or browse for one.

Select **Process file**. OpsLens shows progress while it reads the file, validates and cleans records, and prepares the dashboard. A successful upload opens [Results](http://127.0.0.1:8000/results) and replaces the previous result in that tab. The reference dataset stays unchanged.

The API processes uploads in memory. Results normally survive a refresh through browser session storage. If storage is unavailable or full, refreshing may lose the result. Export anything you want to keep before closing the tab.

### File requirements

Use a JSON array of objects, a UTF-8 CSV or an Excel workbook (`.xlsx` or `.xls`). For CSV and Excel, put headers in the first row. OpsLens reads the first worksheet only. Use values instead of formulas. The limits are **4 MB (4,000,000 bytes) per file**, **10,000 records** and **32 MiB of expanded XLSX contents**.

Each record must have exactly these seven fields.

| Field | Accepted value |
| --- | --- |
| `date` | `YYYY-MM-DD` or a native Excel date |
| `service` | Nonempty service name |
| `region` | Nonempty region name |
| `requests` | Whole number of requests, zero or more |
| `errors` | Whole number between zero and the request count |
| `p95_ms` | Nonnegative milliseconds, JSON `null` or a blank cell if unknown |
| `cost_usd` | Numeric USD amount. Negative amounts are flagged and excluded from cost totals. |

Try saving this example as `usage.csv` or use the [sample Excel workbook](frontend/public/usage-sample.xlsx).

```csv
date,service,region,requests,errors,p95_ms,cost_usd
2026-10-01,auth-api,ap-south-1,179502,263,89,39.13
```

## How to read the numbers

- **Error rate** is total errors divided by total requests, expressed as a percentage. With no requests, the rate is unavailable.
- **P95 latency** averages the available P95 readings for each day, separately per service in comparison mode. Missing readings leave gaps when no values remain. A combined 95th percentile would require the underlying latency distribution.
- **Card changes** compare the latest seven days with the previous seven. Shorter ranges use equal consecutive windows of up to seven days each. If coverage is incomplete on one day, both days in that pair are omitted from the comparison.
- **Service alerts** require complete comparison windows. A service qualifies if its average P95 rises by at least 50%, or if its error rate rises by at least 50% and at least 0.25 percentage points. Among qualifying services, OpsLens highlights the one with the highest recent error rate.

### Data quality

All formats share the same cleaning rules. OpsLens trims and lowercases service names, then keeps the first record for each date, service and region. It reports exact duplicates and conflicting rows separately. Missing service days stay missing. A missing latency or negative cost excludes only that measurement, preserving the other metrics.

The reference data yields **239 records** across eight services. Two P95 readings are missing and one negative cost is excluded pending review. The conflicting October 19 payments entry is excluded because its intended service is uncertain.

## Export options

Both **Reference** and **Results** apply the current service, date and search filters to every export.

| Format | Contents |
| --- | --- |
| JSON, CSV, Excel (`.xlsx`) | All matching cleaned records. Missing values appear as `null` in JSON and blank cells in CSV and Excel. |
| PDF | Active filters, summary metrics, all four daily charts, trend insight and the full sorted service breakdown. Comparisons use the dashboard colors and scales, with up to eight lines per page. |

Reports are generated in the browser.

## API

With the app running, open [Swagger UI](http://127.0.0.1:8000/docs) to try requests or [ReDoc](http://127.0.0.1:8000/redoc) to browse the contract.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/usage` | Return cleaned reference records and data quality issues. |
| `GET /api/schema` | Return field descriptions and a sample record. |
| `POST /api/upload` | Submit one multipart form field named `file` and receive cleaned records and issues. |

For example, submit the bundled workbook with curl. In Windows PowerShell, use `curl.exe`.

```sh
curl -F "file=@frontend/public/usage-sample.xlsx" http://127.0.0.1:8000/api/upload
```

Upload errors include a message in `detail`. HTTP 413 indicates a size or record limit, 415 an unsupported extension and 422 unreadable content, invalid fields or invalid values.

## Run the tests

Run the app once to install the runtime dependencies. The tests use the local Python environment and Node.js. They do not need a running server.

**Windows PowerShell**

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-test.txt
.\.venv\Scripts\python.exe -m unittest -v
```

**macOS or Linux**

```sh
.venv/bin/python -m pip install -r backend/requirements-test.txt
.venv/bin/python -m unittest -v
```

The suite contains eleven tests across three files.

| Test file | Coverage |
| --- | --- |
| [test_usage.py](tests/test_usage.py) | Duplicates, conflicts, reference coverage and partial metrics |
| [test_upload.py](tests/test_upload.py) | Consistent cleaning across formats, Excel sample round trip, upload size boundaries, rejected uploads, branding and API documentation |
| [test_export.py](tests/test_export.py) | Filtered data exports, PDF content and multi-service comparisons |

Run `npm run build` to check the frontend bundle separately. For a visual check, compare two services in **P95 latency**, switch themes, then export a PDF and compare its legend and dates with the dashboard.
