# From request to delivery

```mermaid
flowchart TD
  A[Public form] --> C[Validate and normalize]
  B[Test batch] --> C
  C --> D[Take transaction lock]
  D --> E{Unique enquiry?}
  E -->|No| F[Conflict]
  E -->|Yes| G{Three eligible providers?}
  G -->|No| H[Commit pending reason]
  H --> I[Reviewer retry]
  I --> D2[Lock existing lead]
  D2 --> G
  G -->|Yes| J[Commit assignments and outbox]
  J --> K[Simulate delivery]
  K -->|Failure| L[Retry outbox item]
  J --> M[Dashboard polls every 3 seconds]
```

## Why a single lock?

Service 1 and Service 3 both consume Provider 1. Locking only the service cursor would let two requests see the same last slot. The write helper checks out one pg client and takes a PostgreSQL advisory transaction lock before reading shared state. Provider changes, assignment, retry and renewals all use this lock. Under READ COMMITTED the queries after acquisition see the previous commit. The lock releases automatically on rollback or commit. All writers must follow this convention.

With eight providers this makes sequencing predictable across instances. The tradeoff is serialized writes. At higher volume, lock affected provider rows in ascending ID order, then lock service state consistently across all writers. Benchmark before changing. Only deadlocks and serialization failures receive bounded automatic retries.

## Rotation

| Service | Required | Optional in order | Choose |
| --- | --- | --- | --- |
| 1 | 1 | 2,3,4 | 2 |
| 2 | 5 | 6,7,8 | 2 |
| 3 | 1,4 | 2,3,5,6,7,8 | 1 |

Read the cursor, inspect required providers and scan at most one full cycle. Skip paused or full providers. Persist the next position only when committing all three assignments. A failed attempt saves the latest explanation with no assignments. Retry locks the same enquiry and rechecks capacity. The selection trace for an allocated enquiry remains unchanged when a provider later pauses.

## Delivery and billing

One outbox row per assignment is committed with the lead. The simulation updates delivery state atomically after commit. An interrupted attempt leaves an unsent row visible to reviewers. Retrying a sent row has no effect. A real email worker would need a claim lease and provider idempotency keys.

Payments start pending. The webhook checks HMAC on the original JSON bytes, locks the payment, records a unique event and permits one transition from pending. A new event for a terminal payment is recorded as ignored. A repeated event ID only adds an activity entry. The payment owns the provider association. Failed payments leave previous entitlements untouched. A new payment is required after failure.

## Limits

Polling avoids permanent server connections. Background tabs may pause. The common reviewer role can see all contact details. This is unsuitable for real customer traffic without tenant isolation, retention controls and a real identity provider. The one-minute database rate limiter groups local users together and trusts the Vercel proxy header only on Vercel. Test tools load the full pending queue and payment list for this small demo. No money or email leaves the system.
