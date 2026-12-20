# 00 — Pinned versions (checked 2026-12-21 via `npm view`, Docker Hub API, nodejs.org)

## npm packages (latest stable `latest` dist-tag unless noted)

| Package | Version | Notes |
|---|---|---|
| next | 16.5.3 | engines node >=20.9.0; peer react ^18.2 \|\| ^19 |
| react / react-dom | 19.3.1 | |
| eslint-config-next | 16.5.3 | needs ESLint >=9; ESLint 10 OK from 16.4.0 |
| eslint | 10.17.0 | flat config only |
| **prisma (CLI)** | **7.10.1** | **WARNING: `prisma@latest` = 8.0.0-rc.45 (RC tagged latest!). Pin `prisma@7.10.1` exactly.** Spec says Prisma 7, not 8 RC. |
| @prisma/client | 7.10.1 | latest tag is still 7.x; peer `typescript >=5.4` |
| @prisma/adapter-pg | 7.10.1 | deps pg ^8.16.3 |
| better-auth | 1.7.31 | peer `prisma`/`@prisma/client` ^5\|\|^6\|\|^7 (NOT 8), `next` ^14\|\|^15\|\|^16, `vitest` up to ^5 |
| @better-auth/prisma-adapter | 1.7.31 | already a dependency of better-auth; import `better-auth/adapters/prisma` |
| Better Auth CLI | `npx auth@latest` (pkg `auth` 1.7.31) | `@better-auth/cli` is stale (1.4.21) — don't use |
| ai | 7.1.15 | peer zod ^3.25.76 \|\| ^4.1.8 |
| @ai-sdk/google | 4.0.146 | |
| bullmq | 6.9.0 | ioredis is now an OPTIONAL PEER (>=5) — install it explicitly |
| ioredis | 6.2.0 | engines node >=20 (v6 major; BullMQ peer range `>=5.0.0` accepts it — UNVERIFIED in practice, smoke-test in Phase B) |
| zod | 4.6.7 | |
| vitest | 5.1.2 | engines node ^22.12 \|\| ^24 \|\| >=26; peer vite ^6.4\|\|^7\|\|^8 |
| @playwright/test | 1.66.1 | |
| tailwindcss / @tailwindcss/postcss | 4.3.5 / 4.3.5 | |
| typescript | 7.1.2 | native (Go) compiler; **no JS compiler API** — see conflicts |
| resend | 6.50.0 | optional peer @react-email/render |
| @react-email/components | 1.0.12 | bundles @react-email/render 2.0.6; standalone render latest 2.3.2 |
| @react-email/render | 2.3.2 | |
| @aws-sdk/client-s3 | 3.1194.0 | |
| concurrently | 10.1.0 | |
| file-type | 22.4.0 | ESM-only, engines node >=22 |
| nodemailer | 10.6.8 | ships its own TS types now (v10 migrated to TS); node >=20 |
| typescript-eslint | 8.76.0 | peer `typescript >=4.8.4 <6.1.0` |

## Node
- Node 24 "Krypton": LTS since 2025-10-28, **Maintenance LTS since 2026-10-20**, EOL 2028-04-30. Latest 24.24.0.
- Node 26 "Lithium" is now **Active LTS** (since 2026-10-28; latest 26.15.1). Spec says Node 24 → fine (supported to 2028) but note it is maintenance-only. All packages above accept 24.

## Docker images
| Service | Image | Notes |
|---|---|---|
| Postgres 18 + pgvector | `pgvector/pgvector:0.8.7-pg18` (or `pg18-trixie`) | `pg18` / `pg18` floating tag is now **pgvector 1.0.0** (released 2026-12-08). Spec says pgvector 0.8 → pin `0.8.7-pg18`. Postgres 18.7 is current minor. Postgres 19 also exists. |
| Redis 7 | `redis:7.4` (7.4.12) | Redis 8.x is latest (8.12). Spec says Redis 7 → `redis:7.4-bookworm`. Set `maxmemory-policy noeviction` + AOF per BullMQ prod guide. |
| MinIO | **`minio/minio` NO LONGER ON DOCKER HUB** (Hub API returns "object not found"; quay.io also reported removed; upstream archived 2026). Options: `cgr.dev/chainguard/minio:latest` (free, tag list verified), `pgsty/minio:RELEASE.2026-08-04T00-00-00Z` (community fork), or a different S3 server (SeaweedFS `chrislusf/seaweedfs`, Garage, RustFS). `minio/mc` also gone — bucket init needs an alternative (chainguard `minio-client`, or `aws s3api create-bucket` via `amazon/aws-cli`, or create bucket from Node at startup). **Decision needed.** |
| Mailpit | `axllent/mailpit:v1.35.1` | SMTP 1025, UI/API 8025 |
| Caddy | `caddy:2.11.9` (alpine variants exist) | |

## Peer-dependency conflicts / risks
1. **TypeScript 7 vs typescript-eslint**: ts-eslint 8.76 peer `<6.1.0`; TS7 exports no compiler API (`main` → `lib/version.cjs`). Next 16 docs (bundled `node_modules/next/dist/docs/app/api-reference/config/eslint.md`) prescribe npm aliases:
   ```json
   "devDependencies": {
     "@typescript/native": "npm:typescript@7.0.2",
     "typescript": "npm:@typescript/typescript6@6.0.2"
   }
   ```
   (`tsc` runs TS7 from `@typescript/native`; `tsc6` runs TS6; lint tools get TS6 API.) `@typescript/typescript6` latest = 6.0.2. The `ai` package itself builds this way.
2. **Next 16 + TS7**: `next build` uses the project-local `tsc` CLI by default (`experimental.useTypeScriptCli`, default true) → TS7 works for type-checking. Do not set it false with TS7.
3. **Prisma 8 RC tagged `latest`**: `npm i prisma` installs 8.0.0-rc.45. Better Auth's Prisma adapter does NOT support Prisma 8 (issue better-auth#9636). Pin `prisma@7.10.1 @prisma/client@7.10.1 @prisma/adapter-pg@7.10.1`.
4. **Vitest 5 requires Node ^22.12/^24/>=26** — OK on Node 24.
5. **file-type 22 is ESM-only / Node >=22** — fine on Node 24; import only from server code.
6. **Gemini default models**: `gemini-2.5-flash` hit shutdown date 2026-12-01 (auto-routes to `gemini-3.5-flash-lite`). See 04-ai-sdk.md.
