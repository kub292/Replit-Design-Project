# Enterprise Camera Health Dashboard

This is a demo-only camera operations dashboard for Replit Preview. It stores fictional sample observations, camera CSV imports, Jira CSV imports, import history, and PRE pilot validation reviews in the project's PostgreSQL database. Demo records are seeded on the first API request and persist across restarts.

## Start and use

Open the **Enterprise Camera Health Dashboard** Preview. The managed API server must also be running; the workspace starts it as the `API Server` service.

For local workspace workflows, start both services:

```sh
pnpm --filter @workspace/api-server run dev
pnpm --filter @workspace/camera-health-dashboard run dev
```

The Replit Preview workflow sets the required `PORT` and `BASE_PATH` values automatically. The API server uses the project's `DATABASE_URL`.

### Windows PowerShell local run

Create a local PostgreSQL database and run these commands from the workspace root. Use a rotated local database password, URL-encode any special characters in it, and never commit the connection string.

In Terminal 1, set the database and start the API:

```powershell
$env:DATABASE_URL = 'postgresql://postgres:URL_ENCODED_PASSWORD@127.0.0.1:5432/camera_health_demo'
pnpm --filter @workspace/db run push
$env:PORT = '3001'
pnpm --filter @workspace/api-server run dev
```

In Terminal 2, point the dashboard at that API and start Vite:

```powershell
$env:PORT = '24292'
$env:BASE_PATH = '/camera-health-dashboard/'
$env:VITE_API_BASE_URL = 'http://127.0.0.1:3001'
pnpm --filter @workspace/camera-health-dashboard run dev
```

Open `http://localhost:24292/camera-health-dashboard/`. The API seeds clearly labeled fictional camera records if the database has no camera records; existing camera, import, and validation data is retained.

To verify the local API and database without printing credentials:

```powershell
Invoke-RestMethod 'http://127.0.0.1:3001/api/healthz'
Invoke-RestMethod 'http://127.0.0.1:3001/api/camera-health/overview?environment=PRE' |
  ConvertTo-Json -Depth 5
```

`DEMO_MODE=true` is the intended operating mode. The interface labels demo records and does not contact Genetec, exacqVision, Jira, email, or the MM tool. It has no camera controls, remote administration, or live corporate connection. Do not publish or configure external deployment for this demonstration.

Use the sample files under the Sources & Imports page:

- `public/sample-cameras.csv` — fictional exacqVision camera export.
- `public/sample-jira-tickets.csv` — fictional Jira ticket export.

Camera imports retain the export observation time separately from upload time. Stable identity uses environment, platform, source system, vendor camera ID, and NVR scope. A row without a stable identifier must explicitly map to an existing dashboard camera; ambiguous or unmapped records are sent for review. Re-importing the same observation does not add duplicate observations or outage episodes. Older observations are retained without replacing newer current state.

The overview categories are exclusive and ordered: Disabled, Stale, Unknown, Online, Offline. Staleness uses a 45-minute demo freshness window. A recorder collection failure does not turn its cameras offline or close/open an outage; the last camera observations remain visible with the recorder's failed state.

## Environment template

Copy `.env.example` into the approved deployment environment and replace placeholders only after the relevant teams approve the connection. Never put real endpoints, passwords, camera inventory, SQL, or Jira credentials in source code, sample files, browser settings, or logs. Use Replit Secrets or the approved internal secret manager for credentials.

## Integration handoff checklist

No live integration is enabled. The source register deliberately distinguishes **Demo** from **Planned**. A planned source is not connected.

### DBA and Genetec Engineering — PRE SQL pilot

Provide and approve:

- PRE SQL listener FQDN, SQL instance (if used), TCP port, and database name.
- Approved read-only reporting view names or a query reference; vendor table/query names remain intentionally unspecified until confirmed.
- Authentication method and the approved service-account/secret reference; do not send credentials through the dashboard.
- Refresh interval and permitted network path.
- Confirmed fields for stable camera ID, camera display name, site code/name, source system, Archiver/NVR mapping, enabled state, connection state, recording state, and event/observation timestamp semantics.
- Confirmation of which timestamp can be treated as an actual outage start; otherwise the dashboard labels the time **First observed offline**.
- PRE sites to pilot and the agreed Genetec Security Desk comparison procedure.

### DBA and Genetec Engineering — PROD access

Provide separately from PRE:

- PROD listener FQDN, SQL instance (if used), TCP port, database and approved reporting views.
- Reporting service-account reference, read-only AD group reference, authentication method, and refresh interval.
- Approved network path, access review, and validation sign-off.
- The same confirmed camera identity, status, Archiver mapping, and timestamp fields as PRE.

PROD access remains pending validation; PRE and PROD should retain separate source records, credentials, history, and totals.

### exacqVision Engineering

For Enterprise Manager, provide:

- Active `EXACQ_EM_HOST`, portal scheme and port, Enterprise Manager build.
- Supported reporting/integration method and documentation for the specific build.
- Managed NVR count and confirmed NVR/site coverage.
- Authentication and network-access method through the approved secret manager.
- Refresh interval and the fields for stable camera ID, recorder, site, connection, enabled, recording, last motion, and observation time.

Do not assume a vendor API route or direct PostgreSQL access. For Professional/non-Enterprise recorders, provide per-NVR site, hostname/alias, NAT/Web Service endpoint, scheme, port, NVR build, Web Service build, license level, and an Engineering-approved collection method. Do not assume port 8080 is universal. Until then, use dated CSV exports.

### Jira team

Provide:

- Jira base URL, project key, team board reference, and approved read connector.
- Authentication/authorization reference and ticket refresh interval.
- The agreed mapping between camera identifier, environment/source, ticket key, status, opened time, resolved time, and optional ticket URL.
- Ticket resolution and reopening semantics, including how an incident relates to a specific outage episode.

This dashboard only displays imported or connected incident data. The demo does not create Jira tickets, send email, or call the MM tool.

## Current demo scope

- Fictional PRE and PROD camera records across Genetec Security Center, exacqVision Enterprise, and exacqVision Professional.
- Offline ticket, no-match, recovered historical ticket, repeat outage, stale failed-recorder, disabled, unknown, and recording-problem examples.
- Camera and Jira CSV imports with import history and validation summaries.
- PRE site validation reviews with camera-state comparisons and CSV export.
- Sample Genetec source adapter fields are documented in the camera import workflow; vendor SQL/table mapping remains pending.
