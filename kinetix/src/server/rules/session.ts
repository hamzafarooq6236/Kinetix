export const SESSION_IDLE_MS = 30 * 60 * 1000;
export const SESSION_ABSOLUTE_MS = 24 * 60 * 60 * 1000;
export const RECENT_AUTH_WINDOW_MS = 5 * 60 * 1000;

export const LOCKOUT_FAILURE_THRESHOLD = 5;
export const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
export const LOCKOUT_LOOKBACK_MS = LOCKOUT_WINDOW_MS + LOCKOUT_DURATION_MS;

export interface LoginAttemptSample {
  success: boolean;
  at: Date;
}

export interface LockoutEvaluation {
  locked: boolean;
  lockedUntil: Date | null;
  recentFailures: number;
}

/**
 * Evaluates R02 login lockout state:
 * - 5 failed sign-in attempts within a rolling 15-minute window lock sign-in for
 *   15 minutes from the 5th failure.
 * - A successful sign-in resets the failure streak.
 * - Failures arriving while a cooldown is already active do not extend it.
 */
export function evaluateLockout(
  attempts: readonly LoginAttemptSample[],
  now: Date = new Date(),
): LockoutEvaluation {
  const nowMs = now.getTime();
  const sorted = attempts
    .map((attempt) => ({
      success: attempt.success,
      ms: attempt.at.getTime(),
    }))
    .filter((attempt) => attempt.ms <= nowMs)
    .sort((a, b) => a.ms - b.ms);

  let lastSuccessIndex = -1;
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    if (sorted[i]?.success) {
      lastSuccessIndex = i;
      break;
    }
  }

  const postSuccessFailures = sorted
    .slice(lastSuccessIndex + 1)
    .filter((attempt) => !attempt.success)
    .map((attempt) => attempt.ms);

  const recentWindowStartMs = nowMs - LOCKOUT_WINDOW_MS;
  const recentFailures = postSuccessFailures.filter(
    (ms) => ms > recentWindowStartMs,
  ).length;

  let activeLockUntilMs = 0;
  const windowFailures: number[] = [];

  for (const failureMs of postSuccessFailures) {
    if (failureMs < activeLockUntilMs) {
      continue;
    }

    windowFailures.push(failureMs);
    const rollingStartMs = failureMs - LOCKOUT_WINDOW_MS;
    while (
      windowFailures.length > 0 &&
      windowFailures[0]! <= rollingStartMs
    ) {
      windowFailures.shift();
    }

    if (windowFailures.length >= LOCKOUT_FAILURE_THRESHOLD) {
      activeLockUntilMs = failureMs + LOCKOUT_DURATION_MS;
      windowFailures.length = 0;
    }
  }

  if (activeLockUntilMs > nowMs) {
    return {
      locked: true,
      lockedUntil: new Date(activeLockUntilMs),
      recentFailures,
    };
  }

  return {
    locked: false,
    lockedUntil: null,
    recentFailures,
  };
}

/**
 * Returns true iff the session age is strictly below the 24-hour absolute cap (R02).
 */
export function isSessionWithinAbsoluteCap(
  createdAt: Date,
  now: Date = new Date(),
): boolean {
  return now.getTime() - createdAt.getTime() < SESSION_ABSOLUTE_MS;
}

/**
 * Clamps a proposed sliding session expiry so it can never exceed `createdAt + 24h`.
 */
export function clampSessionExpiry(
  createdAt: Date,
  proposedExpiresAt: Date,
): Date {
  const absoluteCapMs = createdAt.getTime() + SESSION_ABSOLUTE_MS;
  const clampedMs = Math.min(proposedExpiresAt.getTime(), absoluteCapMs);
  return new Date(clampedMs);
}

/**
 * Returns true iff authentication happened within the 5-minute recent-auth window (R02).
 */
export function isRecentAuthentication(
  authenticatedAt: Date,
  now: Date = new Date(),
): boolean {
  const elapsedMs = now.getTime() - authenticatedAt.getTime();
  return elapsedMs >= 0 && elapsedMs < RECENT_AUTH_WINDOW_MS;
}
