package main

import (
	"context"
	_ "embed"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

//go:embed db/schema.sql
var schemaSQL string

var pool *pgxpool.Pool

// ── Models ────────────────────────────────────────────────────────────────────

type Portfolio struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

type Workspace struct {
	ID                  string    `json:"id"`
	PortfolioID         string    `json:"portfolioId"`
	Name                string    `json:"name"`
	EntityType          string    `json:"entityType"`
	StateOfFormation    string    `json:"stateOfFormation"`
	Status              string    `json:"status"`
	PaperosWorkspaceID  string    `json:"paperosWorkspaceId"`
	PaperosWorkspaceURL string    `json:"paperosWorkspaceUrl"`
	Notes               string    `json:"notes"`
	CreatedAt           time.Time `json:"createdAt"`
	UpdatedAt           time.Time `json:"updatedAt"`
}

type EntityRelationship struct {
	ID               string     `json:"id"`
	PortfolioID      string     `json:"portfolioId"`
	FromWorkspaceID  string     `json:"fromWorkspaceId"`
	ToWorkspaceID    string     `json:"toWorkspaceId"`
	RelationshipType string     `json:"relationshipType"`
	OwnershipPct     *float64   `json:"ownershipPct"`
	Notes            string     `json:"notes"`
	CreatedAt        time.Time  `json:"createdAt"`
	UpdatedAt        time.Time  `json:"updatedAt"`
}

type StateRegistration struct {
	ID          string     `json:"id"`
	PortfolioID string     `json:"portfolioId"`
	WorkspaceID string     `json:"workspaceId"`
	State       string     `json:"state"`
	RegType     string     `json:"regType"`
	Status      string     `json:"status"`
	FiledDate   *string    `json:"filedDate"`
	DueDate     *string    `json:"dueDate"`
	Notes       string     `json:"notes"`
	CreatedAt   time.Time  `json:"createdAt"`
	UpdatedAt   time.Time  `json:"updatedAt"`
}

type RegulatoryFiling struct {
	ID          string     `json:"id"`
	PortfolioID string     `json:"portfolioId"`
	WorkspaceID string     `json:"workspaceId"`
	FilingType  string     `json:"filingType"`
	Description string     `json:"description"`
	Status      string     `json:"status"`
	FiledDate   *string    `json:"filedDate"`
	DueDate     *string    `json:"dueDate"`
	Notes       string     `json:"notes"`
	CreatedAt   time.Time  `json:"createdAt"`
	UpdatedAt   time.Time  `json:"updatedAt"`
}

type UserProfile struct {
	Email string `json:"email"`
}

// ── Auth middleware ───────────────────────────────────────────────────────────

type ctxKey string

const ctxEmail ctxKey = "email"

func requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if os.Getenv("DISABLE_AUTH") == "1" {
			ctx := context.WithValue(r.Context(), ctxEmail, "dev@example.com")
			next.ServeHTTP(w, r.WithContext(ctx))
			return
		}

		// Try cookie first, then Authorization header
		var token string
		if c, err := r.Cookie("session"); err == nil {
			token = c.Value
		} else {
			auth := r.Header.Get("Authorization")
			if strings.HasPrefix(auth, "Bearer ") {
				token = strings.TrimPrefix(auth, "Bearer ")
			}
		}

		if token == "" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}

		// Decode JWT payload (base64url, middle segment)
		parts := strings.Split(token, ".")
		if len(parts) != 3 {
			http.Error(w, "invalid token", http.StatusUnauthorized)
			return
		}

		payload, err := base64.RawURLEncoding.DecodeString(parts[1])
		if err != nil {
			http.Error(w, "invalid token", http.StatusUnauthorized)
			return
		}

		var claims map[string]interface{}
		if err := json.Unmarshal(payload, &claims); err != nil {
			http.Error(w, "invalid token", http.StatusUnauthorized)
			return
		}

		// Check expiry
		if exp, ok := claims["exp"].(float64); ok {
			if int64(exp) < time.Now().Unix() {
				http.Error(w, "token expired", http.StatusUnauthorized)
				return
			}
		}

		email := ""
		if e, ok := claims["email"].(string); ok {
			email = e
		} else if sub, ok := claims["sub"].(string); ok {
			email = sub
		}

		ctx := context.WithValue(r.Context(), ctxEmail, email)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// ── Helpers ───────────────────────────────────────────────────────────────────

