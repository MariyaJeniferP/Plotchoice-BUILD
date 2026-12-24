# Plotchoice BUILD

A full-stack construction cost estimation and Bill of Quantities (BOQ) management web application built with **Next.js 16**, **React 19**, **TypeScript**, **Prisma 7**, and **PostgreSQL**. All monetary calculations and reports use **INR (₹)** with exact decimal (`BigInt`) arithmetic matching PostgreSQL `NUMERIC` rounding.

---

## Features

- **Authentication & Self-Registration Approval**
  - Password hashing with `bcryptjs` (12 salt rounds) and signed `HS256` JWTs (`jose`) stored in HTTP-only cookies.
  - Self-registration saves accounts as `PENDING` with no role assigned and no session cookie issued.
  - Administrators approve pending registrations as `ESTIMATOR` or `VIEWER`, or reject them.
  - Per-server-boot session invalidation (`PLOTCHOICE_SERVER_BOOT_ID`) ensures restarting the server requires a fresh login, and login cookies are browser session cookies (12-hour max JWT lifetime).
  - Stale or invalid cookies are cleared automatically by [src/proxy.ts](src/proxy.ts) and `/api/auth/me`.
- **Role-Based Access Control (RBAC)**
  - Server-side permission enforcement across all API routes, Server Components, and UI actions (`ADMIN`, `ESTIMATOR`, `VIEWER`).
  - Account status (`PENDING`, `ACTIVE`, `REJECTED`) is checked live from PostgreSQL on every request in `getCurrentUser()`.
  - Last-Admin protection using a PostgreSQL advisory transaction lock (`pg_advisory_xact_lock`) prevents demoting or deleting the final Admin account.
- **Dashboard & Analytics**
  - KPI summary cards: Total Projects, Total Estimated Cost, Total Built-up Area, and Recent Activity count.
  - Interactive cost distribution pie chart and project cost comparison bar chart driven by live PostgreSQL data.
  - Admin **Pending Approvals** queue for reviewing submitted estimates.
  - Live-synced recent activity feed paired with persistent header notifications (with server-persisted read status).
- **Projects Management & Assignments**
  - Full project CRUD (project name, customer, location, building type, built-up area with 2-decimal precision, floors, and notes).
  - Separate **Assigned Estimator** (`Project.userId`) and **Assigned Client (Viewer)** (`Project.viewerId`) assignments managed by Admins.
  - Scoped `Cache-Control: no-store, private` project APIs and strict server-side isolation per role.
- **BOQ Editor**
  - Add, edit, and delete BOQ items with category, description, specification/remarks, unit, quantity (up to 3 decimals), and unit rate (up to 2 decimals).
  - Supported units: `Nos`, `Sq.ft`, `Sq.m`, `Cum`, `Kg`, `Tonne`, `Bag`, `Day`, `L.S.`.
  - Material catalogue picker auto-fills category, description, unit, and latest rate as a **snapshot** so later catalogue rate changes do not affect existing estimates.
  - Server-side amount calculation (`ROUND(quantity × unit_rate, 2)`) validated by Zod and PostgreSQL `CHECK` constraints.
- **Material Rates Catalogue**
  - Shared catalogue with category/search filtering, active toggle, location-based rate tracking, effective dates, and rate history modal.
  - Admin-only create, edit, and delete; read-only for Estimators and Viewers.
- **Editable Estimate Settings & Approval Workflow**
  - Per-project **Overhead** (default `5%`), **Profit** (default `10%`), and **Tax** (default `0%`) percentages with live preview.
  - Exact formula:
    - `Overhead = Subtotal × Overhead %`
    - `Profit = (Subtotal + Overhead) × Profit %`
    - `Taxable Base = Subtotal + Overhead + Profit`
    - `Tax = Taxable Base × Tax %`
    - `Grand Total = Taxable Base + Tax`
  - Approval lifecycle: `DRAFT` → `SUBMITTED` → `APPROVED` / `REJECTED` (rejection requires a reason).
  - Estimates are locked while `SUBMITTED` or `APPROVED`; editing a `REJECTED` estimate resets it to `DRAFT` for resubmission.
- **Reusable Quick Adjustment Popover**
  - Compact **Adjust** popover next to all editable numeric inputs (Project built-up area & floors, BOQ quantity & unit rate, Material rate, Estimate percentages) with configurable increment/decrement steps while preserving unrestricted manual decimal entry (e.g. `23.88`).
- **PDF & CSV Reports**
  - Server-generated PDF (`jspdf` + `jspdf-autotable`) and CSV exports per project including project details, complete BOQ table, and full INR cost breakdown matching the live estimate screen.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js `16.5.3` (App Router, Turbopack, Cache Components, Partial Prefetching) |
