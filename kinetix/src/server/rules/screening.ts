const HOLD_RISK = 70;
const MIN_CONFIDENCE = 0.85;
const BLOCKED_TERMS = /\b(registration fee|pay (a )?(deposit|fee) first|western union|gift cards?|guaranteed income|send your password|crypto doubling)\b/i;
const UNSAFE_LINK = /\bhttp:\/\/|\b(bit\.ly|tinyurl\.com|t\.co)\/|https?:\/\/\d{1,3}(\.\d{1,3}){3}/i;

export function ruleSignals(text: string, duplicate: boolean): string[] {
  return [
    ...(duplicate ? ["Duplicate submission"] : []),
    ...(BLOCKED_TERMS.test(text) ? ["Blocked content term"] : []),
    ...(UNSAFE_LINK.test(text) ? ["Unsafe or shortened link"] : []),
  ];
}

export const screeningOutcome = (r: { risk: number; confidence: number; blocking: string[] }) =>
  r.risk >= HOLD_RISK || r.confidence < MIN_CONFIDENCE || r.blocking.length ? "Held" as const : "Clear" as const;
