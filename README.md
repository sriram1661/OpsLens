# OpsLens

With Node.js 20+ (npm) and Python 3.11+ installed, run **npm start** from this folder. On Windows PowerShell you can use **npm.cmd start**. First launch requires internet to install dependencies. Open http://127.0.0.1:8000 and use Ctrl+C to stop.

FastAPI loads service-usage.json at startup. GET /api/usage returns cleaned records and audit notes. React filters these locally. Dates are inclusive. Export saves all matching cleaned records as JSON, CSV or Excel (.xlsx). Service, search and date filters apply to every format. Missing values are null in JSON and blank in CSV and Excel.

## Reading the dashboard

Cards summarize the selected period. Changes compare the last seven days to the preceding seven, shortening to equal windows for selections under 14 days. Missing service days and their counterparts are omitted from card comparisons. Service alerts require complete windows. An increase of at least 50% in average daily p95 or in request-weighted error rate triggers an alert. Error rate must also rise by at least 0.25 percentage points. The panel prioritizes the highest recent error rate. Daily p95 averages cannot recover a combined percentile.

The first entry wins per normalized service, date and region. The second payments entry on October 19 conflicts with the first and might belong to web-gateway, but its identity is uncertain. No missing traffic was estimated. Costs exclude a negative entry that could represent a credit. See Data quality for individual exclusions.

## Uploads and routes

- /reference displays the original service-usage.json and is the default page.
- /upload accepts JSON arrays, UTF-8 CSV and Excel (.xls and .xlsx). Select a file or use the sample CSV, then click Process file.
- /results shows the most recent successful upload in that browser tab. Results normally survive refresh via sessionStorage. If storage is full or disabled, results are temporary. The API does not retain uploads.
- /docs includes the POST /api/upload multipart file contract, examples and error codes. GET /api/schema provides the field guide and sample record shown in the app.

Include all seven fields. Use the first row of a CSV or the first worksheet for headers. Missing p95 can be null in JSON or a blank cell. All formats follow the reference cleaning rules. Files are limited to 5 MiB and 10,000 records. Expanded XLSX contents are limited to 32 MiB.

    date,service,region,requests,errors,p95_ms,cost_usd
    2026-10-01,auth-api,ap-south-1,179502,263,89,39.13

## Tests

After first launch run the following in PowerShell.

    .\.venv\Scripts\python.exe -m pip install -r requirements-test.txt
    .\.venv\Scripts\python.exe -m unittest -v

On macOS/Linux use .venv/bin/python in both commands.



## Comparing services and saving a report

Open All services and check one or more services. Cards show combined totals. Selecting multiple services gives each one a separate line in Daily trends. Hover, tap or use the arrow keys on a chart to read the values for a date. PDF comparisons use the same colors and scales, grouping up to eight lines per page. Compare individual services in the breakdown. Use All services to clear the selection while keeping the search and dates.

Choose Export > PDF on either dashboard for a print-friendly report with the current filters, combined metrics, daily charts, trend insight and complete sorted service breakdown. Reports are generated locally in the browser.
Daily trends and PDF reports include P95 latency in milliseconds. For each day, OpsLens averages available P95 readings in the filtered group, separately per service in comparison mode. A day without latency measurements leaves a gap. A true combined percentile would require the underlying latency distribution.
