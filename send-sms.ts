// Supabase Edge Function: send-sms
// Called by a Database Webhook on INSERT into public.sms_messages.
// Sends the queued text through Twilio and records the result.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN,
//   TWILIO_MESSAGING_SERVICE_SID   (recommended — the service linked to your A2P 10DLC campaign)
//   or TWILIO_FROM                 (your Twilio number, e.g. +19565551234)
//   WEBHOOK_SECRET                 (any long random text; also added as a header on the webhook)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string) => Deno.env.get(k) ?? '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

function safeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  if (!safeEqual(req.headers.get('x-webhook-secret') ?? '', env('WEBHOOK_SECRET'))) return new Response('forbidden', { status: 403 });

  let rec: Record<string, unknown> | undefined;
  try { rec = (await req.json())?.record; } catch { return new Response('bad request', { status: 400 }); }
  if (!rec || rec.status !== 'queued' || typeof rec.id !== 'number') return new Response('skipped');

  // Re-read the row (never trust the webhook body for what we send) and claim it.
  const { data: msg } = await db.from('sms_messages').update({ status: 'skipped', error: 'sending' })
    .eq('id', rec.id).eq('status', 'queued').select('*').maybeSingle();
  if (!msg) return new Response('already handled');

  const { data: out } = await db.from('sms_optouts').select('phone').eq('phone', msg.to_phone).maybeSingle();
  if (out) { await db.from('sms_messages').update({ status: 'skipped', error: 'opted out' }).eq('id', msg.id); return new Response('opted out'); }

  const sid = env('TWILIO_ACCOUNT_SID'), tok = env('TWILIO_AUTH_TOKEN');
  if (!sid || !tok) { await db.from('sms_messages').update({ status: 'failed', error: 'Twilio not configured' }).eq('id', msg.id); return new Response('not configured', { status: 500 }); }

  const form = new URLSearchParams({ To: msg.to_phone, Body: msg.body });
  if (env('TWILIO_MESSAGING_SERVICE_SID')) form.set('MessagingServiceSid', env('TWILIO_MESSAGING_SERVICE_SID')); else form.set('From', env('TWILIO_FROM'));

  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(`${sid}:${tok}`), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok) await db.from('sms_messages').update({ status: 'sent', provider_id: j.sid ?? null, sent_at: new Date().toISOString(), error: null }).eq('id', msg.id);
    else {
      await db.from('sms_messages').update({ status: 'failed', error: String(j.message ?? `HTTP ${res.status}`).slice(0, 300) }).eq('id', msg.id);
      if (j.code === 21610) await db.from('sms_optouts').upsert({ phone: msg.to_phone }); // recipient replied STOP at Twilio
    }
  } catch (e) {
    await db.from('sms_messages').update({ status: 'failed', error: String(e).slice(0, 300) }).eq('id', msg.id);
  }
  return new Response('ok');
});
