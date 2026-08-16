import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const dateSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const settingSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealName: z.string().trim().max(200),
  notes: z.string().trim().max(500).optional().default(""),
  cutoffTime: z.string().regex(/^\d{2}:\d{2}$/),
  isActive: z.boolean(),
});

const familySchema = z.object({
  familyId: z.string().uuid().optional(),
  fullName: z.string().trim().min(2).max(80),
  mobile: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, "").slice(-10))
    .refine((v) => /^[6-9]\d{9}$/.test(v), { message: "Enter a valid 10-digit mobile number" }),
  area: z.string().trim().max(80).optional().default(""),
  thaliNumbers: z.array(z.string().trim().min(1).max(12)).max(10),
});

export const getAdminDay = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { date?: string }) => dateSchema.parse(data ?? {}))
  .handler(async ({ data, context }) => {
    const h = await import("../lib/thali.server");
    const { supabase, userId } = context;
    await h.assertAdmin(supabase, userId);
    const date = data.date ?? h.istTodayServer();

    const setting = await h.loadDaySetting(supabase, date);
    const { data: thalis } = await supabase
      .from("thalis")
      .select("id, thali_number, label, is_active, family_id, families(id, full_name, mobile, area, is_demo)")
      .eq("is_active", true)
      .order("thali_number");

    const { data: responses } = await supabase
      .from("daily_responses")
      .select("thali_id, required, updated_at")
      .eq("response_date", date);

    const rows = (thalis ?? []).map((t) => {
      const r = (responses ?? []).find((x) => x.thali_id === t.id);
      const fam = t.families as unknown as {
        full_name: string;
        mobile: string;
        area: string | null;
        is_demo: boolean;
      } | null;
      return {
        thaliId: t.id,
        thaliNumber: t.thali_number,
        label: t.label,
        familyName: fam?.full_name ?? "—",
        mobile: fam?.mobile ?? "—",
        area: fam?.area ?? null,
        isDemo: fam?.is_demo ?? false,
        status: r ? (r.required ? "yes" : "no") : "none",
        updatedAt: r?.updated_at ?? null,
      };
    });

    return {
      date,
      setting,
      today: h.istTodayServer(),
      rows,
      totals: {
        registered: rows.length,
        required: rows.filter((r) => r.status === "yes").length,
        notRequired: rows.filter((r) => r.status === "no").length,
        noResponse: rows.filter((r) => r.status === "none").length,
      },
    };
  });

export const saveDaySetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (data: { date: string; mealName: string; notes?: string; cutoffTime: string; isActive: boolean }) =>
      settingSchema.parse(data),
  )
  .handler(async ({ data, context }) => {
    const h = await import("../lib/thali.server");
    const { supabase, userId } = context;
    await h.assertAdmin(supabase, userId);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("daily_settings").upsert(
      {
        menu_date: data.date,
        meal_name: data.mealName,
        notes: data.notes || null,
        cutoff_time: data.cutoffTime,
        is_active: data.isActive,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "menu_date" },
    );
    if (error) throw new Error("Could not save the day settings.");
    return { ok: true };
  });

export const getAdminHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const h = await import("../lib/thali.server");
    const { supabase, userId } = context;
    await h.assertAdmin(supabase, userId);
    const from = new Date(Date.now() + h.IST_OFFSET_MS - 29 * 86400000).toISOString().slice(0, 10);

    const { data: responses } = await supabase
      .from("daily_responses")
      .select("response_date, required")
      .gte("response_date", from);
    const { data: settings } = await supabase
      .from("daily_settings")
      .select("menu_date, meal_name, cutoff_time, is_active")
      .gte("menu_date", from);
    const { count: totalThalis } = await supabase
      .from("thalis")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true);

    const dates = Array.from(
      new Set([
        ...(responses ?? []).map((r) => r.response_date),
        ...(settings ?? []).map((s) => s.menu_date),
      ]),
    )
      .sort()
      .reverse();

    return {
      totalThalis: totalThalis ?? 0,
      days: dates.map((date) => {
        const dayRows = (responses ?? []).filter((r) => r.response_date === date);
        const required = dayRows.filter((r) => r.required).length;
        const notRequired = dayRows.length - required;
        return {
          date,
          meal: (settings ?? []).find((s) => s.menu_date === date)?.meal_name ?? null,
          required,
          notRequired,
          noResponse: Math.max((totalThalis ?? 0) - dayRows.length, 0),
        };
      }),
    };
  });

export const getAdminFamilies = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const h = await import("../lib/thali.server");
    const { supabase, userId } = context;
    await h.assertAdmin(supabase, userId);

    const { data } = await supabase
      .from("families")
      .select(
        "id, full_name, mobile, area, is_demo, user_id, created_at, is_disabled, pin_updated_at, locked_until, thalis(id, thali_number, is_active)",
      )
      .order("full_name");
    const { data: roles } = await supabase.from("user_roles").select("user_id, role").eq("role", "admin");
    const adminIds = new Set((roles ?? []).map((r) => r.user_id));
    return {
      families: (data ?? []).map((f) => ({ ...f, is_admin: !!f.user_id && adminIds.has(f.user_id) })),
    };
  });

