# Morning service triage

This dashboard shows the latest day in the supplied 30-day snapshot and lets the operations lead drill into each service. The Needs Attention banner scans every service and links to the affected service's history.

## Run locally

Use Node.js 22 or newer and npm. From this directory, install dependencies once with `npm install` (or `npm ci` with the lockfile). After setup, **`npm start`** starts the page and API together. Open http://127.0.0.1:8000/. The page loads Tailwind from its CDN and includes basic local styles for offline use.

Run `npm test` to execute the three fixture-based tests using the built-in Node test runner.

- `GET /` serves the single HTML page.
- `GET /api/usage` returns cleaned rows, service names, the latest date, and the source-wide `dataQualityReport`.
- `GET /api/usage?service=search` filters the rows and keeps the source-wide report for context. An unknown service returns HTTP 400.

## Morning checks

- **Request error rate vs. target.** Latest-day errors divided by requests, weighted by request count. The 1.00% target is provisional. The dataset supplies no SLA.
- **Highest reported p95.** Highest available latest-day service p95, with the service name and latency coverage. Daily p95 values describe individual service records.
- **7-day request volume.** Requests over the latest seven calendar days and the change from the preceding week. If a day has incomplete coverage, compare only complete pairs of matching weekdays and state the number of pairs. The card also shows the latest week's reported cost.

Needs Attention compares the latest three days with the preceding 27 days in the trailing 30-day window. This keeps the recent spike out of its own baseline. It requires observations on all three recent dates and at least 14 baseline dates for the metric. It flags an increase of at least 50% relative to baseline and at least **0.50 percentage points** for request-weighted error rate or **50 ms** for the mean of reported daily p95 values. These are triage thresholds. On the supplied snapshot, the banner flags `search`.

## Data handling

The original file contains 241 rows. The cleaned API returns 239 rows, with two dropped and zero retained rows needing field edits.

- October 12 contains two identical `payments-api` records in `ap-south-1` with 92,895 requests, 280 errors, 167 ms p95, and $92.04 cost. The cleaner keeps one.
- October 19 contains conflicting rows in `ap-south-1`. The `payments-api` row reports 95,398 requests, 445 errors, 183 ms p95, and $96.98 cost. The `Payments-API` row reports 588,035 requests, 737 errors, 46 ms p95, and $147.03 cost. The cleaner provisionally keeps the canonical spelling and records the rejected row's source position. Conflicts with no unique canonical record are excluded for review.
- The October 19 gateway gap stays visible. The rejected payments row has gateway-like metrics, but the export provides no confirmed identity.
- The `p95_ms` field is null for `media-resize` on October 5 and `auth-api` on October 15. The API preserves those nulls and the page displays them as Missing. The cleaner preserves signed October 9 search cost of -$130.28 and flags it for review.
- The October 25 `ledger` row appears after three October 26 rows in the source. The cleaner sorts the rows by date. Costs use whole numbers or one or two decimal places in the source. The UI displays two decimal places. Sorting and display formatting do not affect `fixedRows`, which counts retained rows with normalized fields.

## How the plan changed

The initial plan used a small server with latest-day totals. This iteration uses one Express process and one HTML file, isolates parsing and cleanup in pure `src/cleanData.js`, and shifts the morning view to a target comparison, the slowest service, and a week-over-week load signal. The alert banner adds a service-specific baseline and the tests pin the behaviors that matter for this export.

## One production change

Move the provisional error-rate target and alert thresholds into per-service configuration owned by operations. Each service can then use its actual SLO and a threshold appropriate to its traffic.
