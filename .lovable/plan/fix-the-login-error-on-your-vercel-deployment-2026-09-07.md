# Fix the login error on your Vercel deployment

## What the error means

Login is failing on the Vercel copy of the site, not in the app itself. Signing in with a thali number and PIN runs a piece of server-side code that needs two backend settings: the backend address and a private backend key. Those settings exist inside Lovable's hosting but were never given to Vercel, so the very first login attempt stops with "Missing ... SUPABASE_SERVICE_ROLE_KEY".

Two extra facts matter here:

- The private backend key used by this app is managed by Lovable Cloud and is not something that can be handed out or copied into another host.
- The build settings in this project were previously switched to target Netlify, so a Vercel build is also not configured correctly right now.

## Recommended fix: host the app on Lovable

Publish from Lovable and, if you want your own web address, connect a custom domain to it. Everything keeps working because the backend settings are already in place there.

Steps:

1. Remove the Netlify-specific build setup so the project builds for Lovable hosting again (delete `netlify.toml`, remove the Netlify plugin from `vite.config.ts` and from `package.json`).
2. Publish the app.
3. Optionally connect your domain in project settings so the live site uses your own address.
4. Verify sign-in with thali number 446 on the live site, plus the committee dashboard.

Result: one live site, working login, nothing extra to maintain.

## If you must stay on Vercel

This only works with a backend you control the keys for. That means moving off Lovable Cloud to your own Supabase project (new database, re-created tables and rules, re-registered families), then adding the address and private key into Vercel's environment settings, and switching the build config from Netlify to Vercel. This is a larger migration and your current families and daily records would need to be exported and re-imported.

Say the word if you want this route and it will be planned out separately.

## Technical notes

- Failing path: `signInWithPin` in `src/lib/auth.functions.ts` imports `@/integrations/supabase/client.server`, which throws when `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` are absent from the server runtime.
- The admin client is genuinely required here: it creates/looks up the auth user and mints the magic-link token for PIN sign-in, so it cannot be replaced with the publishable key.
- Current config targets Netlify (`netlify.toml`, `@netlify/vite-plugin-tanstack-start` in `vite.config.ts`); a Vercel deployment would need its own adapter regardless of the key issue.