func writeJSON(w http.ResponseWriter, status int, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func readJSON(r *http.Request, v interface{}) error {
	return json.NewDecoder(r.Body).Decode(v)
}

// ── Portfolio handlers ────────────────────────────────────────────────────────

func handleListPortfolios(w http.ResponseWriter, r *http.Request) {
	rows, err := pool.Query(r.Context(),
		`SELECT id, name, description, created_at, updated_at FROM portfolios ORDER BY created_at DESC`)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var portfolios []Portfolio
	for rows.Next() {
		var p Portfolio
		if err := rows.Scan(&p.ID, &p.Name, &p.Description, &p.CreatedAt, &p.UpdatedAt); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		portfolios = append(portfolios, p)
	}
	if portfolios == nil {
		portfolios = []Portfolio{}
	}
	writeJSON(w, http.StatusOK, portfolios)
}

func handleCreatePortfolio(w http.ResponseWriter, r *http.Request) {
	var p Portfolio
	if err := readJSON(r, &p); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	err := pool.QueryRow(r.Context(),
		`INSERT INTO portfolios (id, name, description) VALUES ($1, $2, $3)
		 RETURNING id, name, description, created_at, updated_at`,
		p.ID, p.Name, p.Description,
	).Scan(&p.ID, &p.Name, &p.Description, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusCreated, p)
}

func handleGetPortfolio(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "portfolioId")
	var p Portfolio
	err := pool.QueryRow(r.Context(),
		`SELECT id, name, description, created_at, updated_at FROM portfolios WHERE id = $1`, id,
	).Scan(&p.ID, &p.Name, &p.Description, &p.CreatedAt, &p.UpdatedAt)
	if err == pgx.ErrNoRows {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, p)
}

func handleUpdatePortfolio(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "portfolioId")
	var p Portfolio
	if err := readJSON(r, &p); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	err := pool.QueryRow(r.Context(),
		`UPDATE portfolios SET name=$1, description=$2, updated_at=NOW()
		 WHERE id=$3 RETURNING id, name, description, created_at, updated_at`,
		p.Name, p.Description, id,
	).Scan(&p.ID, &p.Name, &p.Description, &p.CreatedAt, &p.UpdatedAt)
	if err == pgx.ErrNoRows {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, p)
}

func handleDeletePortfolio(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "portfolioId")
	_, err := pool.Exec(r.Context(), `DELETE FROM portfolios WHERE id = $1`, id)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── Workspace handlers ────────────────────────────────────────────────────────

func handleListWorkspaces(w http.ResponseWriter, r *http.Request) {
	portfolioID := chi.URLParam(r, "portfolioId")
	rows, err := pool.Query(r.Context(),
		`SELECT id, portfolio_id, name, entity_type, state_of_formation, status,
		        paperos_workspace_id, paperos_workspace_url, notes, created_at, updated_at
		 FROM workspaces WHERE portfolio_id = $1 ORDER BY created_at ASC`, portfolioID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var workspaces []Workspace
	for rows.Next() {
		var ws Workspace
		if err := rows.Scan(
			&ws.ID, &ws.PortfolioID, &ws.Name, &ws.EntityType, &ws.StateOfFormation,
			&ws.Status, &ws.PaperosWorkspaceID, &ws.PaperosWorkspaceURL, &ws.Notes,
			&ws.CreatedAt, &ws.UpdatedAt,
		); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		workspaces = append(workspaces, ws)
	}
	if workspaces == nil {
		workspaces = []Workspace{}
	}
	writeJSON(w, http.StatusOK, workspaces)
}

func handleCreateWorkspace(w http.ResponseWriter, r *http.Request) {
	portfolioID := chi.URLParam(r, "portfolioId")
	var ws Workspace
	if err := readJSON(r, &ws); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	ws.PortfolioID = portfolioID

	err := pool.QueryRow(r.Context(),
		`INSERT INTO workspaces
		 (id, portfolio_id, name, entity_type, state_of_formation, status,
		  paperos_workspace_id, paperos_workspace_url, notes)
		 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
		 RETURNING id, portfolio_id, name, entity_type, state_of_formation, status,
		           paperos_workspace_id, paperos_workspace_url, notes, created_at, updated_at`,
		ws.ID, ws.PortfolioID, ws.Name, ws.EntityType, ws.StateOfFormation, ws.Status,
		ws.PaperosWorkspaceID, ws.PaperosWorkspaceURL, ws.Notes,
	).Scan(
		&ws.ID, &ws.PortfolioID, &ws.Name, &ws.EntityType, &ws.StateOfFormation,
		&ws.Status, &ws.PaperosWorkspaceID, &ws.PaperosWorkspaceURL, &ws.Notes,
		&ws.CreatedAt, &ws.UpdatedAt,
	)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusCreated, ws)
}

