# Uz Finans - Personal Finance Application

## Overview

Uz Finans is a personal finance management application for tracking income, expenses, and bank debts. The application allows users to create recurring financial entries with 24-month planning schedules, manage payment tracking, and view cash balance projections. Built with a React frontend and Express backend, it uses PostgreSQL for data persistence with Drizzle ORM.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight router)
- **State Management**: TanStack React Query for server state caching and synchronization
- **UI Components**: Shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with custom CSS variables for theming
- **Build Tool**: Vite with hot module replacement

The frontend follows a page-based structure where each major feature (Income, Expenses, Banks) has a dashboard page and an add/edit page. Components are organized into reusable UI components (`client/src/components/ui/`) and feature-specific components.

### Backend Architecture
- **Framework**: Express.js with TypeScript
- **API Design**: RESTful endpoints defined in `shared/routes.ts` with Zod schema validation
- **Database**: PostgreSQL with Drizzle ORM
- **Schema Location**: `shared/schema.ts` contains all database table definitions

The backend uses a storage abstraction layer (`server/storage.ts`) that implements database operations. Routes are registered in `server/routes.ts` and validate inputs using Zod schemas shared between frontend and backend.

### Data Models

**Incomes**: Support recurring entries with `monthlySchedule` stored as JSONB array containing month, amount, date, and approval status for 24-month planning.

**Expenses**: Similar structure to incomes with `monthlySchedule` for recurring expense tracking and paid status.

**Banks**: Track debt accounts with interest rates, minimum payments, payment due days, and active status for debt simulation features.

### Key Design Patterns
- **Shared Types**: Schema definitions in `shared/` are used by both frontend and backend
- **API Contract**: Route definitions include method, path, input schema, and response schemas
- **Optimistic Updates**: React Query mutations invalidate related queries on success
- **Form State**: Local React state for form handling with validation before submission

## External Dependencies

### Database
- **PostgreSQL**: Primary database, connection via `DATABASE_URL` environment variable
- **Drizzle ORM**: Type-safe database queries and migrations
- Application sessions and scenario unlocks are stored in PostgreSQL.

### Frontend Libraries
- **@tanstack/react-query**: Server state management
- **date-fns**: Date manipulation and formatting for financial projections
- **Radix UI**: Accessible component primitives (dialog, select, checkbox, etc.)
- **Tailwind CSS**: Utility-first styling

### Build & Development
- **Vite**: Development server and production bundler
- **esbuild**: Server-side bundling for production
- **tsx**: TypeScript execution for development

### Environment Requirements
- `DATABASE_URL`: PostgreSQL connection string (required)
- Node.js 20.19+ (20.x) or 22.12+
- `PORT` defaults to 5000

Run these commands from the repository root. Set `DATABASE_URL` in the root `.env` file or in your shell environment. For a fresh local database, create the empty database in PostgreSQL first.

```sh
npm ci
npm run db:push
npm run dev
```

Open `http://localhost:5000`. The schema command creates the tables in a fresh database, and the app starts with no sample records.

Run `npm run check` for a TypeScript check. To build and serve the production bundle, run `npm run build` and then `npm start` with the same database settings.

For an existing database, apply `migrations/0001_wallet_bank_payments.sql` before starting the version with bank installments. This adds settlement dates and anchors the existing bank plans. New databases receive the schema through `npm run db:push`.

Apply `migrations/0002_income_end_date.sql` to existing databases before using editable recurring income end dates.

Apply `migrations/0003_expense_end_date.sql` to existing databases before using editable recurring expense end dates.

Apply migrations `0004_scenarios.sql` through `0007_user_accounts.sql` in order to existing databases that have not received them. Open `http://localhost:5000` on the server computer to set the first account's email, password, and scenario PIN. The first account takes ownership of the existing records. Users who register afterward start with an empty ledger. Use the same account and server address on each device to access the same records.

Apply migrations `0008_credit_cards.sql` through `0010_password_reset.sql` in order to existing databases that have not received them.

Password reset uses the Resend email API. Set `RESEND_API_KEY` to the server's sending key and `PASSWORD_RESET_FROM` to a sender on your verified sending domain. Set `PASSWORD_RESET_BASE_URL` to the public HTTPS address of this Uz Finans installation. Local testing also accepts an HTTP localhost address. Set these on the server that stores the users' accounts, then restart the application.

The Vercel project uses the repository root as its Root Directory. Use the repository's `vercel.json` build command, with the framework preset set to Other and no Output Directory override. The build publishes the client and the Express API together, so account requests use the same HTTPS origin as the app. Set `DATABASE_URL` on the Vercel project to a PostgreSQL database reachable from Vercel, after applying the application schema. Initial account setup still uses a direct local application session connected to that database.
