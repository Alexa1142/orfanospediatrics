# Orfanos Pediatrics: website + staff portal

| File | What it is |
|---|---|
| `index.html` | Public website: animated intro → English/Español → homepage → **Schedule Appointment** |
| `admin.html` | **Staff portal** (password protected): live schedule, every appointment detail, phone/walk-in entry, blocked time, CSV export |
| `supabase/schema.sql` | Database: tables, security rules, double-booking protection |
| `js/config.js` | **The only file you edit**: your Supabase URL + key |

No build step. It's plain HTML/JS, so any static host works (Netlify, Vercel, Cloudflare Pages, GitHub Pages).

---

## 1. Try it right now (demo mode)

Until you add Supabase keys, everything runs in **demo mode**. Bookings are saved in your browser only.

1. Open a terminal in this folder and run `npx serve` (or `python3 -m http.server`).
   *(Opening `index.html` by double-clicking won't work; browsers block modules from `file://`.)*
2. Visit `http://localhost:3000` (or `:8000`) for the site.
3. Visit `/admin.html` and sign in with **demo@orfanos.test** / **orfanos-demo**.
4. Keep the portal open, book an appointment on the site in another tab, and watch it pop into the portal live.

---

## 2. Go live with Supabase (about 20 minutes)

> ⚠️ **HIPAA.** This system stores children's health information (reason for visit, date of birth, allergies, insurance). For a medical practice, that is PHI. Before real patients use it:
> - put Supabase on a plan that offers HIPAA compliance, **sign Supabase's BAA**, and turn on their HIPAA add-on;
> - turn on **MFA** for every staff account and the Supabase dashboard itself;
> - review it with whoever handles the practice's HIPAA compliance.
>
> Demo mode is fine for showing the design. Real patient data needs the steps above.

**a. Create the project.** Go to [supabase.com](https://supabase.com) → New project. Region: *East US (Ohio)* or *Central US* is closest to the RGV.

**b. Create the database.** Supabase → **SQL Editor** → New query → paste all of `supabase/schema.sql` → **Run**.
This creates the 4 clinics with their hours, the appointments table, and the security rules.

**c. Lock down sign-ups.** **Authentication → Providers → Email** → turn **off** "Allow new users to sign up". Only people you add can log in.
Also under **Authentication → URL Configuration**, set *Site URL* to your website address. Password-reset links use it.

**d. Add staff logins.** **Authentication → Users → Add user** → enter their email + a strong password (check "Auto confirm").
Then put them on the staff list (SQL Editor):

```sql
insert into public.staff (user_id, full_name, role)
select id, 'Front Desk', 'admin' from auth.users where email = 'frontdesk@yourclinic.com';
```

Someone with a login who is **not** on this list sees "No portal access" and can read nothing.

**e. Connect the site.** **Project Settings → API** → copy the **Project URL** and the **anon public** key into `js/config.js`.
(The anon key is meant to be public. **Never** put the `service_role` key in the site.)

**f. Deploy.** For example, Netlify → *Add new site → Deploy manually* → drag this folder in. Point your domain at it.

**g. Set capacity.** In the portal → **Clinic settings** → "Patients per time slot" (default 1). If two providers see patients at once at a clinic, set it to 2.

---

## How it works

**Website booking is final.** When a family taps *Book appointment*, the database:
1. checks the clinic is open at that time and it's a real slot (30-min grid);
2. locks the slot and counts existing bookings, so two people can't grab the last spot;
3. saves it as **Booked** and returns a confirmation number.

If someone took the time a second earlier, the family sees "that time was just taken" and picks another.

**Everything shares one calendar.** Phone calls, walk-ins and blocked time go through the same capacity check, so online availability is always accurate. Cancelling frees the slot instantly.

**Security (enforced by the database, not the browser):**
- The public can only see *which times are full*, never names or details.
- The public can't read, edit or delete any appointment.
- Only signed-in users on the `staff` list can see or manage appointments.
- Appointments are never deleted, only cancelled, so there's always a record. Each change stores who made it.
- Staff are signed out automatically after 15 minutes idle (change in `js/config.js`).

**Live updates.** The portal shows new online bookings instantly with a "NEW" tag and a toast. This uses Supabase Realtime; `schema.sql` turns it on.

---

## Common changes

**Change a clinic's hours.** Minutes from midnight, Sunday first. Example for Pharr, Mon–Fri 8–7, Sat 9–1, closed Sunday:
```sql
update public.locations set hours =
 '[[],[[480,1140]],[[480,1140]],[[480,1140]],[[480,1140]],[[480,1140]],[[540,780]]]'
where id = 'pharr';
```
(480 = 8:00 AM, 1140 = 7:00 PM, 540 = 9:00 AM, 780 = 1:00 PM. Two ranges in a day = a lunch break.)

**Different phone number per clinic.** `update public.locations set phone = '(956) 555-0000' where id = 'mission';`

**30-minute slots → 20 minutes.** `update public.locations set slot_minutes = 20;`

---

## Not included yet (good next steps)
- **Confirmation texts / emails and reminders.** Add a Supabase Edge Function with Twilio (SMS) or Resend (email). Use vendors that will sign a BAA.
- **Syncing with the practice's EHR / practice-management system.** That depends on which system they use.
- **Spam protection** on the booking form, if it ever gets abused (e.g. Cloudflare Turnstile).

## Before launch, confirm with the office
- Trenton Rd has two Google listings with different hours (8 AM–8 PM vs 8 AM–3 AM). The site uses 8–8.
- Whether each clinic has its own phone number.
- How many patients each clinic can see per time slot.

---

## Waiting-room check-in kiosk (`kiosk.html`)

1. Supabase → SQL Editor → New query → paste **`supabase/kiosk.sql`** → Run (after `schema.sql`).
2. On the tablet, open `yoursite/kiosk.html` and pick the clinic it sits in (saved on that tablet only). To change it later, open `kiosk.html?setup`. You can also link straight to one clinic: `kiosk.html?clinic=trenton` (`fm2812`, `mission`, `pharr`).
3. iPad: Share → **Add to Home Screen**, open it from there, then turn on **Guided Access** (Settings → Accessibility) so patients can't leave the app.

Families with an appointment find it with the patient's last name + date of birth (today, at this clinic only). They confirm, review contact / emergency contact / insurance, accept the privacy notice and check in. It shows up live on **Check-in desk** in the staff portal. Walk-ins send a request that staff accept (and schedule) or decline.

Privacy: the kiosk keeps nothing about patients on the tablet. Contact details are masked, every change re-checks the name + birth date, the screen clears after 60 s idle and 20 s after finishing, lookups lock after 3 misses, and the activity log never stores names.
