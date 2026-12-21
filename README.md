# Prowider

[Live demo](https://prowider-lemon.vercel.app) · [Request a service](https://prowider-lemon.vercel.app/request-service) · [Dashboard](https://prowider-lemon.vercel.app/dashboard) · [Test tools](https://prowider-lemon.vercel.app/test-tools)

The deployment smoke test created one synthetic Service 2 enquiry for Providers 5, 6 and 7. Its duplicate was rejected and all nine integrity checks returned zero violations. The demo is shared, so check current capacity before running batches.

A customer sends one enquiry. Three eligible providers receive it together, or the request waits with a reason. The reviewer workspace shows provider capacity, the actual selection trace and delivery failures.

| Route | Purpose |
| --- | --- |
| / | Select a service or start without preselection |
| /request-service | Submit an enquiry without signing in |
| /dashboard | Review eight providers, select a card to filter assignments, open Details for the requirement and selection trace |
| /test-tools | Run concurrent batches, pause providers, simulate payments and email failures, retry and inspect integrity |

The two internal pages share a reviewer password. Share it privately with evaluators. Use fictional contact details only. This is a demo with simulated payments and email.

## Local setup

Use Node 24, npm and PostgreSQL 17+ with an empty database. From PowerShell run

```powershell
git clone https://github.com/Alokgupta07-tech/Prowider.git
Set-Location Prowider
npm ci
Copy-Item .env.example .env.local
node -e "for (let i=0;i<3;i++) console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Edit .env.local. Never commit it. Use a separate generated value for each secret.

| Key | Value |
| --- | --- |
| DATABASE_URL | PostgreSQL connection URI, pooled for hosted runtime |
| DATABASE_DIRECT_URL | Optional direct URI for migrations to the same database |
| SESSION_SECRET | Independent signing secret, at least 32 characters |
| WEBHOOK_SECRET | Separate HMAC secret, at least 32 characters |
| TEST_ADMIN_PASSWORD | Private reviewer password, at least 12 characters |
| APP_URL | Local origin http://localhost:3000 or exact deployed origin |
| TEST_DATABASE_URL | For tests only, direct URI to a separate database such as prowider_test with schema creation privileges |

```powershell
npm run db:migrate
npm run db:seed
npm run dev
```

Open [localhost](http://localhost:3000). To run the production build locally, stop the dev server, run `npm run build` and then `npm start`. See [Testing](docs/TESTING.md) for the clean verification command.

## Deploy to Vercel

1. Create a fresh PostgreSQL database in [Neon](https://console.neon.tech/). Copy pooled and direct URLs from Connect with SSL enabled.
2. [Import the existing GitHub project](https://vercel.com/new) under the Next.js preset. Grant access to this repository if prompted. Choose Node 24 and leave the root unchanged.
3. Set the first five keys in the table as production variables. Omit APP_URL to use the incoming URL or provide the exact production origin. Never deploy a localhost origin. Keep test credentials and production credentials separate.
4. Deploy. The production build command in vercel.json validates configuration, applies versioned SQL and seeds missing rows. Subsequent deployments keep leads, usage and rotation. Preview builds need their own isolated database and manual initialization if used.
5. Confirm /api/health returns ok. Run the two-tab check below in an incognito window. Confirm that the evaluator can reach the public form and the reviewer login outside your hosting team. Send the working production URL and repository link, then provide reviewer access separately.

## Five-minute walkthrough

- Open the dashboard and sign in. In a second tab send a Service 1 enquiry. Within a polling cycle check all three assignments. Open Details to see which provider was mandatory.
- Repeat the same request, then change the service. Only the repeated pair should be rejected.
- Generate 20 Service 1 requests from Test tools. On a fresh database expect 10 allocated and 10 pending. Earlier traffic reduces available slots. Review individual results and integrity counts.
- Create a pending payment for Provider 1. Send an invalid signature, then success. Retry one pending lead. Replay the success and check that the slot consumed by the retry stays consumed.
- Enable simulated failure for a Service 2 batch of one. Retry a notification and compare assignment counts. Open Activity and Integrity.

## Design choices

- [Architecture](docs/ARCHITECTURE.md) explains locking, rotation, recovery and tradeoffs.
- [Database](docs/DATABASE.md) describes constraints and renewal history.
- [HTTP API](docs/API.md) includes signed callback examples.
- [Tests](docs/TESTING.md) map checks to evaluation criteria.

The form accepts an unselected starting state and requires a service at submission. Routing without a service would have no mandatory-provider rule. The subscription reset is interpreted as a fresh allowance. Each allowance is capped at 10 across all services. A mid-month renewal can bring the calendar-month total above 10. Both figures remain visible. The queue is retried manually to keep test outcomes explicit.
