// ─────────────────────────────────────────────────────────────
//  Orfanos Pediatrics — site configuration
//
//  1. In Supabase: Project Settings → API
//  2. Paste the "Project URL" and the "anon public" key below.
//     (The anon key is designed to be public. NEVER paste the
//      service_role key here.)
//
//  While these still say YOUR_…, the site runs in DEMO MODE:
//  bookings are saved only in this browser so you can try
//  everything, and the admin login is:
//      demo@orfanos.test  /  orfanos-demo
// ─────────────────────────────────────────────────────────────
export const SUPABASE_URL = 'YOUR_SUPABASE_PROJECT_URL';
export const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';

// Main office phone shown across the site
export const MAIN_PHONE = '(956) 682-9559';

// Staff are signed out after this many minutes without activity
export const ADMIN_IDLE_MINUTES = 15;
