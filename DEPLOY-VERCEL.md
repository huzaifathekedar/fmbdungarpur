# Deploying FMB Daily Tracker to your own Supabase + Vercel

Follow these steps in order. Nothing in the app itself needs to change.

## 1. Create your Supabase project

1. Sign up at supabase.com and create a new project (region: Singapore or Mumbai).
2. Save the database password somewhere safe.

## 2. Create the tables

1. Open the project, go to **SQL Editor** → **New query**.
2. Paste the whole contents of `supabase/export/schema.sql` and click **Run**.

## 3. Load your existing data

1. New query again, paste the whole contents of `supabase/export/data.sql`, click **Run**.
2. This brings across every family (with their current PIN, stored hashed), thali
   numbers, daily menus/cutoffs, and all past YES/NO responses.

Login accounts themselves cannot be copied between databases. Each family is
loaded "unlinked": the first time someone signs in with their thali number and
their existing PIN, their login is created and linked automatically. Nobody has
to re-register or change their PIN.

## 4. Configure Auth

In **Authentication → Providers**, keep **Email** enabled (the app creates an
internal email login per family behind the scenes). Do not enable public
sign-ups elsewhere; the app handles registration itself.

In **Authentication → URL Configuration**, set the Site URL to your Vercel
domain and add it to the redirect URL list.

## 5. Deploy on Vercel

1. In Vercel, **Add New → Project** and import this GitHub repository.
2. Framework preset: **Other**. Build command `vite build`. Leave the output
   directory empty (the build writes the Vercel output itself).
3. Add these Environment Variables (Production + Preview), all from
   Supabase → **Project Settings → API**:

   | Name | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | Project URL |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | anon / publishable key |
   | `VITE_SUPABASE_PROJECT_ID` | project ref (the id in the URL) |
   | `SUPABASE_URL` | same Project URL |
   | `SUPABASE_PUBLISHABLE_KEY` | same anon / publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key (keep private) |

4. Deploy.

## 6. Restore committee access

Sign in once on the new site as thali **446** with your existing PIN. Then run
this in the Supabase SQL editor:

```sql
INSERT INTO public.user_roles (user_id, role)
SELECT user_id, 'admin' FROM public.families WHERE mobile = '7877422429'
ON CONFLICT (user_id, role) DO NOTHING;
```

Reload the site — the committee dashboard appears, and you can promote other
committee members from there.

## Notes

- The Lovable-hosted copy keeps using its own database. After the switch, tell
  the community which link to use so responses don't get split.
- Re-run the export any time before the switch-over so no day's data is lost.
- A free Supabase project pauses after long inactivity; daily use keeps it awake.
