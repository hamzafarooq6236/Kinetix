// No `server-only`: imported by the BullMQ worker.

export type LogLevel = "info" | "warn" | "error";

export interface StructuredLogEntry {
  level: LogLevel;
  timestamp: string;
  event: string;
  [key: string]: unknown;
}

const REDACTED_KEY_PATTERN = /(password|passphrase|secret|token|authorization|cookie)/i;

function sanitizeFields(
  fields: Record<string, unknown>,
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (REDACTED_KEY_PATTERN.test(key)) {
      clean[key] = "[REDACTED]";
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

function emit(
  level: LogLevel,
  event: string,
  fields: Record<string, unknown> = {},
): StructuredLogEntry {
  const entry: StructuredLogEntry = {
    level,
    timestamp: new Date().toISOString(),
    event,
    ...sanitizeFields(fields),
  };

  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else if (process.env.NODE_ENV !== "test") {
    console.info(line);
  }

  return entry;
}

export function logInfo(
  event: string,
  fields?: Record<string, unknown>,
): StructuredLogEntry {
  return emit("info", event, fields);
}

export function logWarn(
  event: string,
  fields?: Record<string, unknown>,
): StructuredLogEntry {
  return emit("warn", event, fields);
}

export function logError(
  event: string,
  fields?: Record<string, unknown>,
): StructuredLogEntry {
  return emit("error", event, fields);
}
