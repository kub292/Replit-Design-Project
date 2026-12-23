# Enterprise Camera Health Dashboard

An interactive camera operations dashboard (React 19 + TypeScript + Vite frontend, Express 5 + Node.js 24 API, PostgreSQL + Drizzle ORM database). By default it runs in **Demo Mode** with fictional PRE and PROD camera, recorder, and Jira incident data—no live corporate connections are required.

---

## 1. Run with Docker (Easiest, Zero-Setup Option)

This starts **both** the application (frontend + API on port `8080`) and a pre-initialized PostgreSQL 17 database in Docker.

### Prerequisites
- Install **Docker Desktop** (Windows or macOS) and make sure Docker Desktop is running.
- Install **Git**.

### Step-by-Step (Windows PowerShell)

1. **Clone or pull the repository:**
   ```powershell
   git clone https://github.com/kub292/Replit-Design-Project.git
   cd Replit-Design-Project
   ```
   *(If you already cloned it earlier, run `git fetch origin` and `git reset --hard origin/main` inside your project folder.)*

2. **Start the app and database with one command:**
   ```powershell
   docker compose up -d --build
   ```
   > **If port 5432 is already used by PostgreSQL installed on your PC:**
   > Copy `.env.docker.example` to `.env`, change `POSTGRES_PORT=5433` (keep `@db:5432` inside `DATABASE_URL` because container-to-container traffic stays on 5432), then run `docker compose up -d --build`.

3. **Verify the containers are healthy:**
   ```powershell
   docker compose ps
   ```
   Wait until both `db` and `app` show `healthy` / `running` (usually 10–20 seconds after the first build).

4. **Check the API health endpoint:**
   ```powershell
   Invoke-RestMethod 'http://localhost:8080/api/healthz'
   ```
   Expected output: `status : ok`.

5. **Open the dashboard in your browser:**
   - **http://localhost:8080/camera-health-dashboard/**
   - *(Visiting `http://localhost:8080/` also redirects automatically to the dashboard.)*

### Useful Docker Commands

```powershell
# View live logs
docker compose logs -f app

# Stop containers (keeps your database data)
docker compose down

# Start again later (no rebuild needed)
docker compose up -d

# Completely wipe the Docker demo database and start fresh
docker compose down -v
docker compose up -d --build
```

---

## 2. Connect Your Own / Office PostgreSQL Database

When you move to your office PC and want the dashboard to use **another PostgreSQL database** instead of the bundled Docker demo database, follow these 3 steps:

### Step 1 — Create the required table once on your target PostgreSQL database

Run the SQL in `docker/init.sql` against your target PostgreSQL database (using `psql`, pgAdmin, or DBeaver):

```sql
CREATE TABLE IF NOT EXISTS "camera_dashboard_state" (
  "id" text PRIMARY KEY NOT NULL,
  "payload" jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
```

*(Alternatively, if you have pnpm installed, you can run `pnpm --filter @workspace/db run push` with `DATABASE_URL` set.)*

### Step 2 — Set `DATABASE_URL` in a local `.env` file

Copy the template file and edit `.env` (this file is git-ignored and will never be committed):

```powershell
Copy-Item .env.docker.example .env
notepad .env
```

Set `DATABASE_URL` to your office/external PostgreSQL connection string:

```env
APP_PORT=8080
DATABASE_URL=postgresql://YOUR_DB_USER:YOUR_URL_ENCODED_PASSWORD@YOUR_DB_HOST:5432/YOUR_DB_NAME
```

**Three quick connection tips:**
- **Special characters in passwords:** URL-encode them (for example, `@` → `%40`, `#` → `%23`, `/` → `%2F`, `?` → `%3F`, `:` → `%3A`).
- **SSL required by office/cloud Postgres:** Add `?sslmode=require` to the end of `DATABASE_URL`.
- **PostgreSQL running directly on your Windows PC (outside Docker):** Use `host.docker.internal` instead of `localhost` or `127.0.0.1`:
  ```env
  DATABASE_URL=postgresql://postgres:YOUR_URL_ENCODED_PASSWORD@host.docker.internal:5432/camera_health_demo
  ```

### Step 3 — Run the Docker app pointing at your external database

Use the external-DB Compose file (this starts **only** the app container and does not start a local Postgres container):

```powershell
docker compose -f docker-compose.external-db.yml up -d --build
```

Or run the built image directly as a single `docker run` command without Compose:

```powershell
docker build -t camera-health-dashboard .
docker run -d --name camera-health-app -p 8080:8080 `
  -e DATABASE_URL="postgresql://YOUR_DB_USER:YOUR_URL_ENCODED_PASSWORD@YOUR_DB_HOST:5432/YOUR_DB_NAME" `
  camera-health-dashboard
```

Open **http://localhost:8080/camera-health-dashboard/**.

---

## 3. Connecting Real Corporate Camera Data Sources (Genetec, exacqVision, Jira)

There are **two different layers** of databases in this architecture:

1. **Dashboard Application Database (`DATABASE_URL` — PostgreSQL):**
   Stores the dashboard's normalized camera state, CSV imports, import history, and PRE validation reviews in the `camera_dashboard_state` table. Switching this database only requires changing `DATABASE_URL` as shown in Section 2.
2. **Upstream Corporate Camera / Ticket Sources (Genetec SQL Server, exacqVision, Jira):**
   These are **not** connected directly via `DATABASE_URL`.
   - **Today (no corporate credentials required):** Export CSVs from Genetec / exacqVision / Jira and upload them on the **Data sources** page inside the dashboard. Sample templates are included in `artifacts/camera-health-dashboard/public/sample-cameras.csv` and `artifacts/camera-health-dashboard/public/sample-jira-tickets.csv`.
   - **Future live integration (after DBA & Engineering approval):** See `artifacts/camera-health-dashboard/README.md` and `artifacts/camera-health-dashboard/.env.example` for the exact fields, read-only reporting views, and environment variable placeholders needed to wire approved read-only connectors for Genetec PRE/PROD SQL, exacqVision, and Jira.

---

## 4. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Bind for 0.0.0.0:5432 failed: port is already allocated` | Local PostgreSQL on your PC is already using port 5432 | Copy `.env.docker.example` to `.env`, set `POSTGRES_PORT=5433`, and re-run `docker compose up -d --build` |
| `Bind for 0.0.0.0:8080 failed: port is already allocated` | Another app on your PC is using port 8080 | Set `APP_PORT=8090` in `.env` and open `http://localhost:8090/camera-health-dashboard/` |
| `password authentication failed` | Password in `DATABASE_URL` has unencoded special characters or doesn't match | URL-encode special characters (`@` → `%40`) in `.env` and restart with `docker compose up -d` |
| `relation "camera_dashboard_state" does not exist` | External Postgres DB hasn't had the schema created yet | Run the SQL in `docker/init.sql` against your target PostgreSQL database |
| `connection refused` to `localhost` from inside Docker | `localhost` inside a container means the container itself, not your Windows PC | Replace `localhost` with `host.docker.internal` in `DATABASE_URL` |
