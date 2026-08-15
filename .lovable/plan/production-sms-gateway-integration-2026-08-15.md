# Production SMS Gateway Integration

## Status of the original prompt

Everything requested in the original prompt is already built:

- Mobile-first, responsive UI with an Islamic aesthetic (deep green, ivory, gold).
- Mobile number + OTP auth with a simulated/dev mode.
- Family side: daily YES/NO thali selection, 14-day history, one-time registration.
- Admin side: real-time counts, thali-wise list, menu/cutoff management, CSV export, 30-day reports, and family management.
- TypeScript + TanStack Start/Router + Supabase/PostgreSQL backend.
- IST (Asia/Kolkata) time logic for cutoffs and dates.

The app is feature-complete against the original brief. The remaining work is the enhancement you selected: replacing the simulated OTP with a production SMS gateway.

## What this plan adds

1. Choose and connect an SMS provider
   - Prefer Twilio for Indian numbers (Dungarpur audience).
   - Fall back to GatewayAPI if Twilio is not available/preferred.
   - Link the connector so its API key is injected into server env vars.

2. Replace demo OTP dispatch with real SMS dispatch
   - Update `src/lib/auth.server.ts` `sendOtpSms` to call the provider gateway.
   - Keep demo mode as an explicit fallback when no gateway credentials are linked.

3. Add production safeguards
   - Preserve the existing hourly 6-OTP-per-mobile rate limit.
   - Add explicit error handling for provider failures (invalid number, insufficient balance, geo-blocked).
   - Surface a user-friendly message without leaking provider internals.

4. Verify the flow end-to-end
   - Request OTP from the sign-in page.
   - Confirm the code arrives and login succeeds.
   - Ensure demo accounts still work when the gateway is not linked.

## Technical notes

- Server-side gateway calls only; credentials never reach the browser.
- For Twilio: use `application/x-www-form-urlencoded` body via `URLSearchParams`.
- For GatewayAPI: use JSON body to `/mobile/single` with MSISDN recipient.
- The existing `SMS_GATEWAY_API_KEY` env check in `auth.server.ts` will be replaced by the connector-specific secret name after linking.
