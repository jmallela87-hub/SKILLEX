import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

async function getAuthenticatedUser(req: Request) {
  const auth = req.headers.get('Authorization');

  if (!auth?.startsWith('Bearer ')) return null;

  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });

  const { data, error } = await client.auth.getUser(auth.slice(7));

  if (error || !data.user) return null;
  return data.user;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    const user = await getAuthenticatedUser(req);

    if (!user) {
      return json({ error: 'Unauthorized' }, 401);
    }

    const token = Deno.env.get('TURNIX_API_TOKEN');

    if (!token) {
      console.error('Turnix API token is not configured.');
      return json({ error: 'TURN service is not configured.' }, 503);
    }

    const clientIp = req.headers.get('cf-connecting-ip');

    const response = await fetch(
      'https://turnix.io/api/v1/credentials/ice',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...(clientIp ? { 'X-TURN-CLIENT-IP': clientIp } : {}),
        },
        body: JSON.stringify({ ttl: 3600 }),
        signal: AbortSignal.timeout(10000),
      },
    );

    if (!response.ok) {
      console.error('Turnix credential request failed:', response.status);
      return json({ error: 'Could not obtain TURN credentials.' }, 502);
    }

    const result = await response.json();
    const iceServers = result?.iceServers;

    if (
      !Array.isArray(iceServers) ||
      iceServers.length === 0 ||
      !iceServers.every(
        (server: unknown) =>
          typeof server === 'object' &&
          server !== null &&
          'urls' in server,
      )
    ) {
      console.error('Turnix returned an invalid ICE server response.');
      return json({ error: 'Invalid TURN service response.' }, 502);
    }

    return json({
      iceServers,
      expiresAt: result.expiresAt ?? null,
    });
  } catch (error) {
    console.error(
      'TURN credential service failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );

    return json({ error: 'TURN service is temporarily unavailable.' }, 503);
  }
});
