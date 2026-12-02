# High-Level Design: British Auction RFQ System

## 1. Overview

This application allows buyers to create RFQs and suppliers to
submit competing quotes.

Suppliers compete by lowering their total quote price. Configurable
auction rules extend the bidding deadline when qualifying activity
occurs near closing time.

The deadline never extends beyond the forced close time.

## 2. Architecture

The application uses a modular monolith: one React frontend,
one FastAPI backend, and one PostgreSQL database.

```mermaid
flowchart TD
    User["Buyer / Supplier"] --> Frontend["React Frontend"]
    Frontend -->|"REST requests"| API["FastAPI Routes"]
    API --> RFQ["RFQ Management"]
    API --> Bidding["Bidding Service"]
    API --> Queries["Rankings and Activity"]
    Bidding --> Rules["Auction Extension Rules"]
    RFQ --> DB[("PostgreSQL")]
    Bidding --> DB
    Queries --> DB
```

During local development, Vite proxies frontend requests starting
with /api to FastAPI.

## 3. Components

| Component | Responsibility |
|---|---|
| React frontend | RFQ creation, auction listing, quote submission, rankings, countdown, and activity |
| FastAPI routes | Validate requests and expose REST endpoints |
| RFQ management | Create RFQs and return auction information |
| Bidding service | Accept bids, compare rankings, and coordinate database changes |
| Extension rules | Evaluate configured triggers and update the deadline |
| PostgreSQL | Persist RFQs, suppliers, bid history, and activity logs |

## 4. Main User Flow

1. The buyer creates an RFQ with its schedule and extension configuration.
2. A supplier registers and opens an active auction.
3. The supplier submits a quote containing charges, transit time,
   and quote validity.
4. The backend validates and saves the quote.
5. Supplier rankings are recalculated.
6. The backend evaluates whether the auction should extend.
7. The frontend refreshes the details, rankings, and activity log.

## 5. Bid Processing and Concurrency

Each bid submission runs within a database transaction.

1. Lock the RFQ row using SELECT ... FOR UPDATE.
2. Read server time after acquiring the lock.
3. Verify that the auction has started and has not closed.
4. Verify that the supplier exists and the quote is valid.
5. Read the latest accepted quote from each supplier.
6. Reject an existing supplier's quote unless its total decreases.
7. Insert the new bid and calculate updated ranks.
8. Evaluate extension conditions against the current deadline.
9. Save bid and extension activity events.
10. Commit all changes together.

The RFQ row lock serializes competing bid submissions for the same
auction. Different auctions can process bids independently.

If the transaction fails, the bid, deadline update, and activity
events are rolled back together.

## 6. Pricing and Ranking

Total price = freight charges + origin charges + destination charges.

- Monetary values use PostgreSQL NUMERIC and Python Decimal.
- Each supplier is ranked using its latest accepted quote.
- The lowest total is L1, followed by L2, L3, and so on.
- Equal totals are ordered by the earlier accepted bid ID.
- Every accepted quote remains stored in bid history.

## 7. Extension Rules

An extension is evaluated only when British Auction extensions
are enabled and a bid arrives within the last X minutes of the
current closing time.

One trigger is selected per RFQ:

| Trigger | Extension condition |
|---|---|
| Bid received | Any valid bid is accepted within the trigger window |
| Any rank change | At least one existing supplier changes rank |
| L1 change | The supplier holding first place changes |

Each accepted bid can cause at most one extension.

New close time = minimum(current close + Y minutes, forced close).

If the deadline is already at forced close, no further extension
or extension event is created.

## 8. Auction Status and Time

Status is calculated from server time:

| Status | Condition |
|---|---|
| Scheduled | Current time is before bid start |
| Active | Current time is at or after start and before current close |
| Closed | Current close is reached before the forced-close limit |
| Force Closed | Current close equals forced close and has been reached |

The backend rejects bids at or after the current deadline.
A background worker is not required to enforce closing.

Timezone-aware input is normalized to UTC. The frontend displays
dates in the user's local timezone.

The countdown uses server time as its reference. It is approximate
because of network delay; the backend determines bid acceptance.

## 9. Frontend Updates

The auction details page polls the backend approximately every
five seconds for RFQ details, rankings, and recent activity.

After a successful bid, it requests an immediate refresh.

The listing refreshes on initial load, manual refresh, RFQ creation,
and return from the details page.

## 10. Main APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/rfqs | Create an RFQ |
| GET | /api/rfqs | List RFQs |
| GET | /api/rfqs/{id} | Get RFQ details |
| POST | /api/suppliers | Register a supplier |
| GET | /api/suppliers | List suppliers |
| POST | /api/rfqs/{id}/bids | Submit a quote |
| GET | /api/rfqs/{id}/bids | Get bid history |
| GET | /api/rfqs/{id}/rankings | Get current supplier ranks |
| GET | /api/rfqs/{id}/activity | Get recent activity |

## 11. Assumptions and Limitations

- Supplier selection is a demo identity mechanism; authentication
  and buyer/supplier authorization are not implemented.
- All quotes within an RFQ use the same assumed currency.
- Suppliers must lower their own previous total, but do not need
  to beat the current L1 quote.
- The first bid establishes L1 and does not count as an L1 change.
- A new supplier entering last does not count as an existing
  supplier rank change.
- Quote validity is checked on submission against the UTC date.
  Expired quotes are not automatically removed from rankings.
- The listing returns the latest 20 RFQs in the current UI.
- The activity panel displays the latest 50 events.

## 12. Future Scalability

For larger workloads:

- Replace polling with server-sent events or WebSockets.
- Optimize latest-quote queries and avoid repeated queries per RFQ.
- Add composite indexes based on measured query performance.
- Run multiple FastAPI instances behind a load balancer, retaining
  PostgreSQL row locks for bid coordination.
- Introduce background workers for notifications and reports.
- Add authentication, authorization, and rate limiting.
- Introduce database migrations for schema changes.

These are proposed improvements, not implemented features.