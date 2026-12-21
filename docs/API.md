# HTTP API

All paths below are relative to /api. Send JSON on writes. Browser requests use the same origin. Reviewer routes require the HTTP-only review cookie from login. Success returns JSON. A failure returns an error string under the error key.

| Method and path | Access | Input and result |
| --- | --- | --- |
| GET /health | Public | Database availability |
| GET /services | Public | Service IDs and names |
| POST /leads | Public | Fields below, returns 201 with id, status, assignments and unsent count |
| POST /test/login | Public | password, sets an eight-hour reviewer session |
| POST /test/logout | Reviewer | Empty object, clears cookie |
| GET /dashboard | Reviewer | Optional provider, service, search, page. Returns provider summaries, counts and eight assignments per page |
| GET /providers | Reviewer | Full roster |
| POST /subscribe | Reviewer | Numeric provider, returns 201 and pending payment |
| POST /webhook/payment-success | Signed | Event below, returns result and event ID |
| GET /test/events | Reviewer | Providers, pending leads, unsent notifications, payments, latest 100 events and 40 activity items |
| POST /test/generate-leads | Reviewer | count 1/10/20, service 0–3 (0 for mixed), optional duplicate and fail booleans. Returns batch counts, durations and checks |
| POST /test/payment | Reviewer | payment UUID, mode success/failed/duplicate/invalid |
| PATCH /test/providers | Reviewer | provider number and active boolean |
| POST /test/retry-allocation | Reviewer | id UUID for one lead or empty object for oldest 50 |
| POST /test/retry-notification | Reviewer | Numeric notification id, returns changed |
| GET /test/integrity | Reviewer | Nine violation counts, zero means pass |

Example enquiry

```json
{"name":"Demo User","mobile":"+91 99999 99999","city":"Pune","service":1,"description":"Sample request"}
```

The mobile is normalized to ten digits before persistence. Reusing the same number with a different service is allowed.

Example signed callback in a server-side Node script with paymentId set to a pending payment UUID

```js
import {createHmac,randomUUID} from 'node:crypto'
const raw=JSON.stringify({id:randomUUID(),payment:paymentId,outcome:'success'})
const signature=createHmac('sha256',process.env.WEBHOOK_SECRET).update(raw).digest('hex')
await fetch(process.env.APP_URL+'/api/webhook/payment-success',{
  method:'POST',
  headers:{'Content-Type':'application/json','X-Signature':signature},
  body:raw
})
```

Use failed as the outcome for a failure. Reuse the event ID to test replay. Verified repeats return 200 with ignored and cannot renew again. The built-in simulator calls this same verification function on the server.

Errors include 400 malformed input, 401 authentication or signature failure, 403 wrong origin, 404 unknown resource, 409 duplicate enquiry or retry conflict, 413 over 16 KiB, 415 unsupported write format, 429 rate limit and 503 dependency or internal failure.
