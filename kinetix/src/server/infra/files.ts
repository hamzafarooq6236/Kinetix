import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(process.env.STORAGE_DIR ?? "storage");
const SIGNATURES: [string, number[]][] = [["application/pdf", [0x25, 0x50, 0x44, 0x46, 0x2d]], ["image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]], ["image/jpeg", [0xff, 0xd8, 0xff]]];

/** Identifies a file by its content. The name and browser-supplied type are not trusted. */
export const sniff = (bytes: Uint8Array) => SIGNATURES.find(([, sig]) => sig.every((b, i) => bytes[i] === b))?.[0] ?? null;

export async function store(bytes: Uint8Array) {
  const key = randomUUID();
  await mkdir(ROOT, { recursive: true });
  await writeFile(path.join(ROOT, key), bytes, { flag: "wx" });
  return key;
}
export const load = (key: string) => readFile(path.join(ROOT, path.basename(key)));
export const discard = (key: string) => rm(path.join(ROOT, path.basename(key)), { force: true });
