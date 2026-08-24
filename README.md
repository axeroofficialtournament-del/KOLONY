# KOLONY — Fractional Real Estate on Stellar

KOLONY is a compliance-first platform for **verified investors to fractionally own real
estate**. Investors discover eligible offerings, buy tokenized units with **USDC**, hold
them in a settlement wallet, receive distributions, and vote on property decisions —
with every transaction recorded on a ledger and every state change compliance-checked
and audit-logged.

The platform is built on the **Stellar network** and designed around **Soroban** (Stellar's
smart-contract platform). The current build runs a fully functional MVP against a
**mock chain** behind a swappable `ChainProvider` interface, so the entire product flow
works end-to-end today and can be pointed at real Stellar testnet + Soroban contracts
without touching the application layer.

> **Status:** working MVP demo. Runs on Stellar **testnet** semantics via a mock ledger —
> all balances are testnet USDC, not real funds. Nothing here is investment advice.

---

## The MVP closed loop

The recommended first build from the project planning docs, implemented end-to-end:

1. **Sponsor** creates an offering (property, target raise, unit price, token supply)
2. **Admin** reviews and approves it → the offering opens for investment
3. **Investor** registers, completes identity verification (mock KYC), and gets a
   settlement wallet funded with testnet USDC
4. **Investor** invests in an eligible offering → USDC moves to escrow, property tokens
   are minted to their wallet, and a receipt with ledger details is shown
5. **Portfolio** updates (holdings, cost basis, estimated value)
6. **Sponsor** funds a distribution period from operating income → holders are
   snapshotted and allocated their proportional share
7. **Investor** claims their share → paid in USDC on the ledger
8. **Governance**: sponsor proposes → investors vote (weighted by units) → the proposal
   is finalized, timelocked, and executed on-chain

**Explicitly out of scope for the MVP** (planned later): a real secondary marketplace,
real KYC/KYB providers, sanctions screening, and the real Stellar/Soroban deployment.

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), TypeScript, Tailwind CSS 4 |
| Database | Prisma 6 — SQLite for local dev, PostgreSQL-ready via `DATABASE_URL` |
| Server logic | Next.js server actions + Zod validation |
| Auth | HMAC-signed session cookies, bcrypt password hashing, server-enforced RBAC |
| Chain | Mock Stellar/Soroban provider behind a swappable `ChainProvider` interface |
| Testing | `tsx` smoke test (chain layer) + Playwright browser E2E |

---

## Architecture

### Money model — stroop precision, no floats

All money is stored and computed as **integer stroops** (Stellar's native precision:
1 USDC = 10⁷ stroops). Domain rows store stroops as strings; the chain layer uses
`BigInt`. There are no floating-point numbers anywhere in financial math.

Helpers live in `src/lib/money.ts`: parsing user input, USD formatting, per-unit precise
formatting, and date formatting. If you touch money, use these — never `Number()` on a
balance.

### Chain abstraction — mock today, real Soroban later

The application only ever talks to the chain through the `ChainProvider` interface
(`src/lib/chain/provider.ts`):

- `getBalance`, `transfer`, `mint`, `fundUsdc` — account operations
- `callContract`, `getContractState` — Soroban-style contract calls
- Receipts carry a `hash`, `status`, and summary

The mock implementation (`src/lib/chain/mock.ts`) is a **DB-backed ledger**: it records
every transaction with a `mock-*` hash, assigns a sequential **ledger number** (like real
Stellar ledgers), enforces balances, and keeps contract state in `ContractState` rows —
so the whole flow is inspectable and survives restarts.

Contract-level helpers live in `src/lib/chain/contracts.ts` (offering subscription,
dividend distributor, governance, escrow) and are what the server actions call.

**To swap in real Stellar + Soroban:** implement the same `ChainProvider` interface
against `@stellar/stellar-sdk` / `soroban-client`, deploy the four contracts, and point
`src/lib/chain/index.ts` at the new implementation. Nothing in the actions, pages, or
tests changes.

### Compliance before transfer

The invest flow enforces an eligibility gate before any money moves:

1. User KYC status is `APPROVED`
2. A settlement wallet exists
3. The offering is `OPEN` in both the domain model and the on-chain contract state
4. The subscription respects the minimum investment and the offering's unit supply

Every state-changing action writes an **audit event** (`AuditEvent`): who did what,
against which record, with the relevant payload. Permissions are enforced server-side
via role guards (`requireRole`) — the UI only reflects what the server allows.

**Legal truth over token truth:** the token records the economic interest; the offering
documents, SPV agreement, and disclosures govern. The app labels projections as
projections and never implies guaranteed liquidity or returns.

### Data model

Core entities (see `prisma/schema.prisma`):

- `User` (roles: INVESTOR / SPONSOR / ADMIN; KYC status), `Wallet`, `Sponsor`
- `Property`, `Offering`, `Holding`, `InvestmentOrder`
- `DistributionPeriod`, `DistributionAllocation`
- `GovernanceProposal`, `GovernanceVote`
- Chain mirror: `StellarAccount`, `StellarAsset`, `Balance`, `StellarTransaction`
  (with `ledgerSeq`), `ContractState`
