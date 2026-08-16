-- PIN-based accounts replace mobile OTP
ALTER TABLE public.families
  ADD COLUMN IF NOT EXISTS pin_hash text,
  ADD COLUMN IF NOT EXISTS pin_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_disabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS failed_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until timestamptz;

-- The PIN hash must never be readable through the Data API
REVOKE SELECT (pin_hash) ON public.families FROM authenticated;
REVOKE SELECT (pin_hash) ON public.families FROM anon;
REVOKE UPDATE (pin_hash) ON public.families FROM authenticated;
REVOKE UPDATE (pin_hash) ON public.families FROM anon;

DROP TABLE IF EXISTS public.otp_codes;

CREATE UNIQUE INDEX IF NOT EXISTS thalis_number_unique ON public.thalis (thali_number);