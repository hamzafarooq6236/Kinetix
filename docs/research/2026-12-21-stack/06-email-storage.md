# 06 — Email (Resend / React Email / Mailpit / nodemailer) + Storage (S3 client / MinIO) + magic bytes

Sources: `resend@6.50.0` d.ts + README; `@react-email/render@2.3.2` d.ts; Mailpit OpenAPI spec (github axllent/mailpit `server/ui/api/v1/openapi.json`); nodemailer CHANGELOG (GitHub); `file-type@22.4.0` d.ts; Docker Hub API.

## Resend (6.50.0)
```ts
import { Resend } from 'resend';
const resend = new Resend(process.env.RESEND_API_KEY);
const { data, error } = await resend.emails.send(
  { from: 'Kinetix <no-reply@mail.example.com>', to: 'user@x.com', subject: 'Confirm your email',
    react: <ConfirmEmail url={url} />,     // or html + text; `react` needs @react-email/render installed
    text: plain,                           // optional; recommended
    replyTo?, cc?, bcc?, headers?, tags?: [{ name, value }], attachments?, scheduledAt? },
  { idempotencyKey: `confirm-${tokenId}` } // 2nd arg CreateEmailRequestOptions
);
if (error) throw new Error(`${error.name}: ${error.message}`); // SDK does NOT throw on API errors — returns {data:null,error}
data.id;
```
- Response type: `{ data, error: null } | { data: null, error: ErrorResponse }` plus `headers`.
- Prefer rendering yourself (`html` + `text`) so the same HTML goes through both transports (Resend and SMTP→Mailpit).

## React Email render (2.3.2)
```ts
import { render, toPlainText, pretty } from '@react-email/render';
const html = await render(<ConfirmEmail url={url} />);             // async in v2
const text = await render(<ConfirmEmail url={url} />, { plainText: true }); // or toPlainText(html)
```
- Signature: `render(node: React.ReactNode, options?: { pretty?: boolean; plainText?: boolean; htmlToTextOptions? }) => Promise<string>`.
- Components: `@react-email/components@1.0.12` (Html, Head, Body, Container, Section, Text, Button, Link, Img, Preview, Heading, Hr, Tailwind…). It bundles render 2.0.6; installing `@react-email/render@2.3.2` separately is fine. Peer react ^18 || ^19. Dev preview CLI: `react-email` 6.11.21 (optional).

## nodemailer (10.6.8) — SMTP transport for Mailpit in E2E
- v10: TypeScript rewrite, ESM+CJS, ships own types (`types: dist/cjs/nodemailer.d.ts`) — `@types/nodemailer` not needed. Node >=20. v9: TLS certs validated by default for remote fetches.
```ts
import nodemailer from 'nodemailer';
const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST ?? 'localhost', port: Number(process.env.SMTP_PORT ?? 1025), secure: false });
await transport.sendMail({ from, to, subject, html, text, headers: { 'X-Kinetix-Purpose': 'confirm' } });
```

