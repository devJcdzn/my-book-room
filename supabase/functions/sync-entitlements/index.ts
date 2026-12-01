import { createClient } from 'npm:@supabase/supabase-js@2';

// RevenueCat entitlement identifiers (not display names). Keep in sync with src/services/collection-access.ts.
const entitlementIds = ['Nookly Pro', 'nookly.collection.observatory', 'nookly.collection.teahouse'];

type Purchase = { is_sandbox: boolean; purchase_date: string };
type Entitlement = {
  product_identifier: string;
  purchase_date: string;
  expires_date: string | null;
  grace_period_expires_date?: string | null;
};

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const authorization = request.headers.get('Authorization');
  if (!authorization) return new Response(null, { status: 401 });

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const revenueCatKey = Deno.env.get('REVENUECAT_SECRET_API_KEY');
  if (!url || !anonKey || !serviceKey || !revenueCatKey) return new Response(null, { status: 503 });

  const auth = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return new Response(null, { status: 401 });

  const checkedAt = new Date();
  try {
    const response = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(user.id)}`, {
      headers: { Authorization: `Bearer ${revenueCatKey}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return new Response(null, { status: 502 });
    const { subscriber } = await response.json() as { subscriber?: {
      entitlements: Record<string, Entitlement>;
      subscriptions: Record<string, Purchase>;
      non_subscriptions: Record<string, Purchase[]>;
    } };
    if (!subscriber?.entitlements || !subscriber.subscriptions || !subscriber.non_subscriptions) {
      return new Response(null, { status: 502 });
    }

    const production: Record<string, Entitlement> = {};
    const sandbox: Record<string, Entitlement> = {};
    for (const id of entitlementIds) {
      const entitlement = subscriber.entitlements[id];
      if (!entitlement) continue;
      const expiration = entitlement.grace_period_expires_date ?? entitlement.expires_date;
      if (expiration !== null && !(Date.parse(expiration) > checkedAt.getTime())) continue;
      const product = entitlement.product_identifier;
      const purchase = entitlement.expires_date === null
        ? subscriber.non_subscriptions[product]?.find(item => item.purchase_date === entitlement.purchase_date)
        : subscriber.subscriptions[product];
      if (typeof purchase?.is_sandbox !== 'boolean') return new Response(null, { status: 502 });
      (purchase.is_sandbox ? sandbox : production)[id] = entitlement;
    }

    const admin = createClient(url, serviceKey);
    const { error } = await admin.rpc('reconcile_purchase_entitlements', {
      account_id: user.id,
      production_data: production,
      sandbox_data: sandbox,
      observed_at: checkedAt.toISOString(),
    });
    return new Response(null, { status: error ? 500 : 204 });
  } catch {
    return new Response(null, { status: 502 });
  }
});
