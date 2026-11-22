export type Installation = {
  installation_id: string;
  user_id: string;
  expo_token: string;
  timezone: string;
  last_seen_at: string;
  monthly_enabled: boolean;
};
export function primaryInstallations(rows: Installation[]) {
  const selected = new Map<string, Installation>();
  for (const row of rows) {
    if (!row.monthly_enabled || !row.expo_token) continue;
    const previous = selected.get(row.user_id);
    if (
      !previous ||
      row.last_seen_at > previous.last_seen_at ||
      (row.last_seen_at === previous.last_seen_at &&
        row.installation_id > previous.installation_id)
    )
      selected.set(row.user_id, row);
  }
  return [...selected.values()];
}
export function monthlyPeriod(timezone: string, now = new Date()) {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(now)
        .map((part) => [part.type, part.value]),
    );
    if (parts.day !== "01" || parts.hour !== "10") return undefined;
    const date = new Date(
      Date.UTC(Number(parts.year), Number(parts.month) - 2, 1),
    );
    return date.toISOString().slice(0, 7);
  } catch {
    return undefined;
  }
}
export function hasMonthlyReading(snapshot: unknown, period: string) {
  if (!snapshot || typeof snapshot !== "object") return false;
  const data = snapshot as {
    readingDays?: unknown[];
    legacyReadingDays?: unknown[];
    readingHistoryVersion?: number;
    readingSessions?: {
      readingDate?: string;
      pagesRead?: number;
      durationSeconds?: number;
    }[];
  };
  const days =
    (data.readingHistoryVersion ?? 0) >= 1
      ? data.legacyReadingDays
      : data.readingDays;
  return (
    (days ?? []).some(
      (day) => typeof day === "string" && day.startsWith(period + "-"),
    ) ||
    (Array.isArray(data.readingSessions) &&
      data.readingSessions.some(
        (session) =>
          session.readingDate?.startsWith(period + "-") &&
          ((session.pagesRead ?? 0) > 0 || (session.durationSeconds ?? 0) > 0),
      ))
  );
}
export function deliveryOutcome(
  result:
    { status?: string; id?: string; details?: { error?: string } } | undefined,
  receipt = false,
) {
  if (result?.status === "ok")
    return result.id ? "accepted" : receipt ? "delivered" : "unknown";
  return result?.details?.error === "MessageRateExceeded"
    ? "retry"
    : result?.status === "error"
      ? "failed"
      : "unknown";
}
