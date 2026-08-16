import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const thaliNumber = z
  .string()
  .trim()
  .min(1, "Enter your thali number")
  .max(12)
  .transform((v) => v.replace(/\s+/g, "").toUpperCase());

const pin = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "PIN must be exactly 4 digits");

const mobile = z
  .string()
  .trim()
  .transform((v) => v.replace(/\D/g, "").slice(-10))
  .refine((v) => /^[6-9]\d{9}$/.test(v), { message: "Enter a valid 10-digit mobile number" });

const loginSchema = z.object({ thaliNumber, pin });

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Please enter the full name").max(80),
    mobile,
    area: z.string().trim().max(80).optional().default(""),
    thaliNumbers: z.array(thaliNumber).min(1, "Add at least one thali number").max(10),
    pin,
    confirmPin: pin,
  })
  .refine((d) => d.pin === d.confirmPin, { message: "Both PINs must match", path: ["confirmPin"] });

type AdminDb = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

async function issueSession(supabaseAdmin: AdminDb, familyId: string, mobileNumber: string) {
  const auth = await import("./auth.server");
  const email = auth.syntheticEmail(mobileNumber);

  const created = await supabaseAdmin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { mobile: mobileNumber },
  });
  if (created.error && !/already|registered|exists/i.test(created.error.message)) {
    throw new Error("Could not sign you in. Please try again.");
  }

  const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = link.data?.properties?.hashed_token;
  const userId = link.data?.user?.id ?? created.data?.user?.id;
  if (link.error || !tokenHash || !userId) throw new Error("Could not sign you in. Please try again.");

  const role = auth.ADMIN_MOBILES.includes(mobileNumber) ? "admin" : "member";
  await supabaseAdmin
    .from("user_roles")
    .upsert({ user_id: userId, role }, { onConflict: "user_id,role", ignoreDuplicates: true });

  await supabaseAdmin.from("families").update({ user_id: userId }).eq("id", familyId);

  return { tokenHash, isAdmin: role === "admin" };
}

export const signInWithPin = createServerFn({ method: "POST" })
  .inputValidator((data: { thaliNumber: string; pin: string }) => loginSchema.parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const auth = await import("./auth.server");

    const { data: thali } = await supabaseAdmin
      .from("thalis")
      .select("id, family_id")
      .eq("thali_number", data.thaliNumber)
      .maybeSingle();

    const generic = "Thali number or PIN is incorrect.";
    if (!thali) throw new Error(generic);

    const { data: family } = await supabaseAdmin
      .from("families")
      .select("id, mobile, pin_hash, is_disabled, failed_attempts, locked_until")
      .eq("id", thali.family_id)
      .maybeSingle();
    if (!family) throw new Error(generic);
    if (family.is_disabled) {
      throw new Error("This account has been disabled. Please contact the FMB committee.");
    }
    if (!family.pin_hash) {
      throw new Error("No PIN is set for this thali yet. Please register or contact the FMB committee.");
    }
    if (family.locked_until && new Date(family.locked_until).getTime() > Date.now()) {
      throw new Error("Too many wrong attempts. Please try again after some time.");
    }

    const ok = await auth.verifyPin(data.pin, family.pin_hash);
    if (!ok) {
      const attempts = (family.failed_attempts ?? 0) + 1;
      await supabaseAdmin
        .from("families")
        .update({
          failed_attempts: attempts,
          locked_until:
            attempts >= auth.MAX_FAILED_ATTEMPTS
              ? new Date(Date.now() + auth.LOCK_MINUTES * 60 * 1000).toISOString()
              : null,
        })
        .eq("id", family.id);
      throw new Error(
        attempts >= auth.MAX_FAILED_ATTEMPTS
          ? `Too many wrong attempts. Please try again after ${auth.LOCK_MINUTES} minutes.`
          : generic,
      );
    }

    await supabaseAdmin
      .from("families")
      .update({ failed_attempts: 0, locked_until: null })
      .eq("id", family.id);

    return issueSession(supabaseAdmin, family.id, family.mobile);
  });

export const registerWithPin = createServerFn({ method: "POST" })
  .inputValidator(
    (data: {
      fullName: string;
      mobile: string;
      area?: string;
      thaliNumbers: string[];
      pin: string;
      confirmPin: string;
    }) => registerSchema.parse(data),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const auth = await import("./auth.server");

    const numbers = Array.from(new Set(data.thaliNumbers));

    const { data: existingFamily } = await supabaseAdmin
      .from("families")
      .select("id, pin_hash")
      .eq("mobile", data.mobile)
      .maybeSingle();

    if (existingFamily?.pin_hash) {
      throw new Error("This mobile number is already registered. Please sign in with your thali number and PIN.");
    }

    const { data: takenThalis } = await supabaseAdmin
      .from("thalis")
      .select("thali_number, family_id")
      .in("thali_number", numbers);

    const clash = (takenThalis ?? []).find((t) => t.family_id !== existingFamily?.id);
    if (clash) {
      throw new Error(
        `Thali number ${clash.thali_number} is already registered. Please contact the FMB committee.`,
      );
    }

    const pinHash = await auth.hashPin(data.pin);
    let familyId = existingFamily?.id;

    if (familyId) {
      const { error } = await supabaseAdmin
        .from("families")
        .update({
          full_name: data.fullName,
          area: data.area || null,
          pin_hash: pinHash,
          pin_updated_at: new Date().toISOString(),
          is_disabled: false,
          failed_attempts: 0,
          locked_until: null,
        })
        .eq("id", familyId);
      if (error) throw new Error("Could not complete registration. Please try again.");
    } else {
      const { data: inserted, error } = await supabaseAdmin
        .from("families")
        .insert({
          full_name: data.fullName,
          mobile: data.mobile,
          area: data.area || null,
          pin_hash: pinHash,
          pin_updated_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (error || !inserted) throw new Error("Could not complete registration. Please try again.");
      familyId = inserted.id;
    }

    for (const number of numbers) {
      if ((takenThalis ?? []).some((t) => t.thali_number === number)) continue;
      const { error } = await supabaseAdmin
        .from("thalis")
        .insert({ family_id: familyId, thali_number: number });
      if (error) throw new Error(`Thali number ${number} could not be added.`);
    }

    return issueSession(supabaseAdmin, familyId, data.mobile);
  });