func handleGetWorkspace(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "workspaceId")
	portfolioID := chi.URLParam(r, "portfolioId")
	var ws Workspace
	err := pool.QueryRow(r.Context(),
		`SELECT id, portfolio_id, name, entity_type, state_of_formation, status,
		        paperos_workspace_id, paperos_workspace_url, notes, created_at, updated_at
		 FROM workspaces WHERE id = $1 AND portfolio_id = $2`, id, portfolioID,
	).Scan(
		&ws.ID, &ws.PortfolioID, &ws.Name, &ws.EntityType, &ws.StateOfFormation,
		&ws.Status, &ws.PaperosWorkspaceID, &ws.PaperosWorkspaceURL, &ws.Notes,
		&ws.CreatedAt, &ws.UpdatedAt,
	)
	if err == pgx.ErrNoRows {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, ws)
}

func handleUpdateWorkspace(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "workspaceId")
	portfolioID := chi.URLParam(r, "portfolioId")
	var ws Workspace
	if err := readJSON(r, &ws); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	err := pool.QueryRow(r.Context(),
		`UPDATE workspaces
		 SET name=$1, entity_type=$2, state_of_formation=$3, status=$4,
		     paperos_workspace_id=$5, paperos_workspace_url=$6, notes=$7, updated_at=NOW()
		 WHERE id=$8 AND portfolio_id=$9
		 RETURNING id, portfolio_id, name, entity_type, state_of_formation, status,
		           paperos_workspace_id, paperos_workspace_url, notes, created_at, updated_at`,
		ws.Name, ws.EntityType, ws.StateOfFormation, ws.Status,
		ws.PaperosWorkspaceID, ws.PaperosWorkspaceURL, ws.Notes, id, portfolioID,
	).Scan(
		&ws.ID, &ws.PortfolioID, &ws.Name, &ws.EntityType, &ws.StateOfFormation,
		&ws.Status, &ws.PaperosWorkspaceID, &ws.PaperosWorkspaceURL, &ws.Notes,
		&ws.CreatedAt, &ws.UpdatedAt,
	)
	if err == pgx.ErrNoRows {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, ws)
}

