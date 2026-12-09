// Supabase Edge Function: sms-inbound
// Twilio calls this when a family replies to a text. It records STOP / START so
// the database stops (or resumes) queuing texts to that number.
// Twilio's Advanced Opt-Out sends the actual STOP/HELP confirmation replies.
//
// Deploy with "Verify JWT" turned OFF (Twilio can't send a Supabase token);
// every request is checked with Twilio's signature instead.
// Secrets used: TWILIO_AUTH_TOKEN (and the automatic SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).
import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string) => Deno.env.get(k) ?? '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const TWIML = () => new Response('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', { headers: { 'Content-Type': 'text/xml' } });
const STOP = ['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'REVOKE', 'OPTOUT', 'ALTO', 'PARAR', 'BAJA'];
const START = ['START', 'UNSTOP', 'YES', 'SUBSCRIBE', 'OPTIN', 'SI', 'SÍ'];

async function validSignature(url: string, params: URLSearchParams, signature: string) {
  const keys = [...new Set(params.keys())].sort();
  const data = url + keys.map((k) => k + (params.get(k) ?? '')).join('');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env('TWILIO_AUTH_TOKEN')), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
  const expected = btoa(String.fromCharCode(...mac));
  if (expected.length !== signature.length) return false;
  let r = 0; for (let i = 0; i < expected.length; i++) r |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const params = new URLSearchParams(await req.text());
  const url = env('SUPABASE_URL').replace(/\/$/, '') + '/functions/v1/sms-inbound';
  if (!(await validSignature(url, params, req.headers.get('x-twilio-signature') ?? ''))) return new Response('forbidden', { status: 403 });

  const from = params.get('From') ?? '';
  const word = (params.get('Body') ?? '').trim().toUpperCase().replace(/[^A-ZÍ]/g, '');
  if (from && STOP.includes(word)) {
    await db.from('sms_optouts').upsert({ phone: from });
    await db.from('appointments').update({ sms_opt_in: false }).eq('sms_phone', from);
  } else if (from && START.includes(word)) {
    await db.from('sms_optouts').delete().eq('phone', from);
  }
  return TWIML();
});
