# Event Ticket Booking System

## Project objective

Build a full-stack system for browsing events and booking tickets as part of the Incubyte TDD Kata assessment.

## Technology stack

- Frontend: React, HTML5, CSS3, and Tailwind CSS
- Backend: Python and FastAPI
- Database: MongoDB
- Authentication: JWT
- Backend testing: Pytest
- Version control and hosting: Git and GitHub

## Development status

Backend Phases 1-7 and frontend Phases 8.1-8.8 are implemented. The backend includes registration, login and JWT authentication, event management, ticket booking, booking history and cancellation, and the Admin Add Seats API. The React frontend includes authentication, event browsing and search, ticket booking, booking history and cancellation, and admin event management.

The complete backend test suite and frontend production build pass. A read-only MongoDB Atlas ping succeeded, and the server topology reports replica-set or sharded deployment support for transactions. Application writes were verified with automated mocked-database tests, not by creating or changing live Atlas records.

## Sample Event Data

Events support Concert, Conference, Sports, Theatre, Workshop, Festival, Exhibition, and Comedy Show. The optional seed command creates 32 sample events, four per category, with dates generated relative to the run time.

Run it from the backend directory after configuring `backend/.env`:

```powershell
.\.venv\Scripts\python.exe -m app.seed_events
```

The command uses the configured MongoDB database and the `events` collection. It inserts only missing sample event codes with `$setOnInsert`; existing matching events are skipped without being overwritten. It does not modify users or bookings.