func handleDeleteWorkspace(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "workspaceId")
	portfolioID := chi.URLParam(r, "portfolioId")
	_, err := pool.Exec(r.Context(),
		`DELETE FROM workspaces WHERE id = $1 AND portfolio_id = $2`, id, portfolioID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── EntityRelationship handlers ───────────────────────────────────────────────

func handleListRelationships(w http.ResponseWriter, r *http.Request) {
	portfolioID := chi.URLParam(r, "portfolioId")
	rows, err := pool.Query(r.Context(),
		`SELECT id, portfolio_id, from_workspace_id, to_workspace_id,
		        relationship_type, ownership_pct, notes, created_at, updated_at
		 FROM entity_relationships WHERE portfolio_id = $1 ORDER BY created_at ASC`, portfolioID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var rels []EntityRelationship
	for rows.Next() {
		var rel EntityRelationship
		if err := rows.Scan(
			&rel.ID, &rel.PortfolioID, &rel.FromWorkspaceID, &rel.ToWorkspaceID,
			&rel.RelationshipType, &rel.OwnershipPct, &rel.Notes,
			&rel.CreatedAt, &rel.UpdatedAt,
		); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		rels = append(rels, rel)
	}
	if rels == nil {
		rels = []EntityRelationship{}
	}
	writeJSON(w, http.StatusOK, rels)
}

func handleCreateRelationship(w http.ResponseWriter, r *http.Request) {
	portfolioID := chi.URLParam(r, "portfolioId")
	var rel EntityRelationship
	if err := readJSON(r, &rel); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	rel.PortfolioID = portfolioID

	err := pool.QueryRow(r.Context(),
		`INSERT INTO entity_relationships
		 (id, portfolio_id, from_workspace_id, to_workspace_id, relationship_type, ownership_pct, notes)
		 VALUES ($1,$2,$3,$4,$5,$6,$7)
		 RETURNING id, portfolio_id, from_workspace_id, to_workspace_id,
		           relationship_type, ownership_pct, notes, created_at, updated_at`,
		rel.ID, rel.PortfolioID, rel.FromWorkspaceID, rel.ToWorkspaceID,
		rel.RelationshipType, rel.OwnershipPct, rel.Notes,
	).Scan(
		&rel.ID, &rel.PortfolioID, &rel.FromWorkspaceID, &rel.ToWorkspaceID,
		&rel.RelationshipType, &rel.OwnershipPct, &rel.Notes,
		&rel.CreatedAt, &rel.UpdatedAt,
	)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusCreated, rel)
}

func handleUpdateRelationship(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "relId")
	portfolioID := chi.URLParam(r, "portfolioId")
	var rel EntityRelationship
	if err := readJSON(r, &rel); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	err := pool.QueryRow(r.Context(),
		`UPDATE entity_relationships
		 SET from_workspace_id=$1, to_workspace_id=$2, relationship_type=$3,
		     ownership_pct=$4, notes=$5, updated_at=NOW()
		 WHERE id=$6 AND portfolio_id=$7
		 RETURNING id, portfolio_id, from_workspace_id, to_workspace_id,
		           relationship_type, ownership_pct, notes, created_at, updated_at`,
		rel.FromWorkspaceID, rel.ToWorkspaceID, rel.RelationshipType,
		rel.OwnershipPct, rel.Notes, id, portfolioID,
	).Scan(
		&rel.ID, &rel.PortfolioID, &rel.FromWorkspaceID, &rel.ToWorkspaceID,
		&rel.RelationshipType, &rel.OwnershipPct, &rel.Notes,
		&rel.CreatedAt, &rel.UpdatedAt,
	)
	if err == pgx.ErrNoRows {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, rel)
}

