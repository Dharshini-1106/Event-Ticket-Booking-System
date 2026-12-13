# Event Ticket Booking System

## Project Overview

The Event Ticket Booking System is a full-stack application for finding events and reserving seats. It provides a central place to browse upcoming events, make and manage bookings, and maintain event listings.

Normal users can register, sign in, search upcoming events, book tickets, review their booking history, and cancel eligible bookings. Administrators can create, update, and delete events, and add seats to existing events.

## Features

### User features

- Account registration and login with bearer-token authentication.
- Browse and search upcoming events by name, venue, category, date, or price.
- Book one or more tickets when seats are available.
- View paginated booking history with event details.
- Cancel an eligible booking; the seats are returned to the event.

### Admin features

- Create events and edit or delete existing events.
- Add seats to an event.
- View and search all events, including past and upcoming events, in the Admin Events page.

## Application Screenshots

### User Screenshots

#### Landing Page

![Landing Page](screenshots/landing-page.png.jpeg)

#### Login

![Login](screenshots/login.png.jpeg)

#### Registration

![Registration](screenshots/register.png.jpeg)

#### User Dashboard

![User Dashboard — Part 1](screenshots/user-dashboard-1.png.jpeg)

![User Dashboard — Part 2](screenshots/user-dashboard-2.png.jpeg)

#### Event Search

![Event Search — Part 1](screenshots/event-search-1.png.jpeg)

![Event Search — Part 2](screenshots/event-search-2.png.jpeg)

#### Booking

![Booking](screenshots/booking.png.jpeg)

#### Booking Confirmation

![Booking Confirmation](screenshots/booking-confirmation.png.jpeg)

#### My Bookings

![My Bookings](screenshots/my-bookings.jpeg.jpeg)

### Admin Screenshots

#### Admin Login

![Admin Login](screenshots/admin-login.png.jpeg)

#### Admin Dashboard

![Admin Dashboard — Part 1](screenshots/admin-dashboard-1.png.jpeg)

![Admin Dashboard — Part 2](screenshots/admin-dashboard-2.jpeg.jpeg)

#### Admin Events

![Admin Events](screenshots/admin-events.png.jpeg)

#### Add Event

![Add Event](screenshots/add-event.png.jpeg)

#### Edit Event

![Edit Event](screenshots/edit-event.png.jpeg)

#### Add Seats

![Add Seats](screenshots/add-seats.png.jpeg)

#### Admin Bookings

![Admin Bookings](screenshots/admin-bookings.jpeg.jpeg)

#### Registered Users

![Registered Users](screenshots/registered-users.jpeg.jpeg)

## Technology Stack

- Frontend: React 19.3.1, React DOM 19.3.1, Vite 8.4.2 (locked; package range `^8.4.0`), Tailwind CSS 4.3.5, and JavaScript with HTML5/CSS.
- Backend: Python, FastAPI, and Uvicorn. Backend dependency versions are not pinned in `backend/requirements.txt`.
- Database: MongoDB, accessed through PyMongo.
- Authentication and validation: JWT via PyJWT, password hashing via `pwdlib[argon2]`, Pydantic, and `email-validator`.
- Backend tests: Pytest and HTTPX.
- Frontend automated tests: 3 tests in `frontend/src/utils/booking.test.js`, covering ticket quantity validation and total price calculation.
- Version control: Git. The frontend dependency lockfile is `frontend/package-lock.json`.

Frontend versions are declared in `frontend/package.json` and resolved in `frontend/package-lock.json`. The lockfile requires Node.js `^20.19.0 || >=22.12.0` for Vite and related tooling. The local environment used for this check has Node.js 22.17.1 and npm 10.9.2. The Python requirements are listed without version pins.

## Architecture

The React application sends HTTP requests to the FastAPI API. The API validates input, checks bearer tokens and role access, then uses PyMongo to read and update MongoDB. Vite serves the frontend in development; the API allows the development origin `http://localhost:5173`.

```text
Browser
  React + Vite (frontend/src, frontend/.env)
       | HTTP / JSON, bearer token
       v
  FastAPI (backend/app)
       | PyMongo
       v
  MongoDB
```

Compact project structure:

```text
backend/
  app/routers/       API routes for auth, events, bookings, and history
  app/services/      Database workflows
  app/               app setup, schemas, security, configuration, database access
  tests/             Backend tests
  .env.example       Backend environment template
  requirements.txt   Python dependencies
frontend/
  src/api/           API clients
  src/auth/          Authentication context
  src/components/    Shared UI components
  src/pages/         User and admin pages
  .env.example       Frontend environment template
  package.json       Scripts and dependencies
README.md
```