export const setFamilyAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { familyId: string; isAdmin: boolean }) =>
    z.object({ familyId: z.string().uuid(), isAdmin: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const h = await import("../lib/thali.server");
    const { supabase, userId } = context;
    await h.assertAdmin(supabase, userId);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: fam } = await supabaseAdmin
      .from("families")
      .select("user_id")
      .eq("id", data.familyId)
      .maybeSingle();
    if (!fam?.user_id) throw new Error("This family has not registered a login yet.");
    if (fam.user_id === userId && !data.isAdmin) {
      throw new Error("You cannot remove your own committee access.");
    }

    if (data.isAdmin) {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: fam.user_id, role: "admin" }, { onConflict: "user_id,role" });
      if (error) throw new Error("Could not grant committee access.");
    } else {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", fam.user_id)
        .eq("role", "admin");
      if (error) throw new Error("Could not remove committee access.");
    }
    return { ok: true };
  });

export const resetFamilyPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { familyId: string; newPin: string }) =>
    z
      .object({
        familyId: z.string().uuid(),
        newPin: z.string().trim().regex(/^\d{4}$/, "PIN must be exactly 4 digits"),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const h = await import("../lib/thali.server");
    const { supabase, userId } = context;
    await h.assertAdmin(supabase, userId);

    const auth = await import("../lib/auth.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("families")
      .update({
        pin_hash: await auth.hashPin(data.newPin),
        pin_updated_at: new Date().toISOString(),
        failed_attempts: 0,
        locked_until: null,
      })
      .eq("id", data.familyId);
    if (error) throw new Error("Could not reset the PIN.");
    return { ok: true };
  });

export const setFamilyDisabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { familyId: string; disabled: boolean }) =>
    z.object({ familyId: z.string().uuid(), disabled: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const h = await import("../lib/thali.server");
    const { supabase, userId } = context;
    await h.assertAdmin(supabase, userId);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("families")
      .update({ is_disabled: data.disabled, failed_attempts: 0, locked_until: null })
      .eq("id", data.familyId);
    if (error) throw new Error("Could not update this account.");
    return { ok: true };
  });

export const saveFamily = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (data: {
      familyId?: string;
      fullName: string;
      mobile: string;
      area?: string;
      thaliNumbers: string[];
    }) => familySchema.parse(data),
  )
  .handler(async ({ data, context }) => {
    const h = await import("../lib/thali.server");
    const { supabase, userId } = context;
    await h.assertAdmin(supabase, userId);

    let familyId = data.familyId;
    if (familyId) {
      const { error } = await supabase
        .from("families")
        .update({ full_name: data.fullName, mobile: data.mobile, area: data.area || null })
        .eq("id", familyId);
      if (error) throw new Error("Could not update this family. The mobile number may already exist.");
    } else {
      const { data: inserted, error } = await supabase
        .from("families")
        .insert({ full_name: data.fullName, mobile: data.mobile, area: data.area || null })
        .select("id")
        .single();
      if (error) throw new Error("Could not add this family. The mobile number may already exist.");
      familyId = inserted.id;
    }

    const { data: current } = await supabase
      .from("thalis")
      .select("id, thali_number")
      .eq("family_id", familyId);
    const wanted = Array.from(new Set(data.thaliNumbers.map((n) => n.trim()).filter(Boolean)));

    for (const row of current ?? []) {
      if (!wanted.includes(row.thali_number)) {
        await supabase.from("thalis").delete().eq("id", row.id);
      }
    }
    for (const number of wanted) {
      if ((current ?? []).some((c) => c.thali_number === number)) continue;
      const { error } = await supabase.from("thalis").insert({ family_id: familyId, thali_number: number });
      if (error) throw new Error(`Thali number ${number} is already registered elsewhere.`);
    }

    return { ok: true, familyId };
  });

export const deleteFamily = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { familyId: string }) => z.object({ familyId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const h = await import("../lib/thali.server");
    const { supabase, userId } = context;
    await h.assertAdmin(supabase, userId);
    const { error } = await supabase.from("families").delete().eq("id", data.familyId);
    if (error) throw new Error("Could not remove this family.");
    return { ok: true };
  });

export const setThaliResponse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { date: string; thaliId: string; required: boolean | null }) =>
    z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        thaliId: z.string().uuid(),
        required: z.boolean().nullable(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const h = await import("../lib/thali.server");
    const { supabase, userId } = context;
    await h.assertAdmin(supabase, userId);

    if (data.required === null) {
      await supabase
        .from("daily_responses")
        .delete()
        .eq("response_date", data.date)
        .eq("thali_id", data.thaliId);
      return { ok: true };
    }
    const { error } = await supabase.from("daily_responses").upsert(
      {
        response_date: data.date,
        thali_id: data.thaliId,
        required: data.required,
        updated_by: userId,
        source: "committee",
      },
      { onConflict: "response_date,thali_id" },
    );
    if (error) throw new Error("Could not update this thali.");
    return { ok: true };
  });