# Portfolio Dashboard

A React + TypeScript frontend with a Go backend API for managing legal entity portfolios.

## Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, @xyflow/react
- **Backend:** Go 1.23, chi v5, pgx/v5, godotenv
- **Database:** PostgreSQL

## Local Development

### Prerequisites

- Node 20+
- Go 1.23+
- PostgreSQL (or a DATABASE_URL pointing at one)

### Frontend

```bash
npm install
npm run dev
# Vite runs on :5173, proxies /api to :8082
```

### Backend

```bash
cp .env.example .env
# Edit .env with your DATABASE_URL
cd cmd/portfolio-api
go run .
# API runs on :8082, auto-migrates schema on startup
```

Set `DISABLE_AUTH=1` in `.env` to skip JWT validation during local development.

## Project Structure

```
src/
  components/
    layout/       AppLayout, AppSidebar
    ui/           shadcn/ui components
  hooks/          use-mobile, use-toast
  lib/            utils (cn)
  pages/
    PortfolioList.tsx       /
    PortfolioDetail.tsx     /portfolios/:portfolioId
    RelationshipMap.tsx     /portfolios/:portfolioId/relationships
    ComplianceMonitor.tsx   /portfolios/:portfolioId/compliance
    NotFound.tsx
  store/
    api.ts        API client (all CRUD calls)
  types/
    index.ts      TypeScript interfaces

cmd/portfolio-api/
  db/schema.sql   PostgreSQL schema (auto-migrated on startup)
  go.mod
  main.go         HTTP API server (all handlers)
```

## API Routes

All routes require authentication (JWT cookie or Bearer token).
Set `DISABLE_AUTH=1` to bypass auth in dev.

```
GET    /api/me

GET    /api/portfolios
POST   /api/portfolios
GET    /api/portfolios/:portfolioId
PUT    /api/portfolios/:portfolioId
DELETE /api/portfolios/:portfolioId

GET    /api/portfolios/:portfolioId/workspaces
POST   /api/portfolios/:portfolioId/workspaces
GET    /api/portfolios/:portfolioId/workspaces/:workspaceId
PUT    /api/portfolios/:portfolioId/workspaces/:workspaceId
DELETE /api/portfolios/:portfolioId/workspaces/:workspaceId

GET    /api/portfolios/:portfolioId/relationships
POST   /api/portfolios/:portfolioId/relationships
PUT    /api/portfolios/:portfolioId/relationships/:relId
DELETE /api/portfolios/:portfolioId/relationships/:relId

GET    /api/portfolios/:portfolioId/workspaces/:workspaceId/registrations
POST   /api/portfolios/:portfolioId/workspaces/:workspaceId/registrations
PUT    /api/portfolios/:portfolioId/workspaces/:workspaceId/registrations/:regId
DELETE /api/portfolios/:portfolioId/workspaces/:workspaceId/registrations/:regId

GET    /api/portfolios/:portfolioId/workspaces/:workspaceId/filings
POST   /api/portfolios/:portfolioId/workspaces/:workspaceId/filings
PUT    /api/portfolios/:portfolioId/workspaces/:workspaceId/filings/:filingId
DELETE /api/portfolios/:portfolioId/workspaces/:workspaceId/filings/:filingId
```

## ENV Variables

| Variable       | Description                              | Default |
|----------------|------------------------------------------|---------|
| PORT           | API server port                          | 8082    |
| DATABASE_URL   | PostgreSQL connection string             | —       |
| DISABLE_AUTH   | Set to `1` to skip JWT auth (dev only)   | —       |

Reminder: add any new ENV variables to the Dev ENV tracking sheet (URL in `.env.local` under `DEV_ENV_SHEET`).
