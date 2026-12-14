import { createClient } from 'npm:@supabase/supabase-js@2';

const allowedOrigins = new Set(
  (Deno.env.get('ANDROID_BETA_ALLOWED_ORIGINS') || [
    'https://www.nooklyapp.site',
    'https://nooklyapp.site',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
  ].join(','))
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean),
);

const headersFor = (origin: string | null) => ({
  'Access-Control-Allow-Headers': 'apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  ...(origin && allowedOrigins.has(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
  Vary: 'Origin',
});

const respond = (body: Record<string, unknown>, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: headersFor(origin) });

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const sourcePattern = /^[a-z0-9_-]{1,64}$/;
const defaultGroupUrl = 'https://chat.whatsapp.com/F5FCx3KpMsgAytPHeTQreZ?s=cl&p=i&iam=2';

async function notifyDiscord(params: {
  webhookUrl: string;
  email: string;
  source: string;
  totalCount: number | null;
}): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const fields = [
      { name: 'E-mail (Google Play)', value: `\`${params.email}\``, inline: false },
      { name: 'Origem', value: params.source, inline: true },
    ];
    if (typeof params.totalCount === 'number') {
      fields.push({ name: 'Total na lista', value: String(params.totalCount), inline: true });
    }

    const res = await fetch(params.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        embeds: [
          {
            title: 'Nova inscrição no Beta Android',
            color: 0x536149,
            fields,
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const originIsAllowed = !origin || allowedOrigins.has(origin);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: originIsAllowed ? 204 : 403, headers: headersFor(origin) });
  }
  if (request.method !== 'POST') return respond({ error: 'method_not_allowed' }, 405, origin);
  if (!originIsAllowed) return respond({ error: 'origin_not_allowed' }, 403, origin);

  if (Deno.env.get('ANDROID_BETA_CLOSED') === 'true') {
    return respond({ error: 'waitlist_closed' }, 410, origin);
  }

  let body: { email?: unknown; source?: unknown };
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return respond({ error: 'invalid_request' }, 400, origin);
    }
    body = parsed as typeof body;
  } catch {
    return respond({ error: 'invalid_request' }, 400, origin);
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !emailPattern.test(email)) {
    return respond({ error: 'invalid_email' }, 400, origin);
  }

  const rawSource = typeof body.source === 'string' ? body.source.trim().toLowerCase() : '';
  const source = sourcePattern.test(rawSource) ? rawSource : 'landing_android';

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) return respond({ error: 'server_unavailable' }, 500, origin);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const groupUrl = (Deno.env.get('ANDROID_BETA_GROUP_URL') || defaultGroupUrl).trim();

  const { data: inserted, error } = await admin
    .from('android_beta_waitlist')
    .insert({ email, source })
    .select('id')
    .single();

  if (error) {
    if (error.code === '23505') return respond({ status: 'already_joined', groupUrl }, 200, origin);
    return respond({ error: 'server_unavailable' }, 500, origin);
  }

  const webhookUrl = (Deno.env.get('ANDROID_BETA_DISCORD_WEBHOOK_URL') || '').trim();
  if (webhookUrl) {
    const { count } = await admin
      .from('android_beta_waitlist')
      .select('id', { count: 'exact', head: true });

    const notified = await notifyDiscord({
      webhookUrl,
      email,
      source,
      totalCount: typeof count === 'number' ? count : null,
    });

    if (notified && inserted?.id) {
      await admin
        .from('android_beta_waitlist')
        .update({ discord_notified_at: new Date().toISOString() })
        .eq('id', inserted.id);
    }
  }

  return respond({ status: 'joined', groupUrl }, 201, origin);
});
