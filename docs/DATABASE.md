# PostgreSQL model

| Relation | Responsibility |
| --- | --- |
| services | Service names and durable cursor positions |
| providers | Availability and latest subscription activation date |
| rules | Composite service and provider key, mandatory flag, provider ID ordering |
| leads | Unique normalized mobile and service pair, latest allocation trace, pending reason or allocation time |
| assignments | Unique lead and provider pair linked to the matching allowance |
| allowances | Monthly base plus one fresh allowance per verified renewal |
| roster | Live view of latest capacity, services, lifetime totals and monthly usage |
| payments | Pending or terminal subscription payment |
| events | Unique gateway event with at most one applied event per payment |
| notifications | Delivery state keyed by assignment |
| activity | Timestamped operational history without customer contact details |
| limits | Hashed client buckets for login and public submissions |
| migrations | SQL files already applied |

Foreign keys prevent dangling assignments. A deferred constraint trigger checks allocation size at commit so the three inserts can occur in sequence. The allowance counter is guarded by both a conditional update and a range constraint. Search matches a normalized mobile substring or case-insensitive name. Assignment ID descending gives deterministic pages.

The quota period starts at midnight in Asia/Kolkata on the first day of the month. The roster defaults to ten unused slots until the first allocation initializes base records. Renewal appends a new row. Assignments retain their old allowance references for reconciliation. Providers begin subscribed and active. A renewal never unpauses a provider.

Run migrations on one deployment at a time. The seed only inserts missing records. Never reset a live database to demonstrate a clean quota test.
