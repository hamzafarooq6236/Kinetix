import { expect, test } from "vitest";
import { fees } from "@/lib/demo";

test("sample checkout charges 8 percent on each side of the same milestone amount", () => {
  expect(fees(20000)).toEqual({ platform: 1600, clientPays: 21600, freelancerGets: 18400 });
  const f = fees(45000);
  expect(f.clientPays - f.freelancerGets).toBe(2 * f.platform);
});
