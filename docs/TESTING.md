# Verification

Use a local direct PostgreSQL URI for TEST_DATABASE_URL, with a database name ending in _test. The login must be allowed to create schemas. Do not use a pooler that strips connection options. Each integration, browser and HTTP suite creates a random schema and sets its own search path. The browser and HTTP harnesses start local production servers on ports 3210 and 3211. Leave these ports free.

```sh
npm ci
npx playwright install chromium
npm run verify
```

Set CHROME_PATH only when using an existing compatible Chromium executable. The GitHub workflow provisions PostgreSQL and installs Chromium with its system dependencies.

| Check | Coverage |
| --- | --- |
| npm test | Format normalization, validation and fair rotation |
| npm run test:integration | All services, simultaneous duplicates, mixed traffic, one remaining slot, disabled providers, retry races, renewal, new month, invalid signatures, replay, outbox and database rollback |
| npm run build | Production Next.js compilation |
| npm run test:e2e | Unauthorized requests, login, two tabs, validation, duplicate feedback, provider inspector, tools, payment callbacks, recovery, search, filters, pagination and layout widths from 360 to 1920 |
| npm run test:http | Production migration script, 20 simultaneous unique submissions, 20 identical submissions, server restart and cursor persistence |

Run the last two commands after building. To reproduce the capacity test manually, choose Service 1 on a fresh database and generate 20 simultaneous enquiries. The expected outcome is 20 stored, 10 allocated, 10 pending and 30 assignments. Check Integrity. Every violation count should be zero. On a shared demo database, check remaining capacity first.