| UI | React `19.3.1`, Tailwind CSS `4.3.3`, Lucide React `^1.96.0` |
| Language | TypeScript `^5` |
| Database | PostgreSQL with `pg` `8.23.1` |
| ORM | Prisma `7.10.1` (`@prisma/client`, `@prisma/adapter-pg`, custom output at `src/generated/prisma`) |
| Auth & Security | `bcryptjs` `^3.0.3`, `jose` `^6.3.1` |
| Validation | Zod `^4.6.7` |
| Reporting | `jspdf` `^4.2.1`, `jspdf-autotable` `^5.0.9` |
| Tooling | ESLint `^10`, `eslint-config-next` `16.5.3`, `tsx` `^4.23.16` |

---

## User Roles & Permissions

### Account Status (`AccountStatus`)
- **`PENDING`** — Default for public sign-ups; `role` is `null`. Cannot sign in (`403`: *"Your account is waiting for Admin approval."*) or access any protected page/API.
- **`ACTIVE`** — Approved accounts (or accounts created directly by an Admin) with an assigned role.
- **`REJECTED`** — Rejected registration requests (`role` is `null`). Blocked from login and all protected resources.

### Role Matrix (`Role`)

| Capability | `ADMIN` | `ESTIMATOR` | `VIEWER` |
| --- | :---: | :---: | :---: |
| Project visibility | All projects | Assigned via `userId` | Assigned via `viewerId` **and** `APPROVED` only |
| Create / edit / delete projects | Yes | Own projects | No |
| Assign Estimator / Client (Viewer) | Yes | No | No |
| Manage BOQ items & estimate percentages | Yes (unlocked) | Own projects (unlocked) | No (read-only) |
| Submit / resubmit estimates for approval | **No** (`403`) | **Yes** (own `DRAFT` / `REJECTED`) | No (`403`) |
| Approve / reject submitted estimates | **Yes** | No (`403`) | No (`403`) |
| View shared Materials Catalogue | Yes | Yes | Yes |
| Create / edit / delete Materials | Yes | No | No |
| Download PDF & CSV reports | All projects | Own projects | Assigned `APPROVED` projects |
| Manage users & pending registrations (`/admin/users`) | Yes | No | No |

---

## Main Application Workflow

```mermaid
flowchart LR
  Signup["Self-Registration (PENDING, no role)"] --> AdminReview["Admin User Management"]
  AdminReview -->|Approve as ESTIMATOR| Est["ESTIMATOR (ACTIVE)"]
  AdminReview -->|Approve as VIEWER| Viewer["VIEWER (ACTIVE)"]
  AdminReview -->|Reject| Rejected["REJECTED (Blocked)"]

  Est --> Project["Project + BOQ + Estimate (DRAFT)"]
  Project -->|Submit for Approval| Submitted["SUBMITTED (Locked)"]
  Submitted -->|Admin Rejects with Reason| RejectedEst["REJECTED (Editable)"]
  RejectedEst -->|Fix & Resubmit| Submitted
  Submitted -->|Admin Approves| Approved["APPROVED (Finalized)"]
  Approved --> ViewerAccess["Assigned Viewer Views & Downloads PDF/CSV"]
```

1. New users register at `/signup` with Name, Email, Password, and Confirm Password (`PENDING`, no role).
2. An `ADMIN` opens `/admin/users` to approve pending accounts as `ESTIMATOR` or `VIEWER` (or reject them), and can also create `ACTIVE` users directly.
3. `ADMIN` creates projects (optionally assigning an active `ESTIMATOR` and an active `VIEWER` client) or reassigns them later.
4. `ESTIMATOR` manages BOQ items (optionally pulling rate snapshots from the Materials Catalogue), tunes Overhead/Profit/Tax percentages, and clicks **Submit for Approval** (requires at least one BOQ item with subtotal > ₹0).
5. `ADMIN` reviews submitted estimates on `/dashboard` (Pending Approvals), `/estimates`, or `/projects/[id]`, then **Approves** or **Rejects** (with a required reason).
6. Once `APPROVED`, the assigned `VIEWER` can inspect the project read-only and download its PDF and CSV reports from `/reports` or `/projects/[id]`.

---

## Project Structure

