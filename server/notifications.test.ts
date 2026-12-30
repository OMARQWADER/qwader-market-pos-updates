import { describe, expect, it } from "vitest";
import { debtNotificationSeverity } from "../shared/notifications";

describe("debt notification priority", () => {
  const now = new Date("2026-09-10T12:00:00Z");

  it("marks past due dates as critical", () => {
    expect(debtNotificationSeverity(new Date("2026-09-09T12:00:00Z"), now)).toBe("critical");
  });

  it("marks future due dates as warning", () => {
    expect(debtNotificationSeverity(new Date("2026-09-12T12:00:00Z"), now)).toBe("warning");
  });
});
