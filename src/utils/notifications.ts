import { localDateKey } from "./reading-days";

export type NotificationPreferences = {
  readingEnabled: boolean;
  weekdays: number[];
  hour: number;
  minute: number;
  monthlyEnabled: boolean;
  likesEnabled: boolean;
  followsEnabled: boolean;
};
export const defaultNotificationPreferences = (): NotificationPreferences => ({
  readingEnabled: false,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  hour: 20,
  minute: 0,
  monthlyEnabled: false,
  likesEnabled: true,
  followsEnabled: true,
});
export function reminderDates(
  preferences: NotificationPreferences,
  readDays: string[],
  now = new Date(),
) {
  if (!preferences.readingEnabled) return [];
  const dates: Date[] = [];
  for (let day = 0; day < 28; day++) {
    const date = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + day,
      preferences.hour,
      preferences.minute,
    );
    if (
      date > now &&
      preferences.weekdays.includes(date.getDay()) &&
      !readDays.includes(localDateKey(date))
    )
      dates.push(date);
  }
  return dates;
}
export function validNotificationPreferences(value: NotificationPreferences) {
  return (
    Number.isInteger(value.hour) &&
    value.hour >= 0 &&
    value.hour < 24 &&
    Number.isInteger(value.minute) &&
    value.minute >= 0 &&
    value.minute < 60 &&
    Array.isArray(value.weekdays) &&
    (value.weekdays.length > 0 || !value.readingEnabled) &&
    value.weekdays.every((day) => Number.isInteger(day) && day >= 0 && day < 7)
  );
}
export function insightsMonthOffset(month: unknown, now = new Date()) {
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    return undefined;
  const [year, number] = month.split("-").map(Number);
  const offset =
    year * 12 + number - 1 - (now.getFullYear() * 12 + now.getMonth());
  return year >= 1900 && offset <= 0 ? offset : undefined;
}

/** Replace only our installation's reminders, including schedules left by an interrupted run. */
export async function replaceReminderSchedule(options: {
  installationId: string;
  existing: { identifier: string; data?: Record<string, unknown> }[];
  dates: Date[];
  cancel: (identifier: string) => Promise<void>;
  schedule: (date: Date) => Promise<string>;
  isCurrent: () => boolean;
}) {
  for (const notification of options.existing) {
    if (
      notification.data?.kind === "reading-reminder" &&
      notification.data.installationId === options.installationId
    ) {
      await options.cancel(notification.identifier);
    }
  }
  const identifiers: string[] = [];
  for (const date of options.dates) {
    if (!options.isCurrent()) break;
    identifiers.push(await options.schedule(date));
  }
  return identifiers;
}
