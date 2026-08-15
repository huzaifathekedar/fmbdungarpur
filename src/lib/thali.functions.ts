import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter the full name").max(80),
  area: z.string().trim().max(80).optional().default(""),
  thaliNumbers: z
    .array(z.string().trim().min(1).max(12))
    .min(1, "Add at least one thali number")
    .max(10, "You can add up to 10 thali numbers"),
});

const saveSchema = z.object({
  entries: z
    .array(z.object({ thaliId: z.string().uuid(), required: z.boolean() }))
    .min(1)
    .max(20),
});

export const getMyDay = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const h = await import("./thali.server");
    const { supabase, userId, claims } = context;
    const date = h.istTodayServer();

    const { data: family } = await supabase
      .from("families")
      .select("id, full_name, mobile, area, is_demo")
      .eq("user_id", userId)
      .maybeSingle();

    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    const setting = await h.loadDaySetting(supabase, date);

    if (!family) {
      return {
        registered: false as const,
        mobile: h.mobileFromClaims(claims),
        isAdmin: Boolean(isAdmin),
        date,
        setting,
        thalis: [],
        locked: true,
        lockReason: null as string | null,
      };
    }

    const { data: thalis } = await supabase
      .from("thalis")
      .select("id, thali_number, label, is_active")
      .eq("family_id", family.id)
      .eq("is_active", true)
      .order("thali_number");

    const ids = (thalis ?? []).map((t) => t.id);
    const { data: responses } = ids.length
      ? await supabase
          .from("daily_responses")
          .select("thali_id, required, updated_at")
          .eq("response_date", date)
          .in("thali_id", ids)
      : { data: [] };

    const state = h.cutoffState(setting, date);
    return {
      registered: true as const,
      mobile: family.mobile,
      isAdmin: Boolean(isAdmin),
      date,
      setting,
      family,
      locked: state.locked,
      lockReason: state.reason,
      thalis: (thalis ?? []).map((t) => {
        const r = (responses ?? []).find((x) => x.thali_id === t.id);
        return {
          ...t,
          required: r ? r.required : null,
          updatedAt: r?.updated_at ?? null,
        };
      }),
    };
  });

export const registerFamily = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { fullName: string; area?: string; thaliNumbers: string[] }) =>
    registerSchema.parse(data),
  )
  .handler(async ({ data, context }) => {
    const h = await import("./thali.server");
    const { supabase, userId, claims } = context;
    const mobile = h.mobileFromClaims(claims);
    if (!mobile) throw new Error("Your account is missing a mobile number.");

    const { data: existing } = await supabase
      .from("families")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle();

    let familyId = existing?.id;
    if (!familyId) {
      const { data: inserted, error } = await supabase
        .from("families")
        .insert({ user_id: userId, full_name: data.fullName, mobile, area: data.area || null })
        .select("id")
        .single();
      if (error) throw new Error("Could not save your details. This mobile may already be registered.");
      familyId = inserted.id;
    } else {
      await supabase
        .from("families")
        .update({ full_name: data.fullName, area: data.area || null })
        .eq("id", familyId);
    }

    const unique = Array.from(new Set(data.thaliNumbers.map((n) => n.trim()).filter(Boolean)));
    for (const number of unique) {
      const { error } = await supabase
        .from("thalis")
        .insert({ family_id: familyId, thali_number: number });
      if (error && !/duplicate key/i.test(error.message)) {
        throw new Error(`Thali number ${number} could not be added.`);
      }
      if (error) throw new Error(`Thali number ${number} is already registered to another family.`);
    }

    return { ok: true, familyId };
  });

export const saveMyResponses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { entries: { thaliId: string; required: boolean }[] }) => saveSchema.parse(data))
  .handler(async ({ data, context }) => {
    const h = await import("./thali.server");
    const { supabase, userId } = context;
    const date = h.istTodayServer();
    const setting = await h.loadDaySetting(supabase, date);
    const state = h.cutoffState(setting, date);
    if (state.locked) {
      throw new Error(
        state.reason === "inactive"
          ? "Thali service is marked inactive for today."
          : "The cut-off time for today has passed. Please contact the committee.",
      );
    }

    const rows = data.entries.map((e) => ({
      response_date: date,
      thali_id: e.thaliId,
      required: e.required,
      updated_by: userId,
      source: "user",
    }));

    const { error } = await supabase
      .from("daily_responses")
      .upsert(rows, { onConflict: "response_date,thali_id" });
    if (error) throw new Error("Could not save your response. Please try again.");
    return { ok: true, savedAt: new Date().toISOString(), count: rows.length };
  });

export const getMyHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const h = await import("./thali.server");
    const { supabase, userId } = context;
    const from = new Date(Date.now() + h.IST_OFFSET_MS - 13 * 86400000).toISOString().slice(0, 10);

    const { data: family } = await supabase
      .from("families")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle();
    if (!family) return { days: [], thalis: [] };

    const { data: thalis } = await supabase
      .from("thalis")
      .select("id, thali_number")
      .eq("family_id", family.id)
      .order("thali_number");

    const ids = (thalis ?? []).map((t) => t.id);
    if (!ids.length) return { days: [], thalis: [] };

    const { data: responses } = await supabase
      .from("daily_responses")
      .select("response_date, thali_id, required, updated_at")
      .in("thali_id", ids)
      .gte("response_date", from)
      .order("response_date", { ascending: false });

    const { data: settings } = await supabase
      .from("daily_settings")
      .select("menu_date, meal_name")
      .gte("menu_date", from)
      .order("menu_date", { ascending: false });

    const dates = Array.from(new Set((responses ?? []).map((r) => r.response_date))).sort().reverse();
    return {
      thalis: thalis ?? [],
      days: dates.map((date) => ({
        date,
        meal: (settings ?? []).find((s) => s.menu_date === date)?.meal_name ?? null,
        entries: (responses ?? [])
          .filter((r) => r.response_date === date)
          .map((r) => ({
            thaliId: r.thali_id,
            thaliNumber: (thalis ?? []).find((t) => t.id === r.thali_id)?.thali_number ?? "",
            required: r.required,
            updatedAt: r.updated_at,
          })),
      })),
    };
  });