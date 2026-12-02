# Database Schema

Database: PostgreSQL

The system contains four tables:
- rfqs
- suppliers
- bids
- activity_logs

## 1. Relationships

```mermaid
erDiagram
    RFQS ||--o{ BIDS : receives
    SUPPLIERS ||--o{ BIDS : submits
    RFQS ||--o{ ACTIVITY_LOGS : records
    BIDS o|--o{ ACTIVITY_LOGS : references
```

Each bid belongs to one RFQ and one supplier.
Each activity event belongs to one RFQ and may reference one bid.

## 2. RFQs

Stores auction schedules and extension configuration.

| Column | Type | Constraint / Purpose |
|---|---|---|
| id | INTEGER | Primary key, generated |
| reference_id | VARCHAR(100) | Unique, not null |
| name | VARCHAR(200) | Not null |
| start_at | TIMESTAMPTZ | Auction start |
| initial_close_at | TIMESTAMPTZ | Original deadline |
| current_close_at | TIMESTAMPTZ | Deadline after extensions |
| forced_close_at | TIMESTAMPTZ | Maximum allowed deadline |
| service_date | DATE | Pickup / service date |
| british_auction_enabled | BOOLEAN | Application default: true |
| trigger_window_minutes | INTEGER | Application default: 10 |
| extension_minutes | INTEGER | Application default: 5 |
| extension_trigger | VARCHAR(30) | Application default: bid_received |

All columns are NOT NULL.

### Database constraints

- initial_close_at > start_at
- forced_close_at > initial_close_at
- current_close_at >= initial_close_at
- current_close_at <= forced_close_at
- trigger_window_minutes > 0
- extension_minutes > 0
- extension_trigger must be one of:
  - bid_received
  - any_rank_change
  - l1_change

At creation, current_close_at equals initial_close_at.

Auction status and current lowest quote are calculated when
requested; they are not stored columns.

## 3. Suppliers

Stores supplier identities used by the demo.

| Column | Type | Constraint / Purpose |
|---|---|---|
| id | INTEGER | Primary key, generated |
| name | VARCHAR(200) | Not null |

Supplier names are not unique in the current schema.
Different supplier IDs represent different suppliers.

## 4. Bids

Stores every accepted quote, preserving bid history.

| Column | Type | Constraint / Purpose |
|---|---|---|
| id | INTEGER | Primary key, generated |
| rfq_id | INTEGER | Foreign key to rfqs.id, indexed |
| supplier_id | INTEGER | Foreign key to suppliers.id, indexed |
| carrier_name | VARCHAR(200) | Carrier submitting the service quote |
| freight_charges | NUMERIC(12,2) | Freight amount |
| origin_charges | NUMERIC(12,2) | Origin amount |
| destination_charges | NUMERIC(12,2) | Destination amount |
| transit_days | INTEGER | Transit duration |
| valid_until | DATE | Quote validity date |
| submitted_at | TIMESTAMPTZ | Database default: now() |

All columns are NOT NULL.

### Database constraints

- Each charge must be greater than or equal to zero.
- Sum of all charges must be greater than zero.
- transit_days must be greater than zero.
- rfq_id and supplier_id must reference existing records.

### Calculated total

total_price = freight_charges + origin_charges + destination_charges

The total is calculated by the backend and is not stored as a
separate database column.

### Latest quote and ranking

- A new quote creates a new row.
- The highest bid ID for each supplier within an RFQ identifies
  that supplier's latest accepted quote.
- Current rankings use these latest quotes.
- Lower total prices rank first.
- Equal totals favor the lower accepted bid ID.
- Rankings are calculated rather than stored.

For a given RFQ, bid insertion is serialized by locking its RFQ
row during submission.

## 5. Activity Logs

Stores accepted bid events and deadline extensions.

| Column | Type | Constraint / Purpose |
|---|---|---|
| id | INTEGER | Primary key, generated |
| rfq_id | INTEGER | Foreign key to rfqs.id, indexed, not null |
| bid_id | INTEGER | Foreign key to bids.id, nullable |
| event_type | VARCHAR(50) | Not null |
| reason | VARCHAR(500) | Not null |
| previous_close_at | TIMESTAMPTZ | Nullable |
| new_close_at | TIMESTAMPTZ | Nullable |
| created_at | TIMESTAMPTZ | Not null, database default: now() |

### Event types used by the application

| Event | Meaning |
|---|---|
| bid_submitted | A valid quote was accepted |
| auction_extended | A qualifying bid changed the closing time |

For extension events, previous_close_at and new_close_at record
the deadline change.

Event type values and the correspondence between bid_id and rfq_id
are maintained by application logic, rather than additional
database constraints.

## 6. Application-Level Validation

In addition to database constraints, API validation enforces:

- Nonblank RFQ, supplier, and carrier names.
- Timezone-aware auction timestamps.
- Allowed extension trigger values.
- Positive supplier IDs and transit duration.
- Monetary precision of at most two decimal places.
- Quote validity must not be before the current UTC date.
- Bids must arrive within the active auction period.
- A supplier's new total must be lower than its previous total.

## 7. Transaction Safety

A bid submission transaction:

1. Locks the RFQ row with SELECT ... FOR UPDATE.
2. Validates auction timing and the quote.
3. Inserts the bid.
4. Calculates ranking changes.
5. Updates the deadline when required.
6. Writes activity events.
7. Commits all changes together.

Failed transactions do not retain partial bid, deadline, or
activity updates.

## 8. Existing Indexes

- Primary-key indexes on all four tables.
- Unique index supporting rfqs.reference_id.
- Index on bids.rfq_id.
- Index on bids.supplier_id.
- Index on activity_logs.rfq_id.

Composite indexes for latest supplier quotes and RFQ activity
ordering are possible future optimizations.

## 9. Schema Setup

From the backend directory, with the environment configured:

```powershell
python -m app.init_db
```

This creates missing tables. It does not migrate existing tables
when model definitions change.

## 10. Data Conventions

- Monetary amounts use NUMERIC in PostgreSQL and Decimal in Python.
- A single currency per RFQ is assumed; currency is not stored.
- Auction timestamps are normalized to UTC by the application.
- TIMESTAMPTZ stores instants; the frontend displays local times.
- Foreign keys do not configure cascading deletes.
- No deletion endpoints are currently implemented.