func handleDeleteRelationship(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "relId")
	portfolioID := chi.URLParam(r, "portfolioId")
	_, err := pool.Exec(r.Context(),
		`DELETE FROM entity_relationships WHERE id = $1 AND portfolio_id = $2`, id, portfolioID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── StateRegistration handlers ────────────────────────────────────────────────

func handleListRegistrations(w http.ResponseWriter, r *http.Request) {
	portfolioID := chi.URLParam(r, "portfolioId")
	workspaceID := chi.URLParam(r, "workspaceId")
	rows, err := pool.Query(r.Context(),
		`SELECT id, portfolio_id, workspace_id, state, reg_type, status,
		        to_char(filed_date, 'YYYY-MM-DD'), to_char(due_date, 'YYYY-MM-DD'),
		        notes, created_at, updated_at
		 FROM state_registrations WHERE portfolio_id = $1 AND workspace_id = $2
		 ORDER BY created_at ASC`, portfolioID, workspaceID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var regs []StateRegistration
	for rows.Next() {
		var reg StateRegistration
		if err := rows.Scan(
			&reg.ID, &reg.PortfolioID, &reg.WorkspaceID, &reg.State, &reg.RegType,
			&reg.Status, &reg.FiledDate, &reg.DueDate, &reg.Notes,
			&reg.CreatedAt, &reg.UpdatedAt,
		); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		regs = append(regs, reg)
	}
	if regs == nil {
		regs = []StateRegistration{}
	}
	writeJSON(w, http.StatusOK, regs)
}

func handleCreateRegistration(w http.ResponseWriter, r *http.Request) {
	portfolioID := chi.URLParam(r, "portfolioId")
	workspaceID := chi.URLParam(r, "workspaceId")
	var reg StateRegistration
	if err := readJSON(r, &reg); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	reg.PortfolioID = portfolioID
	reg.WorkspaceID = workspaceID

	err := pool.QueryRow(r.Context(),
		`INSERT INTO state_registrations
		 (id, portfolio_id, workspace_id, state, reg_type, status, filed_date, due_date, notes)
		 VALUES ($1,$2,$3,$4,$5,$6,
		         CASE WHEN $7::text = '' THEN NULL ELSE $7::date END,
		         CASE WHEN $8::text = '' THEN NULL ELSE $8::date END,
		         $9)
		 RETURNING id, portfolio_id, workspace_id, state, reg_type, status,
		           to_char(filed_date, 'YYYY-MM-DD'), to_char(due_date, 'YYYY-MM-DD'),
		           notes, created_at, updated_at`,
		reg.ID, reg.PortfolioID, reg.WorkspaceID, reg.State, reg.RegType, reg.Status,
		nullIfNil(reg.FiledDate), nullIfNil(reg.DueDate), reg.Notes,
	).Scan(
		&reg.ID, &reg.PortfolioID, &reg.WorkspaceID, &reg.State, &reg.RegType,
		&reg.Status, &reg.FiledDate, &reg.DueDate, &reg.Notes,
		&reg.CreatedAt, &reg.UpdatedAt,
	)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusCreated, reg)
}

func handleUpdateRegistration(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "regId")
	portfolioID := chi.URLParam(r, "portfolioId")
	workspaceID := chi.URLParam(r, "workspaceId")
	var reg StateRegistration
	if err := readJSON(r, &reg); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	err := pool.QueryRow(r.Context(),
		`UPDATE state_registrations
		 SET state=$1, reg_type=$2, status=$3,
		     filed_date=CASE WHEN $4::text = '' THEN NULL ELSE $4::date END,
		     due_date=CASE WHEN $5::text = '' THEN NULL ELSE $5::date END,
		     notes=$6, updated_at=NOW()
		 WHERE id=$7 AND portfolio_id=$8 AND workspace_id=$9
		 RETURNING id, portfolio_id, workspace_id, state, reg_type, status,
		           to_char(filed_date, 'YYYY-MM-DD'), to_char(due_date, 'YYYY-MM-DD'),
		           notes, created_at, updated_at`,
		reg.State, reg.RegType, reg.Status,
		nullIfNil(reg.FiledDate), nullIfNil(reg.DueDate),
		reg.Notes, id, portfolioID, workspaceID,
	).Scan(
		&reg.ID, &reg.PortfolioID, &reg.WorkspaceID, &reg.State, &reg.RegType,
		&reg.Status, &reg.FiledDate, &reg.DueDate, &reg.Notes,
		&reg.CreatedAt, &reg.UpdatedAt,
	)
	if err == pgx.ErrNoRows {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, reg)
}

