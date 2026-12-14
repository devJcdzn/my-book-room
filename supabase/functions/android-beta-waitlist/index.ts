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
const preferenceTokenPattern = /^[a-f0-9]{64}$/;
const defaultGroupUrl = 'https://chat.whatsapp.com/F5FCx3KpMsgAytPHeTQreZ?s=cl&p=i&iam=2';

async function notifyDiscord(params: {
  webhookUrl: string;
  title: string;
  email: string;
  source: string;
  channel: string;
  socialHandle?: string | null;
  totalCount: number | null;
}): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const fields = [
      { name: 'E-mail (Google Play)', value: `\`${params.email}\``, inline: false },
      { name: 'Origem', value: params.source, inline: true },
      { name: 'Canal de convite', value: params.channel, inline: true },
    ];
    if (params.socialHandle) fields.push({ name: 'Perfil', value: `@${params.socialHandle}`, inline: true });
    if (typeof params.totalCount === 'number') fields.push({ name: 'Total na lista', value: String(params.totalCount), inline: true });

    const response = await fetch(params.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        embeds: [{ title: params.title, color: 0x536149, fields, timestamp: new Date().toISOString() }],
      }),
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

function createPreferenceToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map(value => value.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPreferenceToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest))
    .map(value => value.toString(16).padStart(2, '0'))
    .join('');
}