- `AuditEvent`

---

## Project structure

```
src/
├── actions/          # Server actions: auth, verification, investment, distribution,
│                     # governance, offering (each is the business-logic entry point)
├── app/
│   ├── (public)      # /, /properties, /properties/[slug], /how-it-works, /learn,
│   │                 # /login, /register
│   ├── app/          # Investor area: overview, portfolio (+ receipt), distributions,
│   │                 # governance, verification, property offering rooms
│   ├── console/      # Sponsor console: dashboard, offering wizard, property overview
│   │                 # (distribution calculator, payout schedules, governance)
│   └── admin/        # Admin: offering review queue
├── components/
│   ├── forms/        # Client form components wired to server actions
│   └── ui.tsx        # Shared UI kit (buttons, cards, tables, badges, fields)
└── lib/
    ├── chain/        # provider.ts (interface), mock.ts (ledger), contracts.ts, index.ts
    ├── money.ts      # Stroop math + formatting
    ├── auth.ts       # Sessions, hashing, role guards
    ├── audit.ts      # Audit logging
    └── prisma.ts     # Prisma client singleton
prisma/
├── schema.prisma
└── seed.ts           # Demo users, platform accounts, sample properties, mock contracts
scripts/
├── smoke.ts          # Chain-layer closed-loop test
└── e2e-browser.mjs   # Full UI E2E (Playwright)
```

---

## Getting started

**Prerequisites:** Node.js 20+ (developed on 24), npm.

```bash
npm install
npx prisma db push        # create the SQLite DB from the schema
npx prisma db seed        # seed demo users, platform accounts, 2 sample properties
npm run dev               # http://localhost:3000
```

**Environment** (`.env` — see `.env.example`):

```
DATABASE_URL="file:./dev.db"
SESSION_SECRET="dev-only-secret-change-me"   # use a long random value in production
```

> **Known quirk:** some state-returning server actions (distribution period creation,
> proposal submission, offering approval) can hang under the `next dev` Turbopack server.
> If you hit this, use the production build — it's fully reliable:
>
> ```bash
> npm run build
> npm run start
> ```

### Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Investor | investor@kolony.dev | password123 |
| Sponsor | sponsor@kolony.dev | password123 |
| Admin | admin@kolony.dev | password123 |

The seeded investor has pre-approved KYC and a funded USDC wallet. New registrations can
run mock KYC from `/app/verification`.

---

## Areas & routes

**Public**
- `/` — landing page (hero, principles, open offerings)
- `/properties` — marketplace grid (projected vs. realized yield, distribution history)
- `/properties/[slug]` — property detail (financials, distribution history, ownership)
- `/how-it-works`, `/learn` — explainers; `/login`, `/register`

**Investor** (`/app`)
- `/app/overview` — portfolio stats, holdings, recent wallet activity (with ledger #)
- `/app/portfolio` — holdings table + **investment receipt** (order summary, both
  settlement ledger entries, full hashes with copy buttons)
- `/app/distributions` — income statement + claim buttons
- `/app/governance` — voting; `/app/verification` — KYC status
- `/app/properties/[slug]` — offering room: eligibility check, quote, invest

**Sponsor** (`/console`)
- `/console` — dashboard; `/console/properties/new` — offering wizard
- `/console/properties/[id]/overview` — **distribution calculator** (live payout
  preview), investors, payout schedules, distribution periods, funding
- `/console/properties/[id]/governance` — propose actions

**Admin** (`/admin`)
- `/admin/offerings` — review queue: approve & open offerings

---

## Testing

```bash
npx tsx scripts/smoke.ts            # chain-layer closed loop: fund → subscribe → distribute
                                    # → claim → propose → vote → finalize → execute
node scripts/e2e-browser.mjs        # full UI E2E (Playwright)
```

The browser E2E **resets and reseeds the database**, then walks the entire closed loop in
the real UI: invest → distribution fund → claim → governance propose/vote/finalize/
execute → new offering → admin approve → new investor registers & passes KYC. Run it
against a production server on port 3100:

```bash
npm run build && npm run start -- -p 3100
```

---

## Contributing

Work is tracked in the [issues](https://github.com/axeroofficialtournament-del/KOLONY/issues)
— bug fixes, features, documentation, and testing. Before opening a PR:

- Follow the conventions above: server-action pattern, stroop money, audit logging,
  server-enforced RBAC
- Run `npx tsc --noEmit`, `npm run lint`, and the smoke test
- If your change affects the invest/distribute/govern flows, run the browser E2E

---

## Roadmap (next)

- Real Stellar testnet + Soroban contracts behind the existing `ChainProvider` interface
- Secondary marketplace (compliant transfers), redemption queue
- Real KYC/KYB + sanctions screening; document-based verification with admin review
- Notification center, transaction history page, mock block explorer, payout calendar
- Unit/component/contract-invariant test suites

---

## License & disclaimer

Demo build — testnet only. Not legal, tax, securities, or investment advice.
Real-estate tokenization requires qualified legal and compliance review.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).
