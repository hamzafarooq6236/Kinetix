// Breaks one rule at a time and confirms that the named automated test fails. Run: node scripts/mutation-check.mjs
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const S = "src/server/";
const MUTANTS = [
  ["ATC-01", `${S}rules/account.ts`, "password.length < 15", "password.length < 14"],
  ["ATC-06", `${S}rules/reputation.ts`, "completed >= n && points >= p", "completed >= n || points >= p"],
  ["ATC-10", `${S}rules/scoping.ts`, "completed >= 16", "completed >= 15"],
  ["ATC-13", `${S}rules/scoping.ts`, "m.date > b.deadline", "false"],
  ["ATC-19", `${S}rules/matching.ts`, ">= MIN_SIMILARITY", "> MIN_SIMILARITY"],
  ["ATC-23", `${S}rules/screening.ts`, "r.risk >= HOLD_RISK", "r.risk > HOLD_RISK"],
  ["ATC-30", `${S}account-service.ts`, "failures >= FAILURES", "failures > FAILURES"],
  ["ATC-32", `${S}account-service.ts`, "await tx.session.updateMany({ where: { accountId, revokedAt: null }, data: { revokedAt: new Date() } });", ""],
  ["ATC-36", `${S}credit-service.ts`, "if (await tx.creditEvent.findUnique({ where: { eventKey } })) return;", ""],
  ["ATC-40", `${S}infra/files.ts`, "?? null", '?? "application/pdf"'],
  ["ATC-49", `${S}ai-service.ts`, "confidence < config.threshold", "confidence <= config.threshold"],
  ["ATC-50", `${S}ai-service.ts`, "JSON.stringify([accountId, functionId", "JSON.stringify([functionId"],
  ["ATC-92", `${S}ai-functions.ts`, `COALESCE(NULLIF(a."embedding" <=> b."embedding", 'NaN'::float8), 1)`, `(a."embedding" <=> b."embedding")`],
  ["ATC-60", `${S}scoping-service.ts`, "where: { id: projectId, ownerId: accountId }", "where: { id: projectId }"],
  ["ATC-62", `${S}scoping-service.ts`, 'if (risk.status === "Failed") {', 'if (risk.status === "Failed") { await db.$transaction((tx) => publish(tx, v.id));'],
  ["ATC-66", `${S}scoping-service.ts`, 'if (!["Draft", "PendingRetry"].includes(latest.status) && !abandoned)', "if (false && abandoned)"],
  ["ATC-18", `${S}rules/matching.ts`, "!p.open || c.accountId === p.ownerId", "!p.open"],
];
let survived = 0;
for (const [id, file, from, to] of MUTANTS) {
  const original = readFileSync(file, "utf8");
  if (original.split(from).length !== 2) throw new Error(`${id}: pattern must occur once in ${file}`);
  writeFileSync(file, original.replace(from, () => to));
  let failed;
  try { failed = spawnSync("npx", ["vitest", "run", "-t", id], { shell: true, encoding: "utf8" }); } finally { writeFileSync(file, original); }
  const caught = failed.status !== 0 && failed.stdout.includes(`${id} `) && /Tests .*failed/.test(failed.stdout);
  if (!caught) survived++;
  console.log(`${caught ? "caught  " : "SURVIVED"} ${id} ${file.replace(S, "")}: ${from.slice(0, 60)}`);
}
console.log(`${MUTANTS.length - survived} of ${MUTANTS.length} deliberate faults were caught.`);
process.exitCode = survived ? 1 : 0;
