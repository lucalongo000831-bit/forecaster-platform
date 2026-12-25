import { describe, expect, it } from "vitest";
import { defaultSelectedDate, todayIso } from "./calendar-selection";

describe("calendar selection", () => {
  it("opens on today inside the shown month, not the 1st or first event", () => {
    expect(defaultSelectedDate("2026-12-01", "2026-12-31", ["2026-12-03"], "2026-12-22")).toBe("2026-12-22");
  });
  it("other months open on their first event, else the 1st", () => {
    expect(defaultSelectedDate("2027-01-01", "2027-01-31", ["2027-01-20", "2027-01-05"], "2026-12-22")).toBe("2027-01-05");
    expect(defaultSelectedDate("2027-01-01", "2027-01-31", [], "2026-12-22")).toBe("2027-01-01");
  });
  it("today uses Europe/Rome, not UTC", () => {
    expect(todayIso(new Date("2026-12-22T23:30:00Z"))).toBe("2026-12-23");
  });
});