func handleDeleteRegistration(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "regId")
	portfolioID := chi.URLParam(r, "portfolioId")
	workspaceID := chi.URLParam(r, "workspaceId")
	_, err := pool.Exec(r.Context(),
		`DELETE FROM state_registrations WHERE id = $1 AND portfolio_id = $2 AND workspace_id = $3`,
		id, portfolioID, workspaceID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── RegulatoryFiling handlers ─────────────────────────────────────────────────

func handleListFilings(w http.ResponseWriter, r *http.Request) {
	portfolioID := chi.URLParam(r, "portfolioId")
	workspaceID := chi.URLParam(r, "workspaceId")
	rows, err := pool.Query(r.Context(),
		`SELECT id, portfolio_id, workspace_id, filing_type, description, status,
		        to_char(filed_date, 'YYYY-MM-DD'), to_char(due_date, 'YYYY-MM-DD'),
		        notes, created_at, updated_at
		 FROM regulatory_filings WHERE portfolio_id = $1 AND workspace_id = $2
		 ORDER BY created_at ASC`, portfolioID, workspaceID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var filings []RegulatoryFiling
	for rows.Next() {
		var f RegulatoryFiling
		if err := rows.Scan(
			&f.ID, &f.PortfolioID, &f.WorkspaceID, &f.FilingType, &f.Description,
			&f.Status, &f.FiledDate, &f.DueDate, &f.Notes,
			&f.CreatedAt, &f.UpdatedAt,
		); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		filings = append(filings, f)
	}
	if filings == nil {
		filings = []RegulatoryFiling{}
	}
	writeJSON(w, http.StatusOK, filings)
}

func handleCreateFiling(w http.ResponseWriter, r *http.Request) {
	portfolioID := chi.URLParam(r, "portfolioId")
	workspaceID := chi.URLParam(r, "workspaceId")
	var f RegulatoryFiling
	if err := readJSON(r, &f); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	f.PortfolioID = portfolioID
	f.WorkspaceID = workspaceID

	err := pool.QueryRow(r.Context(),
		`INSERT INTO regulatory_filings
		 (id, portfolio_id, workspace_id, filing_type, description, status, filed_date, due_date, notes)
		 VALUES ($1,$2,$3,$4,$5,$6,
		         CASE WHEN $7::text = '' THEN NULL ELSE $7::date END,
		         CASE WHEN $8::text = '' THEN NULL ELSE $8::date END,
		         $9)
		 RETURNING id, portfolio_id, workspace_id, filing_type, description, status,
		           to_char(filed_date, 'YYYY-MM-DD'), to_char(due_date, 'YYYY-MM-DD'),
		           notes, created_at, updated_at`,
		f.ID, f.PortfolioID, f.WorkspaceID, f.FilingType, f.Description, f.Status,
		nullIfNil(f.FiledDate), nullIfNil(f.DueDate), f.Notes,
	).Scan(
		&f.ID, &f.PortfolioID, &f.WorkspaceID, &f.FilingType, &f.Description,
		&f.Status, &f.FiledDate, &f.DueDate, &f.Notes,
		&f.CreatedAt, &f.UpdatedAt,
	)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusCreated, f)
}

func handleUpdateFiling(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "filingId")
	portfolioID := chi.URLParam(r, "portfolioId")
	workspaceID := chi.URLParam(r, "workspaceId")
	var f RegulatoryFiling
	if err := readJSON(r, &f); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	err := pool.QueryRow(r.Context(),
		`UPDATE regulatory_filings
		 SET filing_type=$1, description=$2, status=$3,
		     filed_date=CASE WHEN $4::text = '' THEN NULL ELSE $4::date END,
		     due_date=CASE WHEN $5::text = '' THEN NULL ELSE $5::date END,
		     notes=$6, updated_at=NOW()
		 WHERE id=$7 AND portfolio_id=$8 AND workspace_id=$9
		 RETURNING id, portfolio_id, workspace_id, filing_type, description, status,
		           to_char(filed_date, 'YYYY-MM-DD'), to_char(due_date, 'YYYY-MM-DD'),
		           notes, created_at, updated_at`,
		f.FilingType, f.Description, f.Status,
		nullIfNil(f.FiledDate), nullIfNil(f.DueDate),
		f.Notes, id, portfolioID, workspaceID,
	).Scan(
		&f.ID, &f.PortfolioID, &f.WorkspaceID, &f.FilingType, &f.Description,
		&f.Status, &f.FiledDate, &f.DueDate, &f.Notes,
		&f.CreatedAt, &f.UpdatedAt,
	)
	if err == pgx.ErrNoRows {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, f)
}

