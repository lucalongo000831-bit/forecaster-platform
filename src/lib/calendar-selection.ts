/** Calendar opens on today (Europe/Rome) when the shown month contains it. */
export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function defaultSelectedDate(from: string, to: string, eventDates: string[], today: string): string {
  if (today >= from && today <= to) return today;
  const sorted = [...eventDates].sort();
  return sorted.find((date) => date >= from && date <= to) ?? from;
}