```text
prisma/
  schema.prisma           # PostgreSQL schema (User, Project, BoqItem, Material, MaterialRate, EstimateSettings, ActivityNotification)
  seed.ts                 # Sample materials seeder (Cement, M-Sand, Aggregate, Steel, Brick)
  migrations/             # 5 non-destructive Prisma migrations
prisma.config.ts          # Prisma 7 configuration (loads .env when present)
src/
  proxy.ts                # Route protection & stale session cookie clearing
  app/
    page.tsx              # Redirects to /dashboard (active session) or /login
    login/, signup/       # Single-screen auth pages
    dashboard/            # KPIs, charts, recent projects, activity feed, Admin pending approvals
    projects/             # List, /new, /[id] details + BOQ + estimate + approval + reports, /[id]/edit
    materials/            # Shared material catalogue & rate history
    estimates/            # Estimate breakdown, editable settings, and approval controls
    reports/              # Project report table with PDF/CSV downloads
    admin/users/          # Admin-only user management & pending registrations
    api/                  # REST endpoints for auth, admin/users, projects, boq, estimate, reports, materials, notifications
  components/             # Feature UI components + reusable ui/ components (QuickAdjustNumberInput, ThemedSelect)
  lib/                    # auth, session-token, rbac, prisma singleton, cost math, projects, boq, materials, reports, notifications, validation/
  generated/prisma/       # Auto-generated Prisma Client (gitignored)
```

---

## Getting Started

### Prerequisites
- **Node.js** 20+ and **npm**
- **PostgreSQL** database running locally or remotely

### 1. Install Dependencies
```bash
npm install
```
`postinstall` automatically runs `prisma generate`, outputting the Prisma Client to `src/generated/prisma`.

### 2. Configure Environment Variables
Create a `.env` file in the project root with these variables (never commit `.env`):

```env
DATABASE_URL="postgresql://<USER>:<PASSWORD>@<HOST>:<PORT>/<DATABASE_NAME>?schema=public"
JWT_SECRET="<random-secret-at-least-32-characters-long>"
```

Generate a strong `JWT_SECRET` locally with Node.js:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Apply Database Migrations & Generate Prisma Client
```bash
npx prisma migrate deploy
npx prisma generate
```
To check migration status at any time:
```bash
npx prisma migrate status
```

Applied migrations included in `prisma/migrations/`:
1. `20261223174821_init` — Initial schema with PostgreSQL `CHECK` constraints
2. `20261223201623_add_activity_notifications` — Persistent user activity notifications
3. `20261224085038_add_rbac_and_estimate_approval` — `Role`, `EstimateStatus`, and approval fields
4. `20261224101807_add_project_viewer_id` — Separate `Project.viewerId` client assignment
5. `20261224110905_add_user_account_status` — `AccountStatus` (`PENDING`, `ACTIVE`, `REJECTED`) and nullable `User.role`

### 4. Seed Sample Materials (Optional)
Seeds 5 baseline materials (`Cement`, `M-Sand`, `Aggregate`, `Steel`, `Brick`) with `Standard` location rates using idempotent upserts:
```bash
npx tsx prisma/seed.ts
```

> **Note on creating the first Admin:** Public sign-ups always start as `PENDING` with no role. After registering your initial account (or inserting one), promote it to `ADMIN` with `status = 'active'` directly in PostgreSQL so you can approve subsequent registrations at `/admin/users`.

### 5. Run the Application
Development server:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

Production build and start:
```bash
npm run build
npm run start
```

---

## Available Scripts

| Script | Command | Description |
| --- | --- | --- |
| `dev` | `next dev` | Starts the local Next.js development server on port `3000` |
| `build` | `prisma generate && next build` | Generates Prisma Client, then builds the production bundle |
| `start` | `next start` | Runs the compiled production server |
| `lint` | `eslint` | Runs ESLint checks across the codebase |
| `postinstall` | `prisma generate` | Auto-generates Prisma Client on `npm install` / `npm ci` |

---

## Deployment Notes

- `src/generated/prisma/` is gitignored and generated automatically during `postinstall` and `build`.
- [prisma.config.ts](prisma.config.ts) falls back to `""` when `DATABASE_URL` is absent so `prisma generate` succeeds on fresh clones, CI, and Docker build layers without `.env`.
- Set `DATABASE_URL` and `JWT_SECRET` (32+ characters) in your hosting platform's environment variables, and run `npx prisma migrate deploy` against your production database.
- `prisma` (`7.10.1`) is listed in `devDependencies`. Platforms such as Vercel, Render, Railway, and GitHub Actions install `devDependencies` during build. For a separate runtime-only Docker stage using `npm ci --omit=dev`, include `--ignore-scripts` so `postinstall` does not run without the Prisma CLI.
- All user-scoped auth cookies are set with `httpOnly: true`, `sameSite: "lax"`, and `secure: true` on HTTPS / non-localhost production requests.
