import { type EnvConfig, parseEnvConfig } from "@/server/rules/infra";

let cachedEnv: EnvConfig | undefined;

export function getEnv(): EnvConfig {
  if (!cachedEnv) {
    cachedEnv = parseEnvConfig(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = undefined;
}
