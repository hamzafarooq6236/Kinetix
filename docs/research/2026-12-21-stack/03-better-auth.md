# 03 — Better Auth 1.7.31 with Prisma 7

Sources: `better-auth@1.7.31` + `@better-auth/core@1.7.31` dist source/types (read directly), docs from github.com/better-auth/better-auth `docs/content/docs/**` (main = 1.7.31 at time of reading).

## Wiring
```ts
// src/server/auth/better-auth.ts  (internal — callers use Kinetix identity commands, never this)
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { nextCookies } from 'better-auth/next-js';
import { createAuthMiddleware, APIError } from 'better-auth/api';
import { prisma } from '@/server/db';

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,          // https://kinetix.localhost behind Caddy
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: 'postgresql', transaction: true }), // PrismaConfig: provider, usePlural?, transaction?, debugLogs?
  user:         { modelName: 'account',    fields: { /* name: 'displayName', image: 'avatarUrl', ... */ } },
  account:      { modelName: 'credential', fields: { /* userId: 'accountId' ... */ } },
  session:      { modelName: 'session', /* fields */ expiresIn: 60 * 30, updateAge: 60, freshAge: 60 * 60 * 24,
                  cookieCache: { enabled: false } },
  verification: { modelName: 'authToken', storeIdentifier: 'hashed' },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 15,
    maxPasswordLength: 128,
    requireEmailVerification: false,      // R: unconfirmed users may sign in (soft gate) — Kinetix enforces gating
    autoSignIn: false,                    // also gives enumeration-safe sign-up response
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 30, // only matters if BA's reset flow is used (spec: Kinetix PurposeToken)
  },
  hooks: { before: createAuthMiddleware(async ctx => {/* lockout */}), after: createAuthMiddleware(async ctx => {/* record attempt */}) },
  databaseHooks: { session: { update: { before: async (data, ctx) => {/* 24h cap */} } } },
  rateLimit: { enabled: false },          // BA built-in: on in production, '/sign-in/email' = 3 req/10s — would interfere with our R02 lockout semantics/tests; we own limits
  plugins: [ /* breach-check wrapper (custom), */ nextCookies() ], // nextCookies MUST be last
});
```
- `modelName` = Prisma model **delegate name as BA sees it**; `fields` maps BA field → your Prisma field name. Type inference keeps BA names (`user.name`). The CLI `npx auth@latest generate` prints the expected Prisma models (pkg `auth`, v1.7.31; `@better-auth/cli` is stale).
- Required BA columns: user{id,name,email,emailVerified,image?,createdAt,updatedAt}; session{id,userId,token(unique),expiresAt,ipAddress?,userAgent?,createdAt,updatedAt}; account{id,userId,accountId,providerId,accessToken?,refreshToken?,accessTokenExpiresAt?,refreshTokenExpiresAt?,scope?,idToken?,password?,createdAt,updatedAt}; verification{id,identifier(indexed),value,expiresAt,createdAt,updatedAt}. Extra Kinetix columns: `user.additionalFields` (with `input: false` for server-only).
- Email/password credential row: `providerId: 'credential'`, `password` = scrypt hash.
- ID generation: `advanced: { database: { generateId: () => crypto.randomUUID() | false | 'uuid' | 'serial' } }`.

## Next.js integration
```ts
// app/api/auth/[...all]/route.ts
import { toNextJsHandler } from 'better-auth/next-js';
export const { GET, POST } = toNextJsHandler(auth);
// RSC / server action / route handler:
import { headers } from 'next/headers';
const s = await auth.api.getSession({ headers: await headers() }); // { session, user } | null
```
- RSCs cannot set cookies → session refresh cookie only re-set via actions/route handlers. With cookieCache disabled the DB is checked every call (good for immediate revocation).
- `proxy.ts` (Node runtime in Next 16) may call `auth.api.getSession`, but docs recommend cookie-only `getSessionCookie(request)` for redirects + real checks per page/action.
- Server calls: `auth.api.signInEmail({ body: { email, password }, headers, asResponse? })`, `auth.api.signUpEmail({ body: { email, password, name } })`, `auth.api.signOut({ headers })`. Hooks run for `auth.api.*` calls too.

