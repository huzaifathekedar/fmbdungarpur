import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const mobileSchema = z.object({
  mobile: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, "").slice(-10))
    .refine((v) => /^[6-9]\d{9}$/.test(v), { message: "Enter a valid 10-digit Indian mobile number" }),
});

const verifySchema = mobileSchema.extend({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, { message: "Enter the 6-digit code" }),
});

export const requestOtp = createServerFn({ method: "POST" })
  .inputValidator((data: { mobile: string }) => mobileSchema.parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const auth = await import("./auth.server");

    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await supabaseAdmin
      .from("otp_codes")
      .select("id", { count: "exact", head: true })
      .eq("mobile", data.mobile)
      .gte("created_at", since);
    if ((count ?? 0) >= 6) {
      throw new Error("Too many codes requested. Please try again after some time.");
    }

    const code = auth.generateCode();
    const { error } = await supabaseAdmin.from("otp_codes").insert({
      mobile: data.mobile,
      code_hash: auth.hashCode(data.mobile, code),
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    if (error) throw new Error("Could not send the code. Please try again.");

    const delivered = await auth.sendOtpSms(data.mobile, code);
    return {
      mobile: data.mobile,
      demoMode: !delivered,
      demoCode: delivered ? null : code,
    };
  });

export const verifyOtp = createServerFn({ method: "POST" })
  .inputValidator((data: { mobile: string; code: string }) => verifySchema.parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const auth = await import("./auth.server");

    const { data: rows } = await supabaseAdmin
      .from("otp_codes")
      .select("id, code_hash, expires_at, attempts, consumed_at")
      .eq("mobile", data.mobile)
      .is("consumed_at", null)
      .order("created_at", { ascending: false })
      .limit(1);

    const row = rows?.[0];
    if (!row) throw new Error("No active code. Please request a new one.");
    if (new Date(row.expires_at).getTime() < Date.now()) {
      throw new Error("This code has expired. Please request a new one.");
    }
    if (row.attempts >= 5) throw new Error("Too many wrong attempts. Please request a new code.");
    if (row.code_hash !== auth.hashCode(data.mobile, data.code)) {
      await supabaseAdmin
        .from("otp_codes")
        .update({ attempts: row.attempts + 1 })
        .eq("id", row.id);
      throw new Error("Incorrect code. Please check and try again.");
    }

    await supabaseAdmin
      .from("otp_codes")
      .update({ consumed_at: new Date().toISOString() })
      .eq("id", row.id);

    const email = auth.syntheticEmail(data.mobile);
    const created = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      phone_confirm: false,
      user_metadata: { mobile: data.mobile },
    });
    if (created.error && !/already/i.test(created.error.message)) {
      throw new Error("Could not sign you in. Please try again.");
    }

    const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
    const tokenHash = link.data?.properties?.hashed_token;
    const userId = link.data?.user?.id ?? created.data?.user?.id;
    if (link.error || !tokenHash || !userId) {
      throw new Error("Could not sign you in. Please try again.");
    }

    const role = auth.ADMIN_MOBILES.includes(data.mobile) ? "admin" : "member";
    await supabaseAdmin.from("user_roles").upsert(
      { user_id: userId, role },
      { onConflict: "user_id,role", ignoreDuplicates: true },
    );

    // Link an existing (or demo) family record to this login account.
    const { data: family } = await supabaseAdmin
      .from("families")
      .select("id, user_id")
      .eq("mobile", data.mobile)
      .maybeSingle();
    if (family && !family.user_id) {
      await supabaseAdmin.from("families").update({ user_id: userId }).eq("id", family.id);
    }

    return { tokenHash, isAdmin: role === "admin" };
  });

export const getDemoCredentials = createServerFn({ method: "GET" }).handler(async () => {
  const auth = await import("./auth.server");
  return {
    demoMode: auth.isDemoOtpMode(),
    adminMobile: auth.DEMO_ADMIN_MOBILE,
    familyMobile: auth.DEMO_FAMILY_MOBILE,
  };
});