# Text messages (SMS): setup guide + carrier registration kit

The kiosk, the database and the staff portal are already built. Until Twilio is connected, texts are **logged** in the portal's *Check-in desk → Texts* tab but not sent.

---

## Part 1: Twilio account (practice owner)

1. Create an account at twilio.com and contact **Twilio Sales** for a **Security** or **Enterprise Edition** account. HIPAA requires one of these, because only they come with a signed **BAA** (Business Associate Agreement). Sign the BAA before real patient phone numbers are used.
2. **Phone Numbers → Buy a number**: pick a local **956** number with SMS.
3. **Messaging → Services → Create Messaging Service**: name it "Orfanos Visit Updates" and add the 956 number to it.
4. **Messaging → Regulatory Compliance → A2P 10DLC**: register the **Brand** and then the **Campaign**. Copy the answers from Part 3 below.
5. **Messaging → Settings → Advanced Opt-Out**: turn it on for the Messaging Service and set the replies:
   - **HELP (English):** `Orfanos Pediatrics visit updates. Questions? Call (956) 682-9559. Msg & data rates may apply. Reply STOP to opt out.`
   - **HELP (Spanish):** `Actualizaciones de visitas de Orfanos Pediatrics. ¿Preguntas? Llame al (956) 682-9559. Pueden aplicar tarifas. Responda STOP para cancelar.`
   - **STOP:** `You're unsubscribed from Orfanos Pediatrics texts. No more messages will be sent. Reply START to resubscribe.`

## Part 2: Connect Twilio to Supabase

1. **SQL Editor → New query →** paste `sms.sql` → **Run**.
2. **Edge Functions → Deploy a new function → Via Editor**
   - Name `send-sms` → paste `send-sms.ts` → Deploy.
   - Name `sms-inbound` → paste `sms-inbound.ts` → Deploy. Then open its **Settings** and turn **OFF "Enforce JWT verification" / "Verify JWT"**. Twilio can't send a Supabase login token, so this function checks Twilio's signature instead.
3. **Edge Functions → Secrets → Add** (copy these from Twilio. Never paste them into chat or GitHub):
   | Name | Value |
   |---|---|
   | `TWILIO_ACCOUNT_SID` | Twilio Console home page |
   | `TWILIO_AUTH_TOKEN` | Twilio Console home page |
   | `TWILIO_MESSAGING_SERVICE_SID` | Messaging → Services → your service (starts with `MG`) |
   | `WEBHOOK_SECRET` | make up a long random phrase, e.g. 30+ letters and numbers |
4. **Database → Webhooks → Create a new hook**
   - Name: `send-sms` · Table: `sms_messages` · Events: **Insert** only
   - Type: **Supabase Edge Functions** → `send-sms` · Method POST
   - **HTTP Headers → Add header:** `x-webhook-secret` = the same phrase as `WEBHOOK_SECRET`
5. **Back in Twilio → Messaging Service → Integration → Incoming Messages → "Send a webhook"**
   - URL: `https://YOUR-PROJECT.supabase.co/functions/v1/sms-inbound` (your Project URL + `/functions/v1/sms-inbound`)
6. **Test:** check in on the kiosk, tap *Yes, text me updates* with your own phone. The *Texts* tab should show **Sent**. Reply **STOP** to confirm opt-out works.

---

## Part 3: Carrier registration answers (A2P 10DLC)

**Brand**
- Legal business name: *exactly as on the IRS EIN letter*
- Business type: Private company (or as registered) · Industry: **Healthcare**
- EIN: *the practice's tax ID* · Address: 2703 W Trenton Rd, Edinburg, TX 78539
- Website: *your live website URL* · Contact: the doctor or office manager

**Campaign**
- Use case: **Customer Care**
- Campaign description:
  > Orfanos Pediatrics, a pediatric medical practice in Edinburg, Mission and Pharr, Texas, sends same-day visit status updates to parents and guardians who opt in on our in-office check-in kiosk. Messages confirm check-in, tell the family their place in line, notify them when it is their turn or their exam room is ready, ask them to come to the front window, notify them of delays, and tell walk-in families whether they can be seen today. No marketing. Messages never contain diagnoses, reasons for visit, or full patient names.
- Sample messages:
  1. `Orfanos Pediatrics: You're checked in at our W Trenton Rd clinic. We'll text updates about today's visit here. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.`
  2. `Orfanos Pediatrics: Update: there are 3 patients ahead of you.`
  3. `Orfanos Pediatrics: Your exam room is ready! Please let the front desk know you're here.`
  4. `Orfanos Pediatrics: Please come to the front window when you can. Thank you!`
  5. `Orfanos Pediatrics: We're running about 20 minutes behind today. Thank you for your patience!`
- Message contents: Embedded links **No** · Embedded phone numbers **Yes** · Age-gated **No** · Direct lending **No**
- **How do end-users consent (message flow):**
  > Parents/guardians opt in in person on a touchscreen check-in kiosk in our waiting room. After checking in, the kiosk asks "Want text updates?" and shows the mobile number on file (or lets them enter one). Below the "Yes, text me updates" button the kiosk displays: "By tapping 'Yes', you agree to receive automated text messages from Orfanos Pediatrics about today's visit (check-in, place in line, room ready, delays). Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. Consent is not required to receive care." Walk-in families opt in with an unchecked-by-default checkbox, "Text me about this request", with similar disclosure. Full terms and privacy policy: [your website]/sms-terms.html. Opt-in is never pre-selected and is not required for care. The consent screen is available in English and Spanish.
- Opt-in keywords: *(none, opt-in is on the kiosk)* · Opt-out: STOP, STOPALL, UNSUBSCRIBE, CANCEL, END, QUIT · Help: HELP, AYUDA
- Privacy policy / terms URL: **[your website]/sms-terms.html**

Tip: reviewers often ask for a screenshot of the opt-in screen. Use the kiosk's "Want text updates?" screen.
