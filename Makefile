FRONTEND := frontend
PORT ?= 5173

.DEFAULT_GOAL := help

.PHONY: help install dev build preview lint typecheck check-content check geo docker-build docker-up

help: ## List available targets
	@echo "Usage: make <target>   (PORT=$(PORT) for dev)"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  %-14s %s\n", $$1, $$2}'

install: ## Install frontend dependencies (npm install)
	cd $(FRONTEND) && npm install

dev: ## Start the Vite dev server (installs deps if missing)
	@test -d $(FRONTEND)/node_modules || $(MAKE) install
	cd $(FRONTEND) && PORT=$(PORT) npm run dev

build: ## Production build (tsc -b && vite build)
	cd $(FRONTEND) && npm run build

preview: ## Preview the production build
	cd $(FRONTEND) && npm run preview

lint: ## Lint with oxlint
	cd $(FRONTEND) && npm run lint

typecheck: ## Type-check without emitting
	cd $(FRONTEND) && npm run typecheck

check-content: ## Validate content data
	cd $(FRONTEND) && npm run check:content

check: ## Full gate: lint + typecheck + check:content + build
	cd $(FRONTEND) && npm run check

geo: ## Rebuild processed geo data from frontend/data/geo/raw
	cd $(FRONTEND) && npm run geo

docker-build: ## Build the production image (pho-thai-frontend)
	docker build -f infra/Dockerfile -t pho-thai-frontend .

docker-up: ## Build and run via docker compose on http://localhost:8080
	docker compose -f infra/docker-compose.yml up --build
