# BidReverse — British Auction RFQ System

A simplified freight RFQ application where suppliers compete by
submitting lower quotes. Configurable auction extensions prevent
last-second bidding while respecting a forced closing deadline.

## Technology Stack

- Frontend: React, Vite, CSS
- Backend: Python, FastAPI, SQLAlchemy
- Database: PostgreSQL
- Database driver: Psycopg

## Features

- Create RFQs with configurable schedules.
- Enable or disable British Auction extensions.
- Configure trigger window and extension duration.
- Select one of three extension triggers:
  - Bid received
  - Any supplier rank change
  - Lowest bidder changes
- Register suppliers and submit quotes.
- Display current supplier rankings and quote details.
- Preserve bid history.
- Display bid submissions and extension reasons.
- Show a countdown based on server time.
- Prevent extensions beyond forced close.
- Serialize bids for the same RFQ using PostgreSQL row locking.

## Project Structure

```text
bidReverse/
├── backend/
│   ├── app/
│   │   ├── routers/
│   │   ├── services/
│   │   ├── database.py
│   │   ├── init_db.py
│   │   ├── main.py
│   │   ├── models.py
│   │   └── schemas.py
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
├── docs/
│   ├── HLD.md
│   └── SCHEMA.md
├── .gitignore
└── README.md
```

## Prerequisites

- Python with venv and pip
- Node.js and npm compatible with the Vite version in package.json
- PostgreSQL running locally
- Git

The commands below use Windows PowerShell.

## 1. Clone the Repository

```powershell
git clone YOUR_REPOSITORY_URL
cd bidReverse
```

Replace YOUR_REPOSITORY_URL with the public repository URL.
If the cloned directory has a different name, enter that directory.

## 2. Create the Database

Using pgAdmin or psql, execute:

```sql
CREATE DATABASE british_auction;
```

## 3. Configure the Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit backend/.env:

```env
DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/british_auction
```

Replace the username, password, host, or port as needed.

URL-encode special characters in the password.
For example, @ becomes %40.

Do not commit the .env file.

## 4. Initialize Tables

Run from the backend directory:

```powershell
python -m app.init_db
```

This creates missing tables. Schema changes to existing tables
require migrations, which are not included in this demo.

## 5. Start the Backend

```powershell
python -m uvicorn app.main:app --reload
```

- API: http://127.0.0.1:8000
- Swagger documentation: http://127.0.0.1:8000/docs
- Database health check: http://127.0.0.1:8000/health/db

Keep this terminal running.

## 6. Start the Frontend

Open another terminal in the project root:

```powershell
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173.

The Vite development server proxies /api requests to
http://127.0.0.1:8000.

Both frontend and backend must be running.

## Demo Walkthrough

1. Create an RFQ with:
   - Start time: five minutes before now.
   - Initial close: five minutes from now.
   - Forced close: twenty minutes from now.
   - Trigger window: 10 minutes.
   - Extension duration: 5 minutes.
   - Trigger: Bid received.
   - British Auction extensions enabled.
2. Open the RFQ by clicking its name.
3. Register a supplier.
4. Submit a quote:
   - Freight: 1000
   - Origin: 0
   - Destination: 0
   - Transit: 3 days
   - Valid until: tomorrow
5. Check the supplier ranking and activity log.
6. Register another supplier and submit a total of 900.
7. Confirm that the second supplier becomes L1.

Enter auction times using your local timezone.
The application converts these times to UTC for the backend.

## Auction Rules

### Total Quote

Total = freight charges + origin charges + destination charges.

All quotes within an RFQ are assumed to use the same currency.

### Supplier Ranking

Each supplier is ranked using its latest accepted quote.
Lower totals rank first.

For equal totals, the earlier accepted bid ID wins.

A supplier may submit another quote only if its total is lower
than its own previous quote.

### Extensions

Triggers are evaluated within the last X minutes of the current
deadline.

| Trigger | Condition |
|---|---|
| Bid received | Any valid bid is accepted |
| Any rank change | An existing supplier's rank changes |
| L1 change | The first-place supplier changes |

The first bid establishes L1 and does not count as an L1 change.
A new supplier entering last does not change an existing rank.

Each accepted bid can extend the auction at most once.

New deadline = min(current deadline + Y minutes, forced close).

### Closing

Bids are accepted only when:

start time <= server time < current close time.

Server time is checked after locking the RFQ row.

## Data Consistency

Bid insertion, deadline updates, and activity logging occur in
one transaction.

SELECT ... FOR UPDATE locks the RFQ row so simultaneous bids
for the same auction evaluate rankings and deadlines sequentially.

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/rfqs | Create RFQ |
| GET | /api/rfqs | List RFQs |
| GET | /api/rfqs/{id} | RFQ details |
| POST | /api/suppliers | Register supplier |
| GET | /api/suppliers | List suppliers |
| POST | /api/rfqs/{id}/bids | Submit quote |
| GET | /api/rfqs/{id}/bids | Bid history |
| GET | /api/rfqs/{id}/rankings | Current rankings |
| GET | /api/rfqs/{id}/activity | Activity log |

## Manual Verification Checklist

The following scenarios can be used to verify the application.
This checklist does not claim that every scenario has been tested.

- Create and retrieve an RFQ.
- Reject duplicate reference IDs.
- Reject invalid auction time ordering.
- Register a supplier and submit a quote.
- Reject bids before auction start or at/after closing.
- Reject non-decreasing repeat quotes.
- Verify each of the three extension triggers.
- Verify no extension outside the trigger window.
- Verify extensions stop at forced close.
- Verify rejected bids create no activity events.
- Verify rankings, tie ordering, and bid history.
- Verify simultaneous bids do not produce conflicting updates.

## Known Limitations

- No authentication or buyer/supplier authorization.
- Supplier selection is a demo identity mechanism.
- Duplicate supplier names are allowed.
- Currency is assumed rather than stored.
- Quote expiry does not automatically remove bids from rankings.
- Details refresh approximately every five seconds.
- The listing displays the latest 20 RFQs.
- The activity panel displays the latest 50 events.
- No database migration tooling is included.
- Production hosting and configuration are not included.

## Design Documentation

- [High-Level Design](docs/HLD.md)
- [Database Schema](docs/SCHEMA.md)

## Possible Improvements

- Authentication and role-based access.
- Automated integration and concurrency tests.
- Database migrations.
- More efficient latest-quote queries and composite indexes.
- Pagination controls in the frontend.
- Server-sent events or WebSockets.
- Background notifications and reports.