func handleDeleteFiling(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "filingId")
	portfolioID := chi.URLParam(r, "portfolioId")
	workspaceID := chi.URLParam(r, "workspaceId")
	_, err := pool.Exec(r.Context(),
		`DELETE FROM regulatory_filings WHERE id = $1 AND portfolio_id = $2 AND workspace_id = $3`,
		id, portfolioID, workspaceID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── Me handler ────────────────────────────────────────────────────────────────

func handleMe(w http.ResponseWriter, r *http.Request) {
	email, _ := r.Context().Value(ctxEmail).(string)
	writeJSON(w, http.StatusOK, UserProfile{Email: email})
}

// ── Helpers ───────────────────────────────────────────────────────────────────

func nullIfNil(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// ── Static file server with SPA fallback ─────────────────────────────────────

type spaHandler struct {
	fs http.Handler
}

func (h spaHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Try to serve the file; if it doesn't exist, serve index.html
	path := r.URL.Path
	if path == "/" || path == "" {
		r.URL.Path = "/index.html"
	}

	// Attempt to open the file from the embedded or real FS
	h.fs.ServeHTTP(w, r)
}

// ── Main ──────────────────────────────────────────────────────────────────────

func main() {
	_ = godotenv.Load()

	port := os.Getenv("PORT")
	if port == "" {
		port = "8082"
	}

	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		log.Fatal("DATABASE_URL is required")
	}

	ctx := context.Background()

	var err error
	pool, err = pgxpool.New(ctx, dbURL)
	if err != nil {
		log.Fatalf("connect db: %v", err)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		log.Fatalf("ping db: %v", err)
	}

	// Run schema migration
	if _, err := pool.Exec(ctx, schemaSQL); err != nil {
		log.Fatalf("schema migration: %v", err)
	}

	r := chi.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Access-Control-Allow-Origin", r.Header.Get("Origin"))
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type,Authorization")
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	})

	// Auth routes
	r.With(requireAuth).Get("/api/me", handleMe)

	// Portfolio routes
	r.With(requireAuth).Route("/api/portfolios", func(r chi.Router) {
		r.Get("/", handleListPortfolios)
		r.Post("/", handleCreatePortfolio)
		r.Get("/{portfolioId}", handleGetPortfolio)
		r.Put("/{portfolioId}", handleUpdatePortfolio)
		r.Delete("/{portfolioId}", handleDeletePortfolio)

		// Workspace routes
		r.Route("/{portfolioId}/workspaces", func(r chi.Router) {
			r.Get("/", handleListWorkspaces)
			r.Post("/", handleCreateWorkspace)
			r.Get("/{workspaceId}", handleGetWorkspace)
			r.Put("/{workspaceId}", handleUpdateWorkspace)
			r.Delete("/{workspaceId}", handleDeleteWorkspace)

			// State registrations
			r.Route("/{workspaceId}/registrations", func(r chi.Router) {
				r.Get("/", handleListRegistrations)
				r.Post("/", handleCreateRegistration)
				r.Put("/{regId}", handleUpdateRegistration)
				r.Delete("/{regId}", handleDeleteRegistration)
			})

			// Regulatory filings
			r.Route("/{workspaceId}/filings", func(r chi.Router) {
				r.Get("/", handleListFilings)
				r.Post("/", handleCreateFiling)
				r.Put("/{filingId}", handleUpdateFiling)
				r.Delete("/{filingId}", handleDeleteFiling)
			})
		})

		// Entity relationships
		r.Route("/{portfolioId}/relationships", func(r chi.Router) {
			r.Get("/", handleListRelationships)
			r.Post("/", handleCreateRelationship)
			r.Put("/{relId}", handleUpdateRelationship)
			r.Delete("/{relId}", handleDeleteRelationship)
		})
	})

	// Static file serving with SPA fallback
	distDir := "../../dist"
	if _, err := os.Stat(distDir); err == nil {
		fs := http.FileServer(http.Dir(distDir))
		r.Get("/*", func(w http.ResponseWriter, r *http.Request) {
			// Try the file; if not found serve index.html
			path := distDir + r.URL.Path
			if _, err := os.Stat(path); os.IsNotExist(err) {
				http.ServeFile(w, r, distDir+"/index.html")
				return
			}
			fs.ServeHTTP(w, r)
		})
	}

	addr := fmt.Sprintf(":%s", port)
	log.Printf("portfolio-api listening on %s", addr)
	if err := http.ListenAndServe(addr, r); err != nil {
		log.Fatalf("server: %v", err)
	}
}
