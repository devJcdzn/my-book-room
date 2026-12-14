import { createClient } from "npm:@supabase/supabase-js@2";
import {
  deliveryOutcome,
  hasMonthlyReading,
  monthlyPeriod,
  primaryInstallations,
  type Installation,
} from "./policy.ts";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);
const json = (value: unknown, status = 200) => Response.json(value, { status });
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const hash = async (value: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  )
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
async function expo(path: string, body: unknown) {
  const token = Deno.env.get("EXPO_ACCESS_TOKEN");
  return fetch(`https://exp.host/--/api/v2/push/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
}
function check(error: unknown) {
  if (error) throw error;
}
type Delivery = {
  kind: string;
  id: string;
  user_id: string;
  period: string;
  installation_id: string;
  token: string;
  attempts: number;
  ticket_id?: string;
};
async function record(
  delivery: Delivery,
  result:
    { status?: string; id?: string; details?: { error?: string } } | undefined,
  receipt = false,
) {
  let status = deliveryOutcome(result, receipt);
  if (status === "retry" && (delivery.attempts >= 3 || delivery.kind !== "monthly-retrospective")) status = "failed";
  const errorCode = result?.details?.error;
  check(
    (
      await db
        .from("notification_deliveries")
        .update({
          status,
          ticket_id: result?.id ?? delivery.ticket_id,
          error_code: errorCode,
          updated_at: new Date().toISOString(),
          next_attempt_at:
            status === "retry"
              ? new Date(
                  Date.now() + 15 * 60000 * delivery.attempts,
                ).toISOString()
              : null,
        })
        .eq("id", delivery.id)
    ).error,
  );
  if (errorCode === "DeviceNotRegistered")
    check(
      (
        await db
          .from("push_installations")
          .update({ monthly_enabled: false, expo_token: null })
          .eq("installation_id", delivery.installation_id)
          .eq("expo_token", delivery.token)
      ).error,
    );
}
async function receipts() {
  const { data, error } = await db
    .from("notification_deliveries")
    .select("*")
    .eq("status", "accepted")
    .lt("updated_at", new Date(Date.now() - 15 * 60000).toISOString())
    .order("updated_at")
    .limit(300);
  check(error);
  const rows = data as Delivery[];
  if (!rows.length) return;
  const response = await expo("getReceipts", {
    ids: rows.map((row) => row.ticket_id),
  });
  if (!response.ok) return;
  const result = await response.json();
  for (const row of rows) {
    const receipt = result.data?.[row.ticket_id!];
    if (receipt) await record(row, receipt, true);
    else
      check(
        (
          await db
            .from("notification_deliveries")
            .update({ updated_at: new Date().toISOString() })
            .eq("id", row.id)
        ).error,
      );
  }
  // Expired receipts cannot prove delivery or safely authorize another send.
  check(
    (
      await db
        .from("notification_deliveries")
        .update({ status: "unknown", error_code: "ReceiptExpired" })
        .eq("status", "accepted")
        .lt("created_at", new Date(Date.now() - 24 * 3600000).toISOString())
    ).error,
  );
}
async function sendBatch(rows: Delivery[]) {
  if (!rows.length) return;
  try {
    const response = await expo(
      "send",
      rows.map((row) => row.kind !== "monthly-retrospective" ? {
        to: row.token,
        title: "Comunidade Nookly",
        body: row.kind === "follow" ? "Você tem um novo seguidor."
          : row.kind === "room" ? "Alguém curtiu seu cantinho." : "Alguém curtiu sua publicação.",
        channelId: "community",
        sound: "default",
        ttl: 3600,
        data: { kind: "community", ownerId: row.user_id },
      } : ({
        to: row.token,
        title: "Seu Wrapped de leitura chegou",
        body: "Reveja sua evolução e os livros que marcaram o mês passado.",
        channelId: "monthly-retrospective",
        ttl: 86400,
        data: {
          kind: "monthly-retrospective",
          month: row.period,
          ownerId: row.user_id,
          url: `https://nooklyapp.site/app/monthly-wrapped?month=${row.period}`,
        },
      })),
    );
    if (response.status === 429) {
      for (const row of rows)
        await record(row, {
          status: "error",
          details: { error: "MessageRateExceeded" },
        });
      return;
    }
    if (!response.ok) {
      for (const row of rows)
        await record(
          row,
          response.status >= 500
            ? undefined
            : { status: "error", details: { error: `HTTP${response.status}` } },
        );
      return;
    }
    const result = await response.json();
    for (let index = 0; index < rows.length; index++)
      await record(rows[index], result.data?.[index]);
  } catch {
    // A lost response may already have been accepted. Never blindly resend it.
    for (const row of rows) await record(row, undefined);
  }
}
async function dispatch() {
  const { data: config, error } = await db
    .from("notification_dispatch_config")
    .select("enabled")
    .eq("id", true)
    .single();
  check(error);
  if (!config?.enabled) return { enabled: false };
  await receipts();
  check(
    (
      await db
        .from("notification_deliveries")
        .update({ status: "unknown", error_code: "InterruptedSend" })
        .eq("status", "sending")
        .lt("updated_at", new Date(Date.now() - 10 * 60000).toISOString())
    ).error,
  );
  // Page by owner, so all of one account's installations are selected together.
  let cursor = "";
  let processed = 0;
  for (;;) {
    const { data: owners, error: ownersError } = await db
      .from("push_installations")
      .select("user_id")
      .eq("monthly_enabled", true)
      .not("user_id", "is", null)
      .gt("user_id", cursor || "00000000-0000-0000-0000-000000000000")
      .order("user_id")
      .limit(500);
    check(ownersError);
    const ids = [
      ...new Set((owners ?? []).map((row) => row.user_id as string)),
    ];
    if (!ids.length) break;
    cursor = ids[ids.length - 1];
    const { data: devices, error: devicesError } = await db
      .from("push_installations")
      .select("*")
      .in("user_id", ids)
      .eq("monthly_enabled", true);
    check(devicesError);
    const due = primaryInstallations(devices as Installation[])
      .map((device) => ({ device, period: monthlyPeriod(device.timezone) }))
      .filter((item) => item.period);
    const pending: Delivery[] = [];
    if (due.length) {
      const { data: backups, error: backupsError } = await db
        .from("user_library_backups")
        .select("user_id,snapshot")
        .in(
          "user_id",
          due.map((item) => item.device.user_id),
        );
      check(backupsError);
      for (const { device, period } of due) {
        const snapshot = backups?.find(
          (row) => row.user_id === device.user_id,
        )?.snapshot;
        const eligible = hasMonthlyReading(snapshot, period!);
        const { data: delivery, error: insertError } = await db
          .from("notification_deliveries")
          .insert({
            user_id: device.user_id,
            period,
            installation_id: device.installation_id,
            token: device.expo_token,
            status: eligible ? "sending" : "skipped",
          })
          .select()
          .single();
        if (insertError?.code === "23505") continue;
        check(insertError);
        if (eligible) pending.push(delivery);
      }
    }
    for (let index = 0; index < pending.length; index += 100)
      await sendBatch(pending.slice(index, index + 100));
    processed += pending.length;
  }
  const { data: retries, error: retryError } = await db
    .from("notification_deliveries")
    .select("*")
    .eq("kind", "monthly-retrospective")
    .eq("status", "retry")
    .lte("next_attempt_at", new Date().toISOString())
    .limit(100);
  check(retryError);
  const claimed: Delivery[] = [];
  for (const row of retries ?? []) {
    const { data: device, error: deviceError } = await db
      .from("push_installations")
      .select("installation_id,expo_token,monthly_enabled,user_id")
      .eq("user_id", row.user_id)
      .eq("monthly_enabled", true)
      .order("last_seen_at", { ascending: false })
      .order("installation_id", { ascending: false })
      .limit(1)
      .maybeSingle();
    check(deviceError);
    if (
      Date.now() - new Date(row.created_at).getTime() > 86400000 ||
      device?.installation_id !== row.installation_id ||
      !device?.monthly_enabled ||
      device.expo_token !== row.token ||
      device.user_id !== row.user_id
    ) {
      check(
        (
          await db
            .from("notification_deliveries")
            .update({ status: "skipped" })
            .eq("id", row.id)
            .eq("kind", "monthly-retrospective")
    .eq("status", "retry")
        ).error,
      );
      continue;
    }
    const { data, error: claimError } = await db
      .from("notification_deliveries")
      .update({
        status: "sending",
        attempts: row.attempts + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .eq("kind", "monthly-retrospective")
    .eq("status", "retry")
      .select()
      .maybeSingle();
    check(claimError);
    if (data) claimed.push(data);
  }
  await sendBatch(claimed);
  return { enabled: true, processed };
}
Deno.serve(async (request) => {
  if (request.method !== "POST")
    return json({ error: "Method not allowed" }, 405);
  try {
    const body = await request.json();
    if (body.action === "community") {
      if (!uuid.test(body.job)) return json({ error: "Invalid job" }, 403);
      const { data, error } = await db.rpc("claim_community_push", { job: body.job });
      if (error?.code === "P0001") return json({ error: "Invalid job" }, 403);
      check(error);
      await sendBatch(data);
      await receipts();
      return json({ ok: true });
    }
    if (body.action === "dispatch") {
      const secret = Deno.env.get("NOTIFICATION_CRON_SECRET");
      if (
        !secret ||
        request.headers.get("authorization") !== `Bearer ${secret}`
      )
        return json({ error: "Unauthorized" }, 401);
      return json(await dispatch());
    }
    if (
      !uuid.test(body.installationId) ||
      typeof body.secret !== "string" ||
      body.secret.length < 64 ||
      body.secret.length > 160
    )
      return json({ error: "Invalid installation" }, 400);
    const secretHash = await hash(body.secret);
    if (body.action === "detach") {
      if (!uuid.test(body.ownerId))
        return json({ error: "Invalid owner" }, 400);
      check(
        (
          await db
            .from("push_installations")
            .update({
              user_id: null,
              monthly_enabled: false,
              likes_enabled: false,
              follows_enabled: false,
              social_since: null,
              expo_token: null,
              updated_at: new Date().toISOString(),
            })
            .eq("installation_id", body.installationId)
            .eq("secret_hash", secretHash)
            .eq("user_id", body.ownerId)
        ).error,
      );
      return json({ ok: true });
    }
    if (body.action !== "register")
      return json({ error: "Unknown action" }, 400);
    const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
    if (!token) return json({ error: "Unauthorized" }, 401);
    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser(token);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);
    if (
      !/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/.test(
        body.token,
      ) ||
      !["ios", "android"].includes(body.platform) ||
      typeof body.timezone !== "string"
    )
      return json({ error: "Invalid registration" }, 400);
    try {
      new Intl.DateTimeFormat("en", { timeZone: body.timezone });
    } catch {
      return json({ error: "Invalid timezone" }, 400);
    }
    const { error } = await db.rpc("register_community_installation", {
      p_monthly: body.monthlyEnabled !== false,
      p_likes: body.likesEnabled === true,
      p_follows: body.followsEnabled === true,
      p_id: body.installationId,
      p_hash: secretHash,
      p_user: user.id,
      p_token: body.token,
      p_platform: body.platform,
      p_timezone: body.timezone,
      p_touch: body.touch === true,
    });
    if (error?.code === "42501")
      return json({ error: "Invalid installation ownership" }, 403);
    check(error);
    return json({ ok: true });
  } catch {
    return json({ error: "Notification operation failed" }, 500);
  }
});
