import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type Db = SupabaseClient<Database>;

export function mobileFromClaims(claims: unknown): string {
  const email = (claims as { email?: string } | null)?.email ?? "";
  const match = /^m(\d{10})@/.exec(email);
  return match?.[1] ?? "";
}

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function istTodayServer(): string {
  return new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function istMinutesServer(): number {
  const d = new Date(Date.now() + IST_OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function minutesFromTime(time: string): number {
  const [h = "0", m = "0"] = time.split(":");
  return Number(h) * 60 + Number(m);
}

export async function assertAdmin(supabase: Db, userId: string): Promise<void> {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error || !data) throw new Error("Forbidden: committee access only");
}

export async function loadDaySetting(supabase: Db, date: string) {
  const { data } = await supabase
    .from("daily_settings")
    .select("menu_date, meal_name, notes, cutoff_time, is_active, updated_at")
    .eq("menu_date", date)
    .maybeSingle();
  return data;
}

export function cutoffState(setting: { cutoff_time: string; is_active: boolean } | null, date: string) {
  const today = istTodayServer();
  if (date !== today) return { locked: true, reason: "past" as const };
  if (setting && !setting.is_active) return { locked: true, reason: "inactive" as const };
  const cutoff = minutesFromTime(setting?.cutoff_time ?? "11:00");
  if (istMinutesServer() >= cutoff) return { locked: true, reason: "cutoff" as const };
  return { locked: false, reason: null };
}