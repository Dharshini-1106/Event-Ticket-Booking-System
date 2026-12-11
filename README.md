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
