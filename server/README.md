# Plot CRM — API server

Node.js + TypeScript + Express 5 + PostgreSQL + Prisma 7.

## Setup

1. **Get a Postgres database**: pick one:
   - **Local (Homebrew):**
     ```sh
     brew install postgresql@17
     brew services start postgresql@17
     createdb plot_crm
     ```
     `DATABASE_URL="postgresql://<your-mac-username>@localhost:5432/plot_crm"`
   - **Hosted free tier:** create a project on Neon or Supabase and copy its connection string.
   - **Zero-install, for quick experiments:** `npx prisma dev` starts a temporary local Postgres and prints a URL.

2. **Configure** `.env` (copy from `.env.example`):
   - `DATABASE_URL`
   - `JWT_SECRET`: `openssl rand -base64 48`
   - `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`: the first admin login

3. **Start**
   ```sh
   npm install
   npm run db:deploy         # create tables
   npm run db:seed           # chart of accounts, settings, 147 plots, first admin
   npm run dev               # http://localhost:4000
   ```
   Sign in as the seed admin; you'll be asked to change the password first.

## Running with the web app

Run both, each in its own terminal:

```sh
cd server && npm run dev   # API on :4000
cd web && npm run dev      # app on http://localhost:5173
```

Vite proxies `/api` to `:4000` (`web/vite.config.ts`), so the refresh cookie is same-origin.
Data access lives in `web/src/api/`: `client.ts` (tokens), `queries.ts` (React Query hooks) and
`mappers.ts` (API shapes → the UI's types).

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start with auto-reload |
| `npm run build` / `npm start` | Compile to `dist/` / run compiled |
| `npm run typecheck` | Type-check only |
| `npm run db:migrate` | Create a migration after editing `schema.prisma` (dev) |
| `npm run db:deploy` | Apply pending migrations (production) |
| `npm run db:seed` | Seed accounts, settings, plots (`src/db/data/plots.ts`) and first admin. Safe to re-run |
| `npm run db:studio` | Browse the database in a GUI |

## Roles

Routes check **permissions**, not roles. The role → permission map is in
`src/auth/permissions.ts`: change it there.

| | Admin | Accountant | Customer |
|---|:-:|:-:|:-:|
| Users & logins | ✅ | | |
| Customers | ✅ | read | |
| Plots | ✅ | read | |
| Sell / transfer plot, nominee | ✅ | | |
| Record & confirm payments, receipts | ✅ | ✅ | |
| Chart of accounts: view / edit | ✅ / ✅ | ✅ / – | |
| Journal vouchers & reversals | ✅ | ✅ | |
| Reports | ✅ | ✅ | |
| Own plots, schedule, payments, slips (`/api/me`) | | | ✅ |

## Authentication

- `POST /api/auth/login` `{ identifier, password, rememberMe }`: `identifier` is an email or mobile number (`email` also accepted).
  Returns `{ accessToken, expiresIn, user }` and sets an **httpOnly refresh cookie**.
- Send `Authorization: Bearer <accessToken>` on every request. The token lasts 15 min:
  call `POST /api/auth/refresh` (cookie only, `credentials: 'include'`) on app load and before it expires.
- Keep the access token **in memory**, never in localStorage.
- With Vite, proxy `/api` to the server (`server.proxy` in `vite.config.ts`) so the cookie is same-origin.
- If `user.mustChangePassword` is true, show the change-password screen; every data route returns 403 until then.

Security measures:
- Passwords are hashed with scrypt.
- 5 failed logins lock the account for 15 min.
- Login and reset endpoints are rate-limited per IP.
- Refresh tokens are rotated, and reusing an old one signs out all of that user's sessions.
- Deactivating a user or changing their role takes effect immediately.

## API

Money values are strings (`"125000.5"`). Dates are `YYYY-MM-DD`.

**Auth** (`/api/auth`)

| Method | Path | |
|---|---|---|
| POST | `/login` · `/refresh` · `/logout` | Session |
| GET | `/me` | Current user + permissions |
| POST | `/change-password` | `{ currentPassword, newPassword }` |
| POST | `/forgot-password` | `{ email }` or `{ phone }`: sends a 6-digit code (printed to the console in dev; wire a provider in `modules/auth/otpSender.ts`) |
| POST | `/verify-otp` | `{ email \| phone, otp }` → `{ resetToken }` |
| POST | `/reset-password` | `{ resetToken, newPassword }` |

**Staff**

| Method | Path | Permission | |
|---|---|---|---|
| GET/POST | `/api/users` | users:manage | Create staff or customer logins; omit `password` to get a temporary one |
| PATCH | `/api/users/:id` | users:manage | Name, email, phone, role, isActive |
| POST | `/api/users/:id/reset-password` | users:manage | Temporary password, unlocks, signs out |
| GET | `/api/customers?q=&status=&page=` | customers:read | Search by name / CNIC / phone |
| GET | `/api/customers/:id` | customers:read | With current & previous plots, portal access |
| GET | `/api/customers/:id/payments` | customers:read + payments:read | |
| POST/PATCH | `/api/customers[/:id]` | customers:write | Same fields as the web `Person` |
| DELETE | `/api/customers/:id` | customers:write | Only if they have no plots, nominee links, payments or login (409 otherwise) |
| GET | `/api/properties?status=&size=&block=&q=&isCorner=&page=` | properties:read | Sorted by plot number |
| GET | `/api/properties/:id` | properties:read | Detail + `summary` (paid, pending, installment schedule) |
| POST/PATCH | `/api/properties[/:id]` | properties:write | Plot details |
| POST | `/api/properties/:id/notes` | properties:write | `{ content }` |
| POST | `/api/properties/:id/sale` | sales:write | Book/sell: buyer, nominee, terms, optional down-payment receipt |
| PUT | `/api/properties/:id/sale/terms` | sales:write | Change price / plan |
| PUT/DELETE | `/api/properties/:id/nominee` | sales:write | |
| POST | `/api/properties/:id/transfer` | sales:write | Resale to a new owner, optional transfer fee |
| GET | `/api/properties/:id/cancellation/preview` | sales:write | Owner, paid balance and pending payments before cancelling |
| POST | `/api/properties/:id/cancellation` | sales:write | `{ cancelDate, reason, deduction, refund?: { method, reference } }`: refund = paid − deduction |
| POST | `/api/properties/:id/documents?name=&type=` | properties:write | Body is the file (PDF/JPG/PNG/WebP, max 10 MB) |
| GET | `/api/documents/:id/file[?download=1]` | properties:read | The file |
| DELETE | `/api/documents/:id` | properties:write | |
| PATCH | `/api/documents/:id` | properties:write | `{ sharedWithOwner }`; upload with `&share=true` to share at once |
| GET | `/api/properties/:id/statement` | payments:read | Account statement: owner, terms, payments with running total, schedule, dues |
| GET/POST | `/api/properties/:id/payments` | payments:read / write | Paid payments are posted to the ledger |
| POST | `/api/payments/:id/confirm` | payments:write | Pending (e.g. cheque) → paid |
| GET | `/api/payments/:id/receipt` | payments:read | Receipt data |
| GET | `/api/payments/:id/slip[?download=1]` | payments:read | Payment slip as an A5 PDF |
| POST | `/api/payments/:id/slip/email` | payments:write | `{ to? }`: emails the slip PDF (customer's email by default) and notes it on the plot |
| GET | `/api/reports/overview` | reports:read | Dashboard: plots by status, customers, received this month |
| GET | `/api/reports/portfolio` | reports:read | Every plot with owner, terms, payments and summary |
| GET | `/api/accounts?view=tree\|flat&asOf=` | accounts:read | Chart of accounts with `balance` (groups include sub-accounts) |
| POST/PATCH | `/api/accounts[/:id]` | accounts:write | Add under a group; rename / deactivate |
| GET | `/api/accounts/:id/ledger?from=&to=` | accounts:read | Opening, running and closing balance |
| GET/POST | `/api/journal-entries?from=&to=&sourceType=&q=` | journal:read / write | Vouchers; `q` = voucher no., description or reference |
| POST | `/api/journal-entries/:id/reverse` | journal:write | Manual and opening vouchers only |
| GET | `/api/reports/trial-balance?asOf=` | reports:read | |
| GET | `/api/reports/income-statement?from=&to=` | reports:read | Profit & loss |
| GET | `/api/reports/balance-sheet?asOf=` | reports:read | Profit to date shown as its own equity line |
| GET/POST | `/api/fiscal-periods` | accounts:read / periods:manage | No overlaps |
| POST | `/api/fiscal-periods/:id/close` · `/reopen` | periods:manage | Nothing can be posted into a closed period |
| GET/PUT | `/api/settings` | properties:read / settings:manage | Company details and booking defaults |
| GET | `/api/public/site` | none | Public website: company contact details, prices, amenities, every plot's size, roads and status (no customer data) |
| POST | `/api/public/enquiries` | none | Contact form: buying a plot / site visit, reach by phone / WhatsApp. 5 per 15 min per address; honeypot `website` field |
| GET/PATCH | `/api/website/settings` | website:manage | Prices (rate per marla, corner %, park-facing %) and contact details |
| GET/POST/PATCH/DELETE | `/api/website/amenities[/:id]` · `POST /reorder` | website:manage | Amenities shown on the website |
| GET/PATCH | `/api/website/enquiries[/:id]` | enquiries:manage | Enquiries; status NEW / CONTACTED / CLOSED and a staff note |
| GET/POST/PATCH/DELETE | `/api/projects[/:id]` | properties:read / projects:write | Phases and development works, with plots, budget, spent and paid |
| POST/DELETE | `/api/projects/:id/properties` | projects:write | `{ propertyIds }` or `{ block }` into a phase |
| GET/POST/PATCH | `/api/vendors[/:id]` | accounts:read / expenses:write | With billed, paid and outstanding |
| GET/POST | `/api/bills?vendorId=&projectId=&status=unpaid\|paid&from=&to=&q=` | accounts:read / expenses:write | `payNow` to settle at once; otherwise owed to the vendor |
| POST | `/api/bills/:id/payments` | expenses:write | Pay all or part of a bill |
| GET | `/api/dues/preview?period=YYYY-MM` | payments:read | Plots and total before billing |
| GET/POST | `/api/dues/runs` | payments:read / billing:write | Bill a month to every owned plot (rate per marla in settings) |
| POST | `/api/dues/runs/:id/undo` | billing:write | Latest month only, before any dues are collected |
| GET | `/api/dues/outstanding[?all=true]` · `/api/dues/plots/:id` | payments:read | Dues are paid with a `maintenance` payment; oldest month first |

**Customer portal** (`/api/me`, CUSTOMER only, own data only)

| Method | Path | |
|---|---|---|
| GET | `/profile` | |
| GET | `/properties` | Plots they currently own, with balance summary |
| GET | `/properties/:id` | Detail + installment schedule (404 if not theirs) |
| GET | `/payments` | Payments they made |
| GET | `/payments/:id/receipt` | Payment slip / receipt |
| GET | `/payments/:id/slip` | Slip PDF of their own payment |
| GET | `/properties/:id/statement` | Account statement (earlier owners' payments show without whose they were) |
| GET | `/documents/:id/file` | Documents the office shared with the owner |

### Sale body example

```json
{
  "buyer": { "personId": "…" },
  "nominee": { "nominee": { "person": { "title": "Ms.", "name": "…", "cnic": "35202-…" } }, "relation": "D/O", "relationName": "…" },
  "bookingDate": "2026-12-01",
  "terms": {
    "ratePerMarla": 100000, "cornerCharges": 10, "parkFaceCharges": 5,
    "downPayment": 200000, "installmentType": "monthly", "planYears": 3, "planStartDate": "2026-12-01"
  },
  "downPaymentReceipt": { "receiptNo": "RCPT-0001", "method": "cash" }
}
```

`buyer`/`nominee` take `{ personId }` or `{ person: {...} }`. A new person whose CNIC already exists is reused.

Pricing works the same way as the web form, but **the server always computes it**:
- Total = size (marla) × rate × (1 + corner% + park-face%).
- Installments are rounded to whole rupees, and the last one absorbs the difference.
- A plot becomes `reserved` when booked and `sold` once fully paid.

## Accounting rules (read before adding features)

1. **Only `postJournalEntry()` writes to the ledger**, inside the same `prisma.$transaction` as
   the business record that caused it (see `payments.service.ts`, `sales.service.ts`).
2. **New automated postings get a function in `posting/postingRules.ts`**, using `SYSTEM_ACCOUNTS` codes.
3. **Never update or delete journal lines.** Fix manual vouchers with `POST /journal-entries/:id/reverse`;
   automatic ones (payments, transfers, cancellations) are corrected through the record that created them
   (enforced by database triggers).
4. **Nothing can be posted into a `CLOSED` fiscal period.**
5. **Plot money is credited to 2110 Customer Advances** until revenue is recognised (confirm with your accountant).
   On transfer, the seller's advance balance for the plot moves to the buyer.
   On cancellation, it is cleared: Dr 2110, Cr cash/bank for the refund, Cr 4900 Other Income for the deduction.
   The sale's payments keep their records but get a `cancellationId` and stop counting towards the plot.
   Monthly dues are billed Dr 1220 Member Dues Receivable / Cr 4300 when a month is run, and a
   `maintenance` payment clears the receivable. Bills: Dr the expense (or 1320 for capital work) /
   Cr cash/bank if paid now, else Cr 2210 Contractor Payables until paid.
6. **Use `.gt(0)` / `.lt(0)` on Decimals, never `isPositive()`.** decimal.js treats 0 as positive.

## Email

Payment slips are emailed through SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`,
`SMTP_PASS`, `MAIL_FROM`; see `.env.example`). Without `SMTP_HOST`, development saves each email
as an `.eml` file in `tmp/outbox/` (open it in Mail to check it) and production refuses to send.
