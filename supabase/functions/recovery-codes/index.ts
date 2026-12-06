import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const url = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const pepper = Deno.env.get('RECOVERY_CODE_PEPPER');
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

function code() {
  const limit = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
  const random = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(random);
    value = random[0];
  } while (value >= limit);
  return String(value % 1_000_000).padStart(6, '0');
}
async function hash(value: string) {
  if (!pepper || pepper.length < 32) throw new Error('Missing recovery secret');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const codeHash = (value: string) => hash(value.replaceAll('-', '').replaceAll(' ', '').toUpperCase());
async function getUser(req: Request) {
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  const client = createClient(url, anonKey, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data, error } = await client.auth.getUser(auth.slice(7));
  if (error || !data.user) return null;
  // getUser validates the bearer token with Auth; decode its claims only after validation.
  const payload = auth.slice(7).split('.')[1];
  const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
  return { user: data.user, claims };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const body = await req.json();
    if (body.action === 'issue' || body.action === 'regenerate') {
      const authUser = await getUser(req);
      if (!authUser) return json({ error: 'Unauthorized' }, 401);
      const { user, claims } = authUser;
      if (body.action === 'regenerate') {
        const amr = Array.isArray(claims.amr) ? claims.amr : [];
        const methods = Array.isArray(claims.amr_methods) ? claims.amr_methods : [];
        const passwordEntry = amr
          .filter((entry: { method?: string; timestamp?: number }) => entry?.method === 'password')
          .sort((a: { timestamp?: number }, b: { timestamp?: number }) =>
            Number(b.timestamp ?? 0) - Number(a.timestamp ?? 0)
          )[0];

        const passwordAuth = Boolean(passwordEntry) || methods.includes('password');
        const authTime = Number(
          passwordEntry?.timestamp ??
          claims.auth_time ??
          claims.iat ??
          0
        );
        const authAge = Date.now() / 1000 - authTime;

        if (!passwordAuth || !authTime || authAge < 0 || authAge > 300) {
          return json({ error: 'Please reauthenticate and try again.' }, 401);
        }
      }
      const codes = new Set<string>();
      while (codes.size < 5) codes.add(code());
      const codeList = [...codes];
      const hashes = await Promise.all(codeList.map(codeHash));
      const { data, error } = await admin.rpc('recovery_replace_codes', { p_user_id: user.id, p_hashes: hashes, p_regenerate: body.action === 'regenerate' });
      if (error) throw error;
      return json({ codes: data ? codeList : null, created: data === true });
    }
    if (body.action === 'recover') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const recoveryCode = typeof body.code === 'string' ? body.code : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!email || !recoveryCode || password.length < 8 || password.length > 72 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password))
        return json({ message: 'If the details are valid, your password has been updated.' });
      const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
      const ipBucket = await hash(ip);
      const digest = await codeHash(recoveryCode);
      const emailBucket = await hash(email);
      const { data: userId, error } = await admin.rpc('recovery_consume_code', { p_email: email, p_email_bucket: emailBucket, p_code_hash: digest, p_ip_bucket: ipBucket });
      if (error) throw error;
      if (userId) {
        const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });
        if (updateError) throw updateError;
      }
      return json({ message: 'If the details are valid, your password has been updated.' });
    }
    return json({ error: 'Invalid action' }, 400);
  } catch (error) {
    console.error('Recovery request failed', error instanceof Error ? error.message : 'unknown error');
    return json({ error: 'Recovery service is temporarily unavailable.' }, 500);
  }
});
