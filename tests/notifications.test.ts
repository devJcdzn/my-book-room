import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultNotificationPreferences,
  insightsMonthOffset,
  reminderDates,
  validNotificationPreferences,
} from "../src/utils/notifications";
import {
  deliveryOutcome,
  hasMonthlyReading,
  monthlyPeriod,
  primaryInstallations,
} from "../supabase/functions/push-notifications/policy";
import { readingHistoryDays } from "../src/utils/reading-days";
import {
  canResumeDeepLink,
  deepLinkDestination,
} from "../src/utils/deep-links";

const enabled = () => ({
  ...defaultNotificationPreferences(),
  readingEnabled: true,
});
test("social preferences start on, reminders and monthly notices start off", () => {
  assert.equal(reminderDates(defaultNotificationPreferences(), []).length, 0);
  assert.equal(defaultNotificationPreferences().monthlyEnabled, false);
  assert.equal(defaultNotificationPreferences().likesEnabled, true);
  assert.equal(defaultNotificationPreferences().followsEnabled, true);
  assert.equal(defaultNotificationPreferences().hour, 20);
  assert.equal(defaultNotificationPreferences().weekdays.length, 7);
});
test("rolling window is 28 calendar days, one future reminder per selected day", () => {
  const now = new Date(2026, 10, 22, 10);
  const dates = reminderDates(enabled(), [], now);
  assert.equal(dates.length, 28);
  assert.equal(new Set(dates.map((date) => date.toDateString())).size, 28);
  assert.equal(dates[27].getDate(), 19);
  const selected = reminderDates({ ...enabled(), weekdays: [1, 3] }, [], now);
  assert.equal(selected.length, 8);
  assert.ok(
    selected.every((date) => [1, 3].includes(date.getDay()) && date > now),
  );
});
test("saved reading suppresses today, deletion restores it, unsaved timer is irrelevant", () => {
  const now = new Date(2026, 10, 22, 10);
  const sessions = [
    { readingDate: "2026-11-22", pagesRead: 0, durationSeconds: 60 },
  ];
  assert.equal(
    reminderDates(enabled(), readingHistoryDays([], sessions), now).length,
    27,
  );
  assert.equal(
    reminderDates(enabled(), readingHistoryDays([], []), now).length,
    28,
  );
  assert.equal(
    reminderDates(
      enabled(),
      readingHistoryDays([], [{ ...sessions[0], durationSeconds: 0 }]),
      now,
    ).length,
    28,
  );
});
test("past times are never delivered late and opening after inactivity starts a new window", () => {
  const now = new Date(2026, 10, 22, 20, 1);
  const dates = reminderDates(enabled(), [], now);
  assert.equal(dates.length, 27);
  const reopened = reminderDates(enabled(), [], new Date(2027, 1, 2, 9));
  assert.equal(reopened[0].getMonth(), 1);
  assert.ok(reopened.every((date) => date > now));
});
test("local calendar scheduling preserves wall clock through DST and timezone changes", () => {
  const original = process.env.TZ;
  try {
    process.env.TZ = "America/New_York";
    const dates = reminderDates(enabled(), [], new Date(2026, 2, 1, 9));
    assert.ok(dates.every((date) => date.getHours() === 20));
    assert.equal((dates[7].getTime() - dates[6].getTime()) / 3600000, 23);
    const fall = reminderDates(enabled(), [], new Date(2026, 9, 25, 9));
    assert.equal((fall[7].getTime() - fall[6].getTime()) / 3600000, 25);
    process.env.TZ = "Asia/Tokyo";
    const moved = reminderDates(enabled(), [], new Date(2026, 2, 1, 9));
    assert.equal(moved[0].getHours(), 20);
    assert.notEqual(moved[0].getTime(), dates[0].getTime());
  } finally {
    if (original) process.env.TZ = original;
    else delete process.env.TZ;
  }
});
test("invalid days and times cannot be saved", () => {
  assert.equal(validNotificationPreferences({ ...enabled(), hour: 24 }), false);
  assert.equal(
    validNotificationPreferences({ ...enabled(), minute: -1 }),
    false,
  );
  assert.equal(
    validNotificationPreferences({ ...enabled(), weekdays: [] }),
    false,
  );
  assert.equal(
    validNotificationPreferences({ ...enabled(), weekdays: [7] }),
    false,
  );
  assert.equal(validNotificationPreferences(enabled()), true);
  assert.equal(validNotificationPreferences({ ...enabled(), readingEnabled: false, weekdays: [] }), true);
});
test("monthly dispatch follows the first day at 10 in each device timezone including year rollover", () => {
  assert.equal(
    monthlyPeriod("America/Sao_Paulo", new Date("2027-01-01T13:15:00Z")),
    "2026-12",
  );
  assert.equal(
    monthlyPeriod("Asia/Tokyo", new Date("2027-01-01T13:15:00Z")),
    undefined,
  );
  assert.equal(
    monthlyPeriod("America/Sao_Paulo", new Date("2027-01-02T13:00:00Z")),
    undefined,
  );
  assert.equal(monthlyPeriod("invalid/timezone"), undefined);
});
test("latest authorized opted-in device is the only primary device, with stable ties", () => {
  const base = {
    user_id: "a",
    expo_token: "token",
    timezone: "UTC",
    monthly_enabled: true,
  };
  const rows = [
    { ...base, installation_id: "1", last_seen_at: "2026-11-20" },
    { ...base, installation_id: "2", last_seen_at: "2026-11-21" },
    {
      ...base,
      installation_id: "3",
      last_seen_at: "2026-11-22",
      monthly_enabled: false,
    },
  ];
  assert.equal(primaryInstallations(rows)[0].installation_id, "2");
  assert.equal(
    primaryInstallations([...rows].reverse())[0].installation_id,
    "2",
  );
  assert.equal(
    primaryInstallations([{ ...rows[0], expo_token: "" }]).length,
    0,
  );
});
test("monthly eligibility reuses legacy saved days and confirmed sessions, not active timers", () => {
  assert.equal(
    hasMonthlyReading({ readingDays: ["2026-10-10"] }, "2026-10"),
    true,
  );
  assert.equal(
    hasMonthlyReading(
      {
        readingDays: ["2026-10-10"],
        readingHistoryVersion: 1,
        legacyReadingDays: [],
      },
      "2026-10",
    ),
    false,
  );
  assert.equal(
    hasMonthlyReading(
      { activeReadingTimer: { elapsedSeconds: 100 } },
      "2026-10",
    ),
    false,
  );
  assert.equal(
    hasMonthlyReading(
      { readingSessions: [{ readingDate: "2026-10-10", pagesRead: 1 }] },
      "2026-10",
    ),
    true,
  );
  assert.equal(
    hasMonthlyReading(
      {
        readingSessions: [
          { readingDate: "2026-10-10", pagesRead: 0, durationSeconds: 0 },
        ],
      },
      "2026-10",
    ),
    false,
  );
  assert.equal(hasMonthlyReading(undefined, "2026-10"), false);
});
test("ambiguous delivery never authorizes a resend; only confirmed rate limiting is retryable", () => {
  assert.equal(deliveryOutcome(undefined), "unknown");
  assert.equal(
    deliveryOutcome({
      status: "error",
      details: { error: "DeviceNotRegistered" },
    }),
    "failed",
  );
  assert.equal(
    deliveryOutcome({
      status: "error",
      details: { error: "MessageRateExceeded" },
    }),
    "retry",
  );
  assert.equal(deliveryOutcome({ status: "ok", id: "ticket" }), "accepted");
  assert.equal(deliveryOutcome({ status: "ok" }, true), "delivered");
});
test("retrospective links select a validated past month and wait through the notification invitation", () => {
  const now = new Date(2026, 10, 22);
  assert.equal(insightsMonthOffset("2026-10", now), -1);
  for (const invalid of ["2026-13", "2027-01", ["2026-10"], "hello"])
    assert.equal(insightsMonthOffset(invalid, now), undefined);
  assert.equal(
    deepLinkDestination(
      "https://nooklyapp.site/app/reading-insights?month=2026-10",
    ),
    "/reading-insights?month=2026-10",
  );
  assert.equal(
    canResumeDeepLink({ onboardingStatus: "completed" }, "/notifications"),
    false,
  );
});

