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
export const SUPABASE_URL = 'https://conirbcnrmdwarzheeti.supabase.co/rest/v1/';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNvbmlyYmNucm1kd2FyemhlZXRpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3ODU4ODMsImV4cCI6MjExMjM2MTg4M30.5b99L7F9HiRVKzCSsLbruj9gPHI2zoJI0pq1HRWcor0';

// Main office phone shown across the site
export const MAIN_PHONE = '(956) 682-9559';

// Staff are signed out after this many minutes without activity
export const ADMIN_IDLE_MINUTES = 15;