function normalizeSocialHandle(channel: string, value: unknown): string | null {
  if (channel === 'whatsapp') return null;
  if (typeof value !== 'string') return null;

  const handle = value.trim().replace(/^@/, '');
  if (channel === 'x' && /^[A-Za-z0-9_]{1,15}$/.test(handle)) return handle;
  if (channel === 'instagram'
    && /^[A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?$/.test(handle)
    && !handle.includes('..')) return handle;
  return null;
}

async function sendPreferenceDiscord(params: {
  admin: ReturnType<typeof createClient>;
  webhookUrl: string;
  entry: {
    id: number;
    email: string;
    source: string;
    preference_discord_notified_at: string | null;
  };
  channel: 'whatsapp' | 'x' | 'instagram';
  socialHandle: string | null;
  changed: boolean;
}): Promise<void> {
  if (!params.changed && params.entry.preference_discord_notified_at) return;

  const notified = await notifyDiscord({
    webhookUrl: params.webhookUrl,
    title: 'Preferência do convite atualizada',
    email: params.entry.email,
    source: params.entry.source,
    channel: params.channel === 'whatsapp'
      ? 'WhatsApp (preferência; entrada no grupo não confirmada)'
      : params.channel === 'x' ? 'X' : 'Instagram',
    socialHandle: params.socialHandle,
    totalCount: null,
  });
  if (notified) {
    await params.admin
      .from('android_beta_waitlist')
      .update({ preference_discord_notified_at: new Date().toISOString() })
      .eq('id', params.entry.id);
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

  let body: {
    action?: unknown;
    channel?: unknown;
    email?: unknown;
    handle?: unknown;
    preferenceToken?: unknown;
    source?: unknown;
  };
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return respond({ error: 'invalid_request' }, 400, origin);
    }
    body = parsed as typeof body;
  } catch {
    return respond({ error: 'invalid_request' }, 400, origin);
  }

  const action = body.action === undefined ? 'register' : body.action;
  if (action !== 'register' && action !== 'save_preference') {
    return respond({ error: 'invalid_action' }, 400, origin);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) return respond({ error: 'server_unavailable' }, 500, origin);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const groupUrl = (Deno.env.get('ANDROID_BETA_GROUP_URL') || defaultGroupUrl).trim();

  if (action === 'save_preference') {
    const token = typeof body.preferenceToken === 'string' ? body.preferenceToken : '';
    const channel = typeof body.channel === 'string' ? body.channel : '';
    if (!preferenceTokenPattern.test(token)) return respond({ error: 'invalid_preference_token' }, 400, origin);
    if (channel !== 'whatsapp' && channel !== 'x' && channel !== 'instagram') {
      return respond({ error: 'invalid_channel' }, 400, origin);
    }

    const rawHandle = typeof body.handle === 'string' ? body.handle.trim() : '';
    const socialHandle = normalizeSocialHandle(channel, rawHandle);
    if ((channel === 'whatsapp' && rawHandle) || ((channel === 'x' || channel === 'instagram') && !socialHandle)) {
      return respond({ error: 'invalid_handle' }, 400, origin);
    }

    const tokenHash = await hashPreferenceToken(token);
    const { data: entry, error: lookupError } = await admin
      .from('android_beta_waitlist')
      .select('id, email, source, invite_channel, social_handle, preference_discord_notified_at')
      .eq('preference_token_hash', tokenHash)
      .maybeSingle();
    if (lookupError) return respond({ error: 'server_unavailable' }, 500, origin);
    if (!entry) return respond({ error: 'invalid_preference_token' }, 404, origin);

    const changed = entry.invite_channel !== channel || entry.social_handle !== socialHandle;
    const update: Record<string, unknown> = {
      invite_channel: channel,
      social_handle: socialHandle,
    };
    if (changed) {
      update.invite_preference_at = new Date().toISOString();
      update.preference_discord_notified_at = null;
    }

    const { data: saved, error: saveError } = await admin
      .from('android_beta_waitlist')
      .update(update)
      .eq('id', entry.id)
      .eq('preference_token_hash', tokenHash)
      .select('id')
      .maybeSingle();
    if (saveError) return respond({ error: 'server_unavailable' }, 500, origin);
    if (!saved) return respond({ error: 'invalid_preference_token' }, 404, origin);

    const webhookUrl = (Deno.env.get('ANDROID_BETA_DISCORD_WEBHOOK_URL') || '').trim();
    if (webhookUrl) {
      await sendPreferenceDiscord({ admin, webhookUrl, entry, channel, socialHandle, changed });
    }

    return respond({ status: 'saved', groupUrl, preferenceToken: token }, 200, origin);
  }

  if (Deno.env.get('ANDROID_BETA_CLOSED') === 'true') {
    return respond({ error: 'waitlist_closed' }, 410, origin);
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !emailPattern.test(email)) return respond({ error: 'invalid_email' }, 400, origin);

  const rawSource = typeof body.source === 'string' ? body.source.trim().toLowerCase() : '';
  const source = sourcePattern.test(rawSource) ? rawSource : 'landing_android';
  const cachedToken = typeof body.preferenceToken === 'string' && preferenceTokenPattern.test(body.preferenceToken)
    ? body.preferenceToken
    : '';
  const preferenceToken = createPreferenceToken();
  const preferenceTokenHash = await hashPreferenceToken(preferenceToken);

  const { data: inserted, error: insertError } = await admin
    .from('android_beta_waitlist')
    .insert({ email, source, preference_token_hash: preferenceTokenHash })
    .select('id')
    .single();

  if (insertError) {
    if (insertError.code !== '23505') return respond({ error: 'server_unavailable' }, 500, origin);

    const { data: existing, error: existingError } = await admin
      .from('android_beta_waitlist')
      .select('id, email, source, invite_channel, social_handle, preference_token_hash')
      .eq('email_normalized', email)
      .maybeSingle();
    if (existingError || !existing) return respond({ error: 'server_unavailable' }, 500, origin);

    if (cachedToken && await hashPreferenceToken(cachedToken) === existing.preference_token_hash) {
      return respond({
        status: 'already_joined',
        groupUrl,
        preferenceToken: cachedToken,
        inviteChannel: existing.invite_channel,
        socialHandle: existing.social_handle,
      }, 200, origin);
    }

    return respond({ status: 'already_joined' }, 200, origin);
  }

  const webhookUrl = (Deno.env.get('ANDROID_BETA_DISCORD_WEBHOOK_URL') || '').trim();
  if (webhookUrl) {
    const { count } = await admin.from('android_beta_waitlist').select('id', { count: 'exact', head: true });
    const notified = await notifyDiscord({
      webhookUrl,
      title: 'Nova inscrição no Beta Android',
      email,
      source,
      channel: 'Email (sem preferência)',
      totalCount: typeof count === 'number' ? count : null,
    });
    if (notified) {
      await admin
        .from('android_beta_waitlist')
        .update({ discord_notified_at: new Date().toISOString() })
        .eq('id', inserted.id);
    }
  }

  return respond({ status: 'joined', groupUrl, preferenceToken }, 201, origin);
});
