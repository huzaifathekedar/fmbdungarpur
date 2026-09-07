# Move FMB Daily Tracker to your own Supabase + Vercel

Goal: the exact same app, running on your Vercel account with a database you own, keeping all current families, thali numbers, PINs and daily records.

## What you'll need to do (I'll give exact steps and files)

1. Create a free Supabase project (any region close to India, e.g. Singapore/Mumbai).
2. Run one setup script I prepare (creates all tables, rules and functions).
3. Run one data script I prepare (loads your existing families, thalis, menus and daily YES/NO records).
4. Import the project into Vercel from your GitHub repo and paste 5 settings values I list.
5. Deploy.

## What I'll do in the project

- **Vercel build target.** The app is currently built for Lovable's own hosting. I'll add a Vercel build target so the server side of the app (sign-in, saving responses, admin actions) runs correctly there, without changing any page, screen or feature.
- **Setup script** (`supabase/export/schema.sql`): all tables, security rules, helper functions and triggers exactly as they are today.
- **Data script** (`supabase/export/data.sql`): every family (with their existing PIN, stored safely hashed), thali numbers, daily menus/cutoffs, and all daily responses.
- **Account re-linking.** Login accounts themselves can't be copied between databases. So in the new database each family starts unlinked, and the first time someone signs in with their thali number and their existing PIN, their account is created and linked automatically. Nobody has to re-register or change their PIN.
- **Committee access.** After you sign in once as thali 446 on the new site, you run one short line I give you to restore committee/admin rights. From then on you can promote others from the dashboard as usual.
- **Verification.** I'll re-check the build and confirm the sign-in, today's thali list and committee dashboard all still work.

## Things to be aware of

- The Lovable-hosted copy at fmbdungarpur.lovable.app keeps working on the current database. The Vercel copy will use your new database — the two won't share data after the move, so pick one as the live site and tell the community which link to use.
- Take the data snapshot as close to the switch-over as possible so no day's responses are lost; I can regenerate the data script at any time.
- Free Supabase pauses a project after long inactivity; daily use here keeps it awake.

## Technical notes

- `vite.config.ts`: add `nitro: { preset: "vercel" }` (or equivalent Vercel output) alongside the existing `@lovable.dev/vite-tanstack-config` setup and `server: { entry: "server" }`. No `netlify.toml`/Cloudflare leftovers remain.
- Vercel environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (all from the new Supabase project's API settings).
- `schema.sql` reproduces: `app_role` enum, `families`, `thalis`, `daily_settings`, `daily_responses`, `user_roles`, the four SECURITY DEFINER functions (`has_role`, `owns_family`, `owns_thali`, `touch_updated_at`), all triggers, all GRANTs (including the revokes on `families` PIN columns) and all RLS policies.
- `data.sql` dumps rows with original UUIDs; `families.user_id` is exported as NULL and re-bound on first PIN sign-in by the existing link logic in `auth.server.ts`.
- Supabase Auth: enable email sign-in and keep the magic-link/OTP generation path used by `signInWithPin`; set Site URL and redirect URLs to the Vercel domain.
- No changes to routes, components, styling, or business logic.
