
-- ROLES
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

CREATE POLICY "users read own roles" ON public.user_roles FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- FAMILIES
CREATE TABLE public.families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE,
  full_name text NOT NULL,
  mobile text NOT NULL UNIQUE,
  area text,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.families TO authenticated;
GRANT ALL ON public.families TO service_role;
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

-- THALIS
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

CREATE OR REPLACE FUNCTION public.owns_family(_family_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.families f WHERE f.id = _family_id AND f.user_id = auth.uid())
$$;

CREATE POLICY "thalis select own or admin" ON public.thalis FOR SELECT TO authenticated
USING (public.owns_family(family_id) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "thalis insert own or admin" ON public.thalis FOR INSERT TO authenticated
WITH CHECK (public.owns_family(family_id) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "thalis update own or admin" ON public.thalis FOR UPDATE TO authenticated
USING (public.owns_family(family_id) OR public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.owns_family(family_id) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "thalis delete own or admin" ON public.thalis FOR DELETE TO authenticated
USING (public.owns_family(family_id) OR public.has_role(auth.uid(), 'admin'));

-- DAILY SETTINGS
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

-- DAILY RESPONSES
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

-- OTP CODES (server only)
CREATE TABLE public.otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mobile text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX otp_codes_mobile_idx ON public.otp_codes (mobile);
GRANT ALL ON public.otp_codes TO service_role;
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER t_families_updated BEFORE UPDATE ON public.families FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER t_thalis_updated BEFORE UPDATE ON public.thalis FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER t_settings_updated BEFORE UPDATE ON public.daily_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER t_responses_updated BEFORE UPDATE ON public.daily_responses FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- DEMO SEED DATA
INSERT INTO public.families (id, full_name, mobile, area, is_demo) VALUES
 ('11111111-1111-4111-8111-000000000001','Shk. Mustafa Bhai Saifuddin','9829010001','Bohrawad, Dungarpur',true),
 ('11111111-1111-4111-8111-000000000002','Juzer Bhai Hakimuddin','9829010002','Shastri Colony, Dungarpur',true),
 ('11111111-1111-4111-8111-000000000003','Fatema Ben Taher','9829010003','Bohrawad, Dungarpur',true),
 ('11111111-1111-4111-8111-000000000004','Huzefa Bhai Nooruddin','9829010004','Gandhi Chowk, Dungarpur',true),
 ('11111111-1111-4111-8111-000000000005','Sakina Ben Murtaza','9829010005','Bohrawad, Dungarpur',true),
 ('11111111-1111-4111-8111-000000000006','Abbas Bhai Shabbir','9829010006','Sagwara Road, Dungarpur',true),
 ('11111111-1111-4111-8111-000000000007','Zainab Ben Qaid','9829010007','Bohrawad, Dungarpur',true),
 ('11111111-1111-4111-8111-000000000008','Idris Bhai Ezzuddin','9829010008','Station Road, Dungarpur',true),
 ('11111111-1111-4111-8111-000000000009','Yusuf Bhai Aliasger','9829010009','Bohrawad, Dungarpur',true),
 ('11111111-1111-4111-8111-000000000010','Maria Ben Hatim','9829010010','Gandhi Chowk, Dungarpur',true);

INSERT INTO public.thalis (family_id, thali_number, label) VALUES
 ('11111111-1111-4111-8111-000000000001','101','Main house'),
 ('11111111-1111-4111-8111-000000000001','102','Son''s house'),
 ('11111111-1111-4111-8111-000000000002','103',NULL),
 ('11111111-1111-4111-8111-000000000003','104',NULL),
 ('11111111-1111-4111-8111-000000000004','105',NULL),
 ('11111111-1111-4111-8111-000000000004','106','Shop thali'),
 ('11111111-1111-4111-8111-000000000005','107',NULL),
 ('11111111-1111-4111-8111-000000000006','108',NULL),
 ('11111111-1111-4111-8111-000000000007','109',NULL),
 ('11111111-1111-4111-8111-000000000008','110',NULL),
 ('11111111-1111-4111-8111-000000000009','111',NULL),
 ('11111111-1111-4111-8111-000000000010','112',NULL);

INSERT INTO public.daily_settings (menu_date, meal_name, notes, cutoff_time, is_active) VALUES
 ((now() AT TIME ZONE 'Asia/Kolkata')::date, 'Dal Chawal Palidu, Kheema Samosa, Custard', 'Demo menu — committee can edit this from the admin dashboard.', '11:00', true),
 ((now() AT TIME ZONE 'Asia/Kolkata')::date - 1, 'Mutton Biryani, Raita, Malai Khaja', 'Demo data', '11:00', true),
 ((now() AT TIME ZONE 'Asia/Kolkata')::date - 2, 'Chicken Kadhai, Roti, Sheer Khurma', 'Demo data', '11:00', true),
 ((now() AT TIME ZONE 'Asia/Kolkata')::date - 3, 'Dal Gosh, Rice, Fruit Salad', 'Demo data', '11:00', true);

INSERT INTO public.daily_responses (response_date, thali_id, required, source)
SELECT d.dt, t.id, (row_number() OVER (PARTITION BY d.dt ORDER BY t.thali_number)) % 4 <> 0, 'demo'
FROM public.thalis t
CROSS JOIN (SELECT generate_series(
   (now() AT TIME ZONE 'Asia/Kolkata')::date - 3,
   (now() AT TIME ZONE 'Asia/Kolkata')::date,
   interval '1 day')::date AS dt) d
WHERE NOT (d.dt = (now() AT TIME ZONE 'Asia/Kolkata')::date AND t.thali_number IN ('110','111','112'))
ON CONFLICT DO NOTHING;