## Sessions (source: dist/api/routes/session.mjs)
- `expiresIn` (s, default 7d), `updateAge` (s, default 1d): refresh when `expiresAt - expiresIn + updateAge <= now`, i.e. ≥ updateAge since last refresh → `expiresAt = now + expiresIn`. With 1800/60 → 30-min idle, slides at most once/minute. ✔ spec.
- `freshAge` (default 1d): `/list-sessions` uses `freshSessionMiddleware` (session.createdAt within freshAge). With a 24h absolute cap, default 1d never blocks; set explicitly.
- Expired session found in `getSession` → cookie deleted, row deleted, returns `null`.
- `cookieCache: { enabled, maxAge, strategy: 'compact'|'jwt'|'jwe', refreshCache, version }` — keep **disabled** (revocation must be immediate).
- Other opts: `disableSessionRefresh`, `deferSessionRefresh`, `storeSessionInDatabase`, `preserveSessionInDatabase`.

### 24h absolute cap
`getSession` sets `ctx.context.session` BEFORE calling `internalAdapter.updateSession(token, { expiresAt, updatedAt })`, which runs `databaseHooks.session.update.before(data, ctx)`. Clamp there (data uses BA field names):
```ts
databaseHooks: { session: { update: { before: async (data, ctx) => {
  const created = ctx?.context.session?.session.createdAt;
  if (created && data.expiresAt) {
    const cap = new Date(new Date(created).getTime() + 24 * 3600_000);
    if (new Date(data.expiresAt) > cap) return { data: { ...data, expiresAt: cap } };
  }
  return { data };
} } } }
```
Belt-and-braces: Kinetix `requireSession()` wrapper also rejects (and revokes) when `now - session.createdAt >= 24h`, since a hook only fires on refresh. (The clamp path is read from source; behaviour UNVERIFIED by test — cover with an integration test using fake timers/DB timestamps.)

## Lockout (R02: 5 failures / rolling 15 min → 15-min block)
- `hooks.before` / `hooks.after` each take ONE `createAuthMiddleware`; branch on `ctx.path`.
```ts
before: createAuthMiddleware(async ctx => {
  if (ctx.path !== '/sign-in/email') return;
  const email = String(ctx.body?.email ?? '').toLowerCase();
  if (await isLockedOut(email)) throw new APIError('TOO_MANY_REQUESTS', { message: 'Account temporarily locked', code: 'ACCOUNT_LOCKED' });
}),
after: createAuthMiddleware(async ctx => {
  if (ctx.path !== '/sign-in/email') return;
  const failed = ctx.context.returned instanceof APIError;   // 'returned' = response or APIError
  await recordLoginAttempt(String(ctx.body?.email ?? '').toLowerCase(), !failed, ctx.headers);
}),
```
- Wrong password / unknown email both throw `UNAUTHORIZED` `INVALID_EMAIL_OR_PASSWORD` (sign-in.mjs).
- `ctx.context.newSession` (after hooks) holds a freshly created session.
- `databaseHooks.session.create.before` can also veto sign-in (return `false` / throw APIError) — docs suggest it for non-provider returning sign-ins (e.g. Admin-enforced account suspension).