test("reconciliation cancels only this installation reminders, never session controls or other schedules", async () => {
  const { replaceReminderSchedule } =
    await import("../src/utils/notifications");
  const cancelled: string[] = [];
  const scheduled: Date[] = [];
  const dates = [new Date(2026, 10, 22, 20), new Date(2026, 10, 23, 20)];
  const ids = await replaceReminderSchedule({
    installationId: "this",
    dates,
    isCurrent: () => true,
    existing: [
      {
        identifier: "old",
        data: { kind: "reading-reminder", installationId: "this" },
      },
      {
        identifier: "session",
        data: { kind: "reading-session", installationId: "this" },
      },
      {
        identifier: "other",
        data: { kind: "reading-reminder", installationId: "other" },
      },
    ],
    cancel: async (id) => {
      cancelled.push(id);
    },
    schedule: async (date) => {
      scheduled.push(date);
      return String(scheduled.length);
    },
  });
  assert.deepEqual(cancelled, ["old"]);
  assert.deepEqual(scheduled, dates);
  assert.deepEqual(ids, ["1", "2"]);
});
test("revoked permission cancels reminders and stale account work cannot schedule for the next account", async () => {
  const { replaceReminderSchedule } =
    await import("../src/utils/notifications");
  let scheduled = 0;
  const result = await replaceReminderSchedule({
    installationId: "this",
    existing: [],
    dates: [new Date()],
    isCurrent: () => false,
    cancel: async () => {},
    schedule: async () => {
      scheduled++;
      return "new";
    },
  });
  assert.equal(scheduled, 0);
  assert.deepEqual(result, []);
  const cancelled: string[] = [];
  await replaceReminderSchedule({
    installationId: "this",
    existing: [
      {
        identifier: "old",
        data: { kind: "reading-reminder", installationId: "this" },
      },
    ],
    dates: [],
    isCurrent: () => true,
    cancel: async (id) => {
      cancelled.push(id);
    },
    schedule: async () => "unexpected",
  });
  assert.deepEqual(cancelled, ["old"]);
});
