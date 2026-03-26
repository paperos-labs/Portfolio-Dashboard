-- Portfolio Dashboard schema

CREATE TABLE IF NOT EXISTS portfolios (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspaces (
    id                  TEXT PRIMARY KEY,
    portfolio_id        TEXT NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    entity_type         TEXT NOT NULL DEFAULT '',
    state_of_formation  TEXT NOT NULL DEFAULT '',
    status              TEXT NOT NULL DEFAULT 'Active',
    paperos_workspace_id  TEXT NOT NULL DEFAULT '',
    paperos_workspace_url TEXT NOT NULL DEFAULT '',
    notes               TEXT NOT NULL DEFAULT '',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS entity_relationships (
    id                  TEXT PRIMARY KEY,
    portfolio_id        TEXT NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
    from_workspace_id   TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    to_workspace_id     TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    relationship_type   TEXT NOT NULL DEFAULT '',
    ownership_pct       DOUBLE PRECISION,
    notes               TEXT NOT NULL DEFAULT '',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS state_registrations (
    id              TEXT PRIMARY KEY,
    portfolio_id    TEXT NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
    workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    state           TEXT NOT NULL DEFAULT '',
    reg_type        TEXT NOT NULL DEFAULT '',
    status          TEXT NOT NULL DEFAULT '',
    filed_date      DATE,
    due_date        DATE,
    notes           TEXT NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS regulatory_filings (
    id              TEXT PRIMARY KEY,
    portfolio_id    TEXT NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
    workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    filing_type     TEXT NOT NULL DEFAULT '',
    description     TEXT NOT NULL DEFAULT '',
    status          TEXT NOT NULL DEFAULT '',
    filed_date      DATE,
    due_date        DATE,
    notes           TEXT NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