## Prerequisites

- Python 3.10 or newer (the code uses Python 3.10 type syntax).
- Node.js 20.19+ or 22.12+ and npm, as required by the locked Vite toolchain.
- A MongoDB deployment reachable by the backend. Local MongoDB is suitable for development; transaction-backed booking operations require a replica set or sharded deployment.
- Git, if you are cloning or tracking changes to the project.

## Environment Setup

Create local environment files from the checked-in examples. The `.env` files are ignored by Git; keep real credentials and secrets there and do not commit them.

Backend, from the repository root:

```powershell
Copy-Item backend/.env.example backend/.env
```

Edit `backend/.env` and set these variables using your own local values:

```dotenv
MONGODB_URI=mongodb://localhost:27017
MONGODB_DATABASE=event_ticket_booking_db
JWT_SECRET_KEY=replace-with-a-random-secret-of-at-least-32-characters
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=30

# Optional one-shot local admin bootstrap; keep disabled until needed.
APP_ENV=development
ADMIN_BOOTSTRAP_ENABLED=false
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace-with-a-private-password-of-at-least-8-characters
```

`JWT_SECRET_KEY` must be a private random value of at least 32 characters; the example placeholder is not valid for authentication. For hosted MongoDB, set `MONGODB_URI` locally to the connection URI from your provider. Do not paste the URI or a real JWT secret into this README or commit them. Keep the admin bootstrap disabled except when intentionally creating a local admin. The bootstrap command refuses to run unless `APP_ENV=development` and `ADMIN_BOOTSTRAP_ENABLED=true`.

The backend virtual environment belongs at `backend/.venv` (it is ignored by `backend/.gitignore`). Create and activate it, then install the listed requirements:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

For frontend configuration, copy the checked-in example to `.env` in the frontend folder. Vite also supports `.env.local`, but the repository example is `.env.example`, so these instructions use `.env`. Both names are ignored by Git:

```powershell
Copy-Item frontend/.env.example frontend/.env
```

`frontend/.env` should set the API base URL. The example value is for local development:

```dotenv
VITE_API_BASE_URL=http://localhost:8000
```

### Create a local admin account

Set `APP_ENV=development`, `ADMIN_BOOTSTRAP_ENABLED=true`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `backend/.env`. Use a separate email address from existing accounts and a private password of at least 8 characters. Then run this one-shot command from the repository root:

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.bootstrap_admin
```

The command uses the configured MongoDB database and Argon2 password hashing. It creates an admin only if the email is unused. If the email already belongs to a regular user, that account remains unchanged; choose another email. If the admin already exists, rerunning the command makes no changes. The command refuses to proceed unless development mode and the explicit enable flag are both set. Set `ADMIN_BOOTSTRAP_ENABLED=false` again after creating the account. Never enable this bootstrap in production.

## Sample Event Data

Events support these categories: Concert, Conference, Sports, Theatre, Workshop, Festival, Exhibition, and Comedy Show. The optional sample data command adds 32 varied events (four per category) to the existing `events` collection. Each sample date is generated in the future relative to the time the command runs.

Review `MONGODB_DATABASE` in `backend/.env` before running the command. It uses the existing MongoDB connection and database layer; the default database is `event_ticket_booking_db`, and the collection is `events`.

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.seed_events
```

The command runs only when explicitly invoked; application startup does not seed data. It creates the existing unique `event_code` index and inserts only missing sample event codes using `$setOnInsert`. Existing events are skipped without changing their contents. No users or bookings are modified. The command reports the number inserted and skipped. It must be run against a database you intend to populate.
## Running the Application

Start the backend in one terminal using the backend virtual environment:

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

The backend listens at `http://localhost:8000`; the health endpoint is `http://localhost:8000/health`, and FastAPI's interactive API documentation is at `http://localhost:8000/docs`.

Start the frontend in another terminal:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

The package scripts are `npm.cmd run dev` (development server), `npm.cmd run build` (production build), and `npm.cmd run preview` (preview a production build). The `.cmd` launcher avoids PowerShell's script execution policy blocking `npm.ps1`. Vite is configured for `http://localhost:5173` and fails if that port is already in use.

## Assessment Submission Status

