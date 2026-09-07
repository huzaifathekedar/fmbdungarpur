-- FMB Daily Tracker — full database setup for your own Supabase project.
-- Run this FIRST in the Supabase SQL editor of the new project, then run data.sql.

-- ROLES ---------------------------------------------------------------------
CREATE TYPE public.app_role AS ENUM ('admin', 'member');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE POLICY "users read own roles" ON public.user_roles FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- FAMILIES ------------------------------------------------------------------
CREATE TABLE public.families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE,
  full_name text NOT NULL,
  mobile text NOT NULL UNIQUE,
  area text,
  is_demo boolean NOT NULL DEFAULT false,
  pin_hash text,
  pin_updated_at timestamptz,
  is_disabled boolean NOT NULL DEFAULT false,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.families TO authenticated;
GRANT ALL ON public.families TO service_role;

-- The PIN hash must never be readable or writable through the Data API.
REVOKE SELECT (pin_hash) ON public.families FROM authenticated, anon;
REVOKE UPDATE (pin_hash) ON public.families FROM authenticated, anon;

ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;

CREATE POLICY "families select own or admin" ON public.families FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "families insert own" ON public.families FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "families update own or admin" ON public.families FOR UPDATE TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "families delete admin" ON public.families FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.owns_family(_family_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.families f WHERE f.id = _family_id AND f.user_id = auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.owns_family(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owns_family(uuid) TO authenticated, service_role;

-- THALIS --------------------------------------------------------------------
CREATE TABLE public.thalis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  thali_number text NOT NULL UNIQUE,
  label text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.thalis TO authenticated;
GRANT ALL ON public.thalis TO service_role;
ALTER TABLE public.thalis ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.owns_thali(_thali_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.thalis t
    JOIN public.families f ON f.id = t.family_id
    WHERE t.id = _thali_id AND f.user_id = auth.uid()
  )
$$;
REVOKE EXECUTE ON FUNCTION public.owns_thali(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owns_thali(uuid) TO authenticated, service_role;

CREATE POLICY "thalis select own or admin" ON public.thalis FOR SELECT TO authenticated
USING (public.owns_family(family_id) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "thalis insert own or admin" ON public.thalis FOR INSERT TO authenticated
WITH CHECK (public.owns_family(family_id) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "thalis update own or admin" ON public.thalis FOR UPDATE TO authenticated
USING (public.owns_family(family_id) OR public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.owns_family(family_id) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "thalis delete own or admin" ON public.thalis FOR DELETE TO authenticated
USING (public.owns_family(family_id) OR public.has_role(auth.uid(), 'admin'));

-- DAILY SETTINGS ------------------------------------------------------------
CREATE TABLE public.daily_settings (
  menu_date date PRIMARY KEY,
  meal_name text NOT NULL DEFAULT '',
  notes text,
  cutoff_time time NOT NULL DEFAULT '11:00',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.daily_settings TO authenticated;
GRANT ALL ON public.daily_settings TO service_role;
ALTER TABLE public.daily_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "settings readable by signed in" ON public.daily_settings FOR SELECT TO authenticated USING (true);

-- DAILY RESPONSES -----------------------------------------------------------
CREATE TABLE public.daily_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  response_date date NOT NULL,
  thali_id uuid NOT NULL REFERENCES public.thalis(id) ON DELETE CASCADE,
  required boolean NOT NULL,
  updated_by uuid,
  source text NOT NULL DEFAULT 'user',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (response_date, thali_id)
);
CREATE INDEX daily_responses_date_idx ON public.daily_responses (response_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_responses TO authenticated;
GRANT ALL ON public.daily_responses TO service_role;
ALTER TABLE public.daily_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "responses select own or admin" ON public.daily_responses FOR SELECT TO authenticated
USING (public.owns_thali(thali_id) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "responses insert own or admin" ON public.daily_responses FOR INSERT TO authenticated
WITH CHECK (public.owns_thali(thali_id) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "responses update own or admin" ON public.daily_responses FOR UPDATE TO authenticated
USING (public.owns_thali(thali_id) OR public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.owns_thali(thali_id) OR public.has_role(auth.uid(), 'admin'));

-- UPDATED_AT TRIGGERS -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER t_families_updated BEFORE UPDATE ON public.families FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER t_thalis_updated BEFORE UPDATE ON public.thalis FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER t_settings_updated BEFORE UPDATE ON public.daily_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER t_responses_updated BEFORE UPDATE ON public.daily_responses FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
