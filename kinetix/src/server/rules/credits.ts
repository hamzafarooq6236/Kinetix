export const CREDIT_CAP = 20;

/** The part of a grant that fits under the cap. `held` is available plus reserved credits. */
export const capGrant = (amount: number, held: number) => Math.max(0, Math.min(amount, CREDIT_CAP - held));