- [ ] Add every ChatGPT and Codex conversation used for this assessment to `prompts/` in its complete, original export or saved format. Do not summarize or edit the histories; redact secrets, credentials, tokens, passwords, and personal information.
- Test results are recorded in [`TEST_REPORT.md`](TEST_REPORT.md).

## API Reference

Protected endpoints require `Authorization: Bearer <access-token>`. Admin-only endpoints also require the authenticated account to have the `admin` role. Registration creates a normal user account; the registration API does not accept an admin role.

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| `GET` | `/health` | Report that the API process is running; independent of MongoDB availability. | Public |
| `POST` | `/api/auth/register` | Register a normal user. | Public |
| `POST` | `/api/auth/login` | Verify credentials and return an access token. | Public |
| `GET` | `/api/auth/me` | Return the authenticated user's profile. | Authenticated user |
| `GET` | `/api/events` | List upcoming events; supports `limit` and `skip` pagination. | Authenticated user |
| `GET` | `/api/events/search` | Search upcoming events; supports name, venue, category, date, price, and pagination filters. | Authenticated user |
| `POST` | `/api/events/{event_id}/book` | Book a ticket quantity for an event. | Authenticated user |
| `GET` | `/api/bookings/me` | List the authenticated user's booking history with event details; supports `limit` and `skip`. | Authenticated user |
| `POST` | `/api/bookings/{booking_id}/cancel` | Cancel the user's eligible booking and restore seats. | Authenticated user (booking owner) |
| `POST` | `/api/events` | Create an event. | Admin only |
| `PUT` | `/api/events/{event_id}` | Update an event. | Admin only |
| `DELETE` | `/api/events/{event_id}` | Delete an event when it has no bookings. | Admin only |
| `POST` | `/api/events/{event_id}/add-seats` | Increase an event's seat capacity. | Admin only |

## Testing and Verification

Backend tests, from the repository root:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
```

Frontend automated tests, from the repository root:

```powershell
cd frontend
npm test
```

Frontend production build, from the repository root:

```powershell
cd frontend
npm.cmd run build
```

The frontend tests cover ticket quantity validation and total price calculation, not complete browser-based end-to-end workflows. Test command results and current limitations are recorded in [`TEST_REPORT.md`](TEST_REPORT.md).

## Current Status and Limitations

- Backend database workflow tests use mocks/fakes; they do not verify writes against a live database.
- Live application booking and cancellation writes have not been completed, and manual browser/device testing has not been completed.
- Booking and cancellation use MongoDB transactions. MongoDB transactions require a replica-set or sharded deployment; a standalone MongoDB server cannot run those workflows successfully.
- This repository describes a development project. No production deployment or production readiness is claimed.

## TDD and Git Workflow

I used backend tests to check registration, authentication, event management, booking, seat availability, and cancellation behavior. The Git history shows `backend/tests/test_auth.py` added in commit `4d2b6d8` before the JWT authentication implementation in `941a757`, providing test-first ordering for authentication. The history does not record a failing test run, and tests for several other backend features were committed alongside their implementations, so it does not establish a complete Red-Green-Refactor sequence for the whole project.

I ran the backend test suite with `pytest` and the frontend tests with `npm test`; the latest observed results were 161 backend tests and 3 frontend tests passing. The backend workflow tests use mocks and fakes, and the frontend tests cover ticket quantity validation and total price calculation rather than complete browser workflows. See [`TEST_REPORT.md`](TEST_REPORT.md) for the results and limitations.

I used Git commits to record project progress. The history contains AI co-author trailers, but earlier AI-assisted commits do not all use the assessment's required address and spacing. Commit `e614115` uses `Co-authored-by: Codex <AI@users.noreply.github.com>` with two blank lines before the trailer; the historical commits should not be described as uniformly compliant.

## My AI Usage

I used ChatGPT and Codex as supporting tools during the development of this project.

I came up with the initial ideas, identified the required features, and planned the application's workflow. I used ChatGPT to discuss technical approaches, clarify concepts, explore implementation possibilities, and understand how different components could work together.

I also used Codex as a coding assistant to help with implementation, debugging, writing and improving test cases, reviewing code, and running verification commands.

I remained involved throughout the development process by reviewing the suggested solutions, making decisions about the application design and functionality, testing implemented features, identifying issues, and refining the application based on the results.

Using these tools helped me strengthen my understanding of React, FastAPI, JWT authentication, MongoDB integration, REST API communication, and Test-Driven Development.

I take responsibility for the final application, including understanding its implementation, explaining the technical decisions, and verifying that its functionality meets the project requirements.