## Breach check (haveIBeenPwned plugin) — source read
- `haveIBeenPwned({ enabled?, customPasswordCompromisedMessage?, paths? })`. **No timeout option.** Default paths: `/sign-up/email`, `/change-password`, `/reset-password`, `/email-otp/reset-password`, `/phone-number/reset-password`, `/admin/create-user`, `/admin/set-user-password`.
- Mechanism: plugin `init` wraps `ctx.password.hash`; when the current endpoint path is in `paths`, it calls `isPasswordCompromised(pw)` (k-anonymity GET `https://api.pwnedpasswords.com/range/<sha1[0..5]>`, `Add-Padding: true`) then hashes. Compromised → `APIError BAD_REQUEST` code `PASSWORD_COMPROMISED`. **Any network/HTTP failure → `APIError INTERNAL_SERVER_ERROR` (fails closed, no fallback).**
- Exported helper: `import { isPasswordCompromised } from 'better-auth/plugins/haveibeenpwned'` (throws APIError if check impossible).
- Wrapper for spec (2 s timeout → bundled top-100k list): write a tiny custom plugin copying the same pattern instead of using `haveIBeenPwned()`:
```ts
const breachCheck = () => ({
  id: 'kinetix-breach-check',
  init(ctx) {
    const orig = ctx.password.hash;
    return { context: { password: { ...ctx.password, async hash(pw: string) {
      const path = tryGetCurrentAuthEndpointContext()?.path;          // from '@better-auth/core/context'
      if (path && BREACH_PATHS.has(path)) {
        const res = await Promise.race([
          isPasswordCompromised(pw).then(c => ({ c, via: 'hibp' as const })),
          new Promise<null>(r => setTimeout(() => r(null), 2000)),
        ]).catch(() => null);
        const out = res ?? { c: LOCAL_TOP_100K.has(pw), via: 'local' as const };
        log.info({ breachCheckPath: out.via });                      // never log pw
        if (out.c) throw APIError.from('BAD_REQUEST', { code: 'PASSWORD_COMPROMISED', message: '...' });
      }
      return orig(pw);
    } } } };
  },
}) satisfies BetterAuthPlugin;
```
(`isPasswordCompromised` uses betterFetch with no AbortSignal → the losing request keeps running in background; harmless. Better: call the k-anon endpoint yourself with `fetch(url, { signal: AbortSignal.timeout(2000) })`.) Since Kinetix resets passwords through its own PurposeToken flow, call the same check from that command too.

## Email verification / reset tokens (confirmed from source)
- **Email verification = stateless HS256 JWT** (`createEmailVerificationToken` → `signJWT({email, updateTo?, ...}, secret, expiresIn=3600)`; verified with `jose.jwtVerify`). Not stored → not single-use, resend does NOT invalidate old links. ⇒ Spec decision (Kinetix-owned hashed PurposeToken) is required; do NOT configure `emailVerification.sendVerificationEmail`; mark `emailVerified=true` yourself after consuming a PurposeToken.
- Password reset (BA built-in) = stored row in verification table, `identifier = "reset-password:<24-char id>"`, `value = userId`, expiry `resetPasswordTokenExpiresIn` (default 3600 s). `verification.storeIdentifier: 'hashed'` hashes identifiers at rest.
- Spec uses own PurposeToken for reset too → reset password server-side via `ctx.password.hash` equivalent: `const hash = await (await auth.$context).password.hash(newPw)` then `c.internalAdapter.updatePassword(userId, hash)` (updates credential rows by userId), then revoke sessions (below). `auth.$context: Promise<AuthContext>` (confirmed in types/auth.d.mts) exposes `internalAdapter`, `password.{hash,verify}`, `secret`, etc.

## Session listing / revocation
- Endpoints (session required, `sensitiveSessionMiddleware`): `auth.api.listSessions({ headers })` (only active; fresh-session required), `auth.api.revokeSession({ body: { token }, headers })`, `auth.api.revokeSessions({ headers })` (all incl. current), `auth.api.revokeOtherSessions({ headers })`.
- Server-side without a request (admin enforcement, after Kinetix reset): `const c = await auth.$context; await c.internalAdapter.deleteUserSessions(userId)` (confirmed; `deleteSessions(tokens[])` takes tokens, `deleteSession(token)` one) or delete Session rows via Prisma directly (DB sessions + no cookie cache ⇒ immediately effective).
- `changePassword({ newPassword, currentPassword, revokeOtherSessions: true })`.

## changeEmail flow (source: update-user.mjs)
- Config lives under **`user.changeEmail`**: `{ enabled: true, sendChangeEmailConfirmation?({ user, newEmail, url, token }), updateEmailWithoutVerification? }`.
- If current email verified + `sendChangeEmailConfirmation` set: BA sends a JWT link to the **current** address; on confirm it sends verification to the new one. Requires `emailVerification.sendVerificationEmail`. If new email already exists → silently returns `{status:true}` (anti-enumeration).
- Spec flow (confirmation to new address + alert to old) differs and relies on single-use tokens → implement as a Kinetix command with PurposeToken(purpose=EMAIL_CHANGE), then update `Account.email` + `emailVerified` directly; leave BA `changeEmail.enabled` false.

## Error shape
- `APIError` (`better-auth/api`): `new APIError('BAD_REQUEST', { message, code })`, `APIError.from(status, { code, message })`; `.status`, `.body.code`. Over HTTP: `{ code, message }` JSON.