## Mailpit (axllent/mailpit:v1.35.1) — SMTP :1025, UI/API :8025
Endpoints (OpenAPI v1):
| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/messages?start=0&limit=50` | `MessagesSummary { total, unread, messages_count, messages_unread, start, tags, messages: MessageSummary[] }` |
| GET | `/api/v1/message/{id}` | `{id}` may be **`latest`**; returns `Message { ID, MessageID, From{Name,Address}, To[], Cc[], Subject, Date, Text, HTML, Attachments[], Tags[] ... }` |
| GET | `/api/v1/search?query=...&start&limit&tz` | same shape as list; query syntax e.g. `to:alice@example.com subject:"Confirm"` (also `from:`, `is:unread`, `before:`/`after:` with `tz`) |
| DELETE | `/api/v1/messages` | body `{ "IDs": [...] }`; empty/no body deletes ALL |
| DELETE | `/api/v1/search?query=...` | delete matching |
| GET | `/view/{id}.html`, `/view/{id}.txt` | rendered parts |
| GET | `/api/v1/message/{id}/raw`, `/headers`, `/link-check` | |
`MessageSummary` fields: `ID, MessageID, From, To, Cc, Bcc, ReplyTo, Subject, Snippet, Created, Size, Read, Tags, Attachments, Username`.
```ts
// Playwright helper: poll for newest mail to a recipient, extract link
async function waitForLink(request: APIRequestContext, to: string, re = /https:\/\/[^\s"]+\/confirm\?token=[^\s"<]+/) {
  for (let i = 0; i < 40; i++) {
    const r = await request.get(`${MAILPIT}/api/v1/search`, { params: { query: `to:${to}`, limit: '1' } });
    const { messages } = await r.json();
    if (messages?.length) {
      const msg = await (await request.get(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
      const m = (msg.Text as string).match(re) ?? (msg.HTML as string).match(re);
      if (m) return m[0].replaceAll('&amp;', '&');
    }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error(`no mail for ${to}`);
}
```
- Search results are newest-first (UNVERIFIED ordering guarantee — confirm in spike, or sort by `Created`). Basic auth applies to API if enabled. Mailpit also has `POST /api/v1/send` (HTTP send) — not needed.

## S3 client (@aws-sdk/client-s3 3.1194.0)
```ts
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
export const s3 = new S3Client({
  region: process.env.S3_REGION ?? 'us-east-1',
  endpoint: process.env.S3_ENDPOINT,               // e.g. http://localhost:9000 (unset for AWS)
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true', // true for MinIO/SeaweedFS/Garage; false for AWS/R2 vhost
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
  // Since ~3.729 the SDK sends CRC32 checksums by default; some non-AWS S3 servers reject them:
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});
await s3.send(new PutObjectCommand({ Bucket, Key, Body: buffer, ContentType: detected.mime, ContentLength: buffer.length }));
```
- (Checksum defaults behaviour is from AWS SDK announcements, not re-read for this exact version — widely needed for MinIO-compatible servers; harmless with AWS.)

### Streaming GetObject through a Next route (Node runtime)
```ts
// app/api/files/[id]/route.ts
export const runtime = 'nodejs';
export async function GET(req: Request, ctx: RouteContext<'/api/files/[id]'>) {
  const { id } = await ctx.params;
  const file = await authorizeAndAuditFileView(id);              // session + ownership/admin check + audit event
  const obj = await s3.send(new GetObjectCommand({ Bucket: file.bucket, Key: file.key }), { abortSignal: req.signal });
  return new Response(obj.Body!.transformToWebStream(), {       // SdkStreamMixin → web ReadableStream
    headers: {
      'Content-Type': file.mime,                                 // use stored, sniffed mime — never client-supplied
      'Content-Length': String(obj.ContentLength ?? ''),
      'Content-Disposition': `inline; filename="${file.safeName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox", // for inline PDF viewing adjust
    },
  });
}
```

### MinIO image availability — RISK
- `minio/minio` and `minio/mc` are **gone from Docker Hub** (API: "object not found"; reports say quay.io pulls also removed; upstream archived 2026). Choices:
  - `cgr.dev/chainguard/minio:latest` (free tag verified via registry API; only `latest`/`latest-dev` free) + `cgr.dev/chainguard/minio-client:latest` for bucket init (tag verified; entrypoint is `mc`).
  - `pgsty/minio:RELEASE.2026-08-04T00-00-00Z` (community fork, Docker Hub).
  - Or another S3-compatible server (SeaweedFS `chrislusf/seaweedfs` actively published; Garage; RustFS).
- Simplest bucket init independent of image: create the bucket from Node at app/worker startup (`CreateBucketCommand`, ignore `BucketAlreadyOwnedByYou`), or `amazon/aws-cli s3api create-bucket --endpoint-url ...` one-shot service.

## Magic-byte detection: file-type 22.4.0 (ESM-only, Node >=22)
```ts
import { fileTypeFromBuffer, fileTypeFromStream } from 'file-type';
const ft = await fileTypeFromBuffer(buf);           // Promise<{ ext, mime } | undefined>
const ALLOWED = new Map([['application/pdf','pdf'], ['image/png','png'], ['image/jpeg','jpg']]);
if (!ft || !ALLOWED.has(ft.mime) || ft.mime !== declaredMime) reject('content does not match stated type');
```
- Also: `fileTypeFromBlob(blob)`, `fileTypeFromFile(path)`, `fileTypeStream(webStream)` (peek + passthrough), `FileTypeParser` class, `supportedMimeTypes`.
- Enforce 10 MB before reading the whole body (check `Content-Length` and count bytes while buffering). For `request.formData()` in a route handler the file arrives as a `File` (Blob) → `fileTypeFromBlob(file)` or `Buffer.from(await file.arrayBuffer())`.
- Server-only import (ESM) — fine in route handlers/server actions/worker under Next 16 Turbopack.
