.PHONY: help check typecheck lint test-unit test-integration test test-e2e mutation build dev worker start \
        db-up db-stop db-init db-test-init doc-check doc-verify

help:
	@echo "Kinetix golden commands:"
	@echo "  make check             Fast gate: typecheck + lint + zero-DB unit tests"
	@echo "  make test-unit         Run pure domain-rule unit tests (no DB required)"
	@echo "  make test-integration  Run integration tests (needs Compose stack + kinetix_test DB)"
	@echo "  make test              Run full unit + integration suite"
	@echo "  make test-e2e          Run Playwright browser journey (needs build + test profile)"
	@echo "  make mutation          Run 17 deliberate fault injections"
	@echo "  make db-up             Start PostgreSQL 18 + pgvector, Redis, SeaweedFS & Caddy containers"
	@echo "  make db-stop           Stop infrastructure containers (keeps data volumes)"
	@echo "  make db-init           Apply Prisma migrations and seed demo data"
	@echo "  make db-test-init      Create kinetix_test database idempotently"
	@echo "  make dev               Start Next.js dev server + BullMQ worker together"
	@echo "  make worker            Start standalone BullMQ worker"
	@echo "  make build             Generate Prisma client and build Next.js production bundle"
	@echo "  make start             Start Next.js production server on http://localhost:3000"
	@echo "  make doc-check         Fast zero-dependency doc & UML sequence/class check"
	@echo "  make doc-verify        Full FYP artifact audit (requires pip install -r fyp/requirements.txt)"

check:
	npm --prefix kinetix run check

typecheck:
	npm --prefix kinetix run typecheck

lint:
	npm --prefix kinetix run lint

test-unit:
	npm --prefix kinetix run test:unit

test-integration:
	npm --prefix kinetix run test:integration

test:
	npm --prefix kinetix test

test-e2e:
	npm --prefix kinetix run test:e2e

mutation:
	npm --prefix kinetix run test:mutation

build:
	npm --prefix kinetix run build

dev:
	npm --prefix kinetix run dev

worker:
	npm --prefix kinetix run worker

start:
	npm --prefix kinetix start

db-up:
	docker compose -f kinetix/docker-compose.yml up -d --wait

db-stop:
	docker compose -f kinetix/docker-compose.yml stop

db-init:
	npm --prefix kinetix run db:migrate
	npm --prefix kinetix run db:seed

db-test-init:
	npm --prefix kinetix run db:test-init

doc-check:
	PYTHONDONTWRITEBYTECODE=1 python3 fyp/check_links.py
	PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase6/sequence_check.py

doc-verify: doc-check
	PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase2/verify_artifacts.py
	PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase3/verify_artifacts.py
	PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase4/verify_artifacts.py
