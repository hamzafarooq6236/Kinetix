.PHONY: help check typecheck lint test-unit test test-e2e mutation build dev start \
        db-up db-stop db-init db-test-init doc-check doc-verify

help:
	@echo "Kinetix golden commands:"
	@echo "  make check         Fast gate: typecheck + lint + zero-DB unit tests"
	@echo "  make test-unit     Run pure domain-rule unit tests (no DB required)"
	@echo "  make test          Run full unit + PostgreSQL integration suite"
	@echo "  make test-e2e      Run Playwright browser journey (needs build + kinetix_test DB)"
	@echo "  make mutation      Run 17 deliberate fault injections"
	@echo "  make db-up         Start PostgreSQL 17 + pgvector container"
	@echo "  make db-stop       Stop PostgreSQL container (keeps data volume)"
	@echo "  make db-init       Apply Prisma migrations and seed demo data"
	@echo "  make db-test-init  Create kinetix_test database (one-time)"
	@echo "  make dev           Start Next.js dev server"
	@echo "  make build         Generate Prisma client and build Next.js production bundle"
	@echo "  make start         Start Next.js production server on http://localhost:3000"
	@echo "  make doc-check     Fast zero-dependency doc & UML sequence/class check"
	@echo "  make doc-verify    Full FYP artifact audit (requires pip install -r fyp/requirements.txt)"

check:
	npm --prefix kinetix run check

typecheck:
	npm --prefix kinetix run typecheck

lint:
	npm --prefix kinetix run lint

test-unit:
	npm --prefix kinetix run test:unit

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
	docker exec kinetix-db createdb -U kinetix kinetix_test

doc-check:
	PYTHONDONTWRITEBYTECODE=1 python3 fyp/check_links.py
	PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase6/sequence_check.py

doc-verify: doc-check
	PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase2/verify_artifacts.py
	PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase3/verify_artifacts.py
	PYTHONDONTWRITEBYTECODE=1 python3 fyp/phase4/verify_artifacts.py
