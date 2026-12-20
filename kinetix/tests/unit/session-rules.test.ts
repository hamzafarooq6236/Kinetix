import { describe, expect, it } from "vitest";
import {
  LOCKOUT_DURATION_MS,
  LOCKOUT_FAILURE_THRESHOLD,
  LOCKOUT_WINDOW_MS,
  RECENT_AUTH_WINDOW_MS,
  SESSION_ABSOLUTE_MS,
  SESSION_IDLE_MS,
  clampSessionExpiry,
  evaluateLockout,
  isRecentAuthentication,
  isSessionWithinAbsoluteCap,
} from "@/server/rules/session";

describe("session and lockout domain rules (R02)", () => {
  describe("R02 timing constants", () => {
    it("matches fixed R02 session, recent-auth, and lockout durations", () => {
      expect(SESSION_IDLE_MS).toBe(30 * 60 * 1000);
      expect(SESSION_ABSOLUTE_MS).toBe(24 * 60 * 60 * 1000);
      expect(RECENT_AUTH_WINDOW_MS).toBe(5 * 60 * 1000);
      expect(LOCKOUT_FAILURE_THRESHOLD).toBe(5);
      expect(LOCKOUT_WINDOW_MS).toBe(15 * 60 * 1000);
      expect(LOCKOUT_DURATION_MS).toBe(15 * 60 * 1000);
    });
  });

  describe("evaluateLockout", () => {
    const base = new Date("2026-12-21T12:00:00.000Z");
    const minsAfter = (minutes: number) =>
      new Date(base.getTime() + minutes * 60_000);
    const failAt = (minutes: number) => ({
      success: false,
      at: minsAfter(minutes),
    });
    const okAt = (minutes: number) => ({
      success: true,
      at: minsAfter(minutes),
    });

    it("keeps sign-in open after 4 failures within 15 minutes", () => {
      const attempts = [failAt(0), failAt(2), failAt(5), failAt(8)];
      expect(evaluateLockout(attempts, minsAfter(9))).toEqual({
        locked: false,
        lockedUntil: null,
        recentFailures: 4,
      });
    });

    it("locks sign-in for exactly 15 minutes from the 5th failure within a rolling 15-minute window", () => {
      const attempts = [
        failAt(0),
        failAt(2),
        failAt(5),
        failAt(8),
        failAt(10),
      ];

      // Immediately after 5th failure (minute 10) -> locked until minute 25
      expect(evaluateLockout(attempts, minsAfter(10))).toEqual({
        locked: true,
        lockedUntil: minsAfter(25),
        recentFailures: 5,
      });

      // Still locked 14 minutes and 59 seconds after 5th failure
      expect(
        evaluateLockout(attempts, new Date(minsAfter(25).getTime() - 1000)),
      ).toEqual({
        locked: true,
        lockedUntil: minsAfter(25),
        recentFailures: 1,
      });

      // Unlocks at exact 15-minute mark from the 5th failure (minute 25)
      expect(evaluateLockout(attempts, minsAfter(25))).toEqual({
        locked: false,
        lockedUntil: null,
        recentFailures: 0,
      });
    });

    it("holds the full 15-minute cooldown from the 5th failure even when failure #1 ages past 15 minutes", () => {
      // Spread across 14 minutes: 0, 3, 6, 9, 14 -> 5th failure at minute 14 triggers lock until minute 29
      const attempts = [
        failAt(0),
        failAt(3),
        failAt(6),
        failAt(9),
        failAt(14),
      ];

      // At minute 16, fail #1 (minute 0) is 16m old, yet cooldown from minute 14 must stay active until minute 29
      const status = evaluateLockout(attempts, minsAfter(16));
      expect(status.locked).toBe(true);
      expect(status.lockedUntil).toEqual(minsAfter(29));
      expect(status.recentFailures).toBe(4);
    });

    it("drops failures that age out before the 5th failure arrives", () => {
      // Failure #1 at minute 0 is exactly 15 minutes old when failure #5 arrives at minute 15
      const attempts = [
        failAt(0),
        failAt(3),
        failAt(6),
        failAt(9),
        failAt(15),
      ];

      expect(evaluateLockout(attempts, minsAfter(15))).toEqual({
        locked: false,
        lockedUntil: null,
        recentFailures: 4,
      });
    });

    it("resets the failure streak after a successful sign-in", () => {
      const attempts = [
        failAt(0),
        failAt(1),
        failAt(2),
        failAt(3),
        okAt(4),
        failAt(5),
        failAt(6),
      ];

      expect(evaluateLockout(attempts, minsAfter(7))).toEqual({
        locked: false,
        lockedUntil: null,
        recentFailures: 2,
      });
    });

    it("handles unsorted input and ignores failures recorded during an already-active cooldown", () => {
      const attempts = [
        failAt(4),
        failAt(0),
        failAt(5), // hypothetical 6th attempt while already locked until minute 19
        failAt(2),
        failAt(1),
        failAt(3),
      ];

      // Cooldown remains anchored to the 5th failure (minute 4 -> minute 19), not extended by minute 5
      expect(evaluateLockout(attempts, minsAfter(6))).toEqual({
        locked: true,
        lockedUntil: minsAfter(19),
        recentFailures: 6,
      });
      expect(evaluateLockout(attempts, minsAfter(19))).toEqual({
        locked: false,
        lockedUntil: null,
        recentFailures: 1,
      });
    });
  });

  describe("session absolute cap and expiry clamping", () => {
    const createdAt = new Date("2026-12-21T00:00:00.000Z");
    const exactCap = new Date("2026-12-22T00:00:00.000Z");

    it("accepts sessions strictly below 24h and rejects at or past 24h", () => {
      expect(
        isSessionWithinAbsoluteCap(
          createdAt,
          new Date(exactCap.getTime() - 1),
        ),
      ).toBe(true);
      expect(isSessionWithinAbsoluteCap(createdAt, exactCap)).toBe(false);
      expect(
        isSessionWithinAbsoluteCap(
          createdAt,
          new Date(exactCap.getTime() + 60_000),
        ),
      ).toBe(false);
    });

    it("keeps proposed sliding expiry when below 24h cap and clamps when exceeding 24h cap", () => {
      const normalSlide = new Date("2026-12-21T05:30:00.000Z");
      expect(clampSessionExpiry(createdAt, normalSlide)).toEqual(normalSlide);

      // Session refreshed at 23h50m proposing 24h20m must be clamped to exact 24h00m
      const pastCapSlide = new Date("2026-12-22T00:20:00.000Z");
      expect(clampSessionExpiry(createdAt, pastCapSlide)).toEqual(exactCap);
    });

    it("checks the 5-minute recent-authentication window accurately", () => {
      const authAt = new Date("2026-12-21T10:00:00.000Z");
      expect(
        isRecentAuthentication(authAt, new Date("2026-12-21T10:04:59.000Z")),
      ).toBe(true);
      expect(
        isRecentAuthentication(authAt, new Date("2026-12-21T10:05:00.000Z")),
      ).toBe(false);
    });
  });
});
