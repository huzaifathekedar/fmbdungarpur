import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, ChefHat, Clock, Loader2, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";

import { PageShell } from "@/components/brand";
import { ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { getMyDay, saveMyResponses } from "@/lib/thali.functions";
import { formatLongDate, formatStamp, formatTime12 } from "@/lib/time";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/today")({
  head: () => ({
    meta: [
      { title: "Today's Thali · FMB Dungarpur" },
      {
        name: "description",
        content:
          "Mark whether your family's Faizul Mawaid il Burhaniyah thali is required today, before the committee cut-off time.",
      },
      { property: "og:title", content: "Today's Thali · FMB Dungarpur" },
      {
        property: "og:description",
        content: "Daily yes or no thali confirmation for registered FMB families in Dungarpur.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TodayPage,
});

function TodayPage() {
  const fetchDay = useServerFn(getMyDay);
  const save = useServerFn(saveMyResponses);
  const queryClient = useQueryClient();

  const query = useQuery({ queryKey: ["my-day"], queryFn: () => fetchDay() });
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  const day = query.data;

  useEffect(() => {
    if (!day?.registered) return;
    const next: Record<string, boolean> = {};
    for (const t of day.thalis) if (t.required !== null) next[t.id] = t.required;
    setDraft(next);
  }, [day]);

  const mutation = useMutation({
    mutationFn: (entries: { thaliId: string; required: boolean }[]) => save({ data: { entries } }),
    onSuccess: async () => {
      toast.success("Your response has been saved");
      await queryClient.invalidateQueries({ queryKey: ["my-day"] });
      await queryClient.invalidateQueries({ queryKey: ["my-history"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });

  const allAnswered = useMemo(
    () => Boolean(day?.registered) && (day?.thalis ?? []).every((t) => draft[t.id] !== undefined),
    [day, draft],
  );
  const submitted = Boolean(day?.registered) && (day?.thalis ?? []).every((t) => t.required !== null);
  const dirty = useMemo(
    () => (day?.thalis ?? []).some((t) => draft[t.id] !== undefined && draft[t.id] !== t.required),
    [day, draft],
  );

  if (query.isLoading) {
    return (
      <PageShell>
        <LoadingState label="Loading today's thali…" />
      </PageShell>
    );
  }
  if (query.isError || !day) {
    return (
      <PageShell>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </PageShell>
    );
  }

  if (!day.registered) {
    return (
      <PageShell isAdmin={day.isAdmin}>
        <div className="surface-card mx-auto w-full max-w-xl p-6 text-center sm:p-8">
          <h1 className="font-display text-2xl text-foreground">No thali linked to this account</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account is not linked to any thali number yet. Please contact the FMB committee to have your
            thali numbers added.
          </p>
        </div>
      </PageShell>
    );
  }

  const cutoff = day.setting?.cutoff_time ?? "11:00";

  return (
    <PageShell isAdmin={day.isAdmin}>
      <section className="gradient-emerald relative overflow-hidden rounded-2xl text-primary-foreground shadow-[var(--shadow-lifted)]">
        <div className="pattern-lattice p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.2em] text-gold">
            <CalendarDays className="size-4" />
            {formatLongDate(day.date)}
          </div>
          <h1 className="mt-3 font-display text-2xl leading-snug sm:text-3xl">
            {day.setting?.meal_name || "Today's menu will be announced shortly"}
          </h1>
          {day.setting?.notes ? (
            <p className="mt-2 max-w-2xl text-sm text-primary-foreground/80">{day.setting.notes}</p>
          ) : null}
          <div className="rule-gold mt-5 w-20" />
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-primary-foreground/85">
            <span className="inline-flex items-center gap-2">
              <ChefHat className="size-4 text-gold" /> {day.family?.full_name}
            </span>
            <span className="inline-flex items-center gap-2">
              <Clock className="size-4 text-gold" /> Cut-off {formatTime12(cutoff)} IST
            </span>
          </div>
        </div>
      </section>

      {day.locked ? (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
          <p className="text-foreground">
            {day.lockReason === "inactive"
              ? "Thali service is marked inactive for today by the committee."
              : `The cut-off time (${formatTime12(cutoff)}) has passed. Your saved response stands. For urgent changes please contact the committee.`}
          </p>
        </div>
      ) : null}

      {submitted && !dirty ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-success/35 bg-success/10 p-4">
          <span className="grid size-9 place-items-center rounded-full bg-success text-success-foreground">
            <Check className="size-5" />
          </span>
          <div>
            <p className="font-medium text-foreground">Today's response is recorded</p>
            <p className="text-sm text-muted-foreground">
              Last updated {formatStamp(day.thalis.find((t) => t.updatedAt)?.updatedAt)}
              {day.locked ? "" : " · you can still change it before the cut-off"}
            </p>
          </div>
        </div>
      ) : null}

      <h2 className="mt-8 font-display text-xl text-foreground">Is the thali required today?</h2>
      <p className="text-sm text-muted-foreground">Choose for each of your registered thalis.</p>

      <div className="mt-4 space-y-3">
        {day.thalis.map((thali) => {
          const value = draft[thali.id];
          return (
            <div key={thali.id} className="surface-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-xl text-foreground">Thali #{thali.thali_number}</p>
                  <p className="text-sm text-muted-foreground">
                    {thali.label ?? day.family?.full_name}
                    {thali.updatedAt ? ` · updated ${formatStamp(thali.updatedAt)}` : ""}
                  </p>
                </div>
                {thali.required !== null ? (
                  <Badge
                    className={cn(
                      "border-transparent",
                      thali.required ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground",
                    )}
                  >
                    Saved: {thali.required ? "Required" : "Not required"}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="border-warning/50 text-warning">
                    No response yet
                  </Badge>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={day.locked}
                  onClick={() => setDraft((p) => ({ ...p, [thali.id]: true }))}
                  className={cn(
                    "flex h-16 items-center justify-center gap-2 rounded-xl border-2 text-base font-semibold transition-all disabled:opacity-55",
                    value === true
                      ? "border-success bg-success text-success-foreground shadow-[var(--shadow-soft)]"
                      : "border-border bg-card text-foreground hover:border-success/60",
                  )}
                >
                  <Check className="size-5" /> Yes, required
                </button>
                <button
                  type="button"
                  disabled={day.locked}
                  onClick={() => setDraft((p) => ({ ...p, [thali.id]: false }))}
                  className={cn(
                    "flex h-16 items-center justify-center gap-2 rounded-xl border-2 text-base font-semibold transition-all disabled:opacity-55",
                    value === false
                      ? "border-destructive bg-destructive text-destructive-foreground shadow-[var(--shadow-soft)]"
                      : "border-border bg-card text-foreground hover:border-destructive/60",
                  )}
                >
                  <X className="size-5" /> No, not today
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="sticky bottom-0 mt-6 -mx-4 border-t border-border bg-background/95 px-4 py-4 backdrop-blur sm:-mx-6 sm:px-6">
        <Button
          size="lg"
          className="h-14 w-full text-base"
          disabled={day.locked || !allAnswered || mutation.isPending || !dirty}
          onClick={() => setConfirmOpen(true)}
        >
          {mutation.isPending ? <Loader2 className="size-5 animate-spin" /> : null}
          {submitted ? "Update today's response" : "Confirm and save"}
        </Button>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          <Link to="/history" className="underline underline-offset-4">
            View my recent days
          </Link>
        </p>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Confirm today's thali</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>{formatLongDate(day.date)}</p>
                <ul className="space-y-1">
                  {day.thalis.map((t) => (
                    <li key={t.id} className="flex items-center justify-between rounded-md bg-muted px-3 py-2">
                      <span className="font-medium text-foreground">Thali #{t.thali_number}</span>
                      <span className={draft[t.id] ? "font-semibold text-success" : "font-semibold text-destructive"}>
                        {draft[t.id] ? "Required" : "Not required"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Go back</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                mutation.mutate(
                  day.thalis.map((t) => ({ thaliId: t.id, required: Boolean(draft[t.id]) })),
                )
              }
            >
              Yes, save it
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}