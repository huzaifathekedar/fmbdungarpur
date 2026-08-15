import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Check, X } from "lucide-react";

import { PageShell } from "@/components/brand";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { getMyDay, getMyHistory } from "@/lib/thali.functions";
import { formatLongDate, formatStamp } from "@/lib/time";

export const Route = createFileRoute("/_authenticated/history")({
  head: () => ({
    meta: [
      { title: "My Thali History · FMB Dungarpur" },
      {
        name: "description",
        content: "Review your family's recent daily thali responses and menus for the last two weeks.",
      },
      { property: "og:title", content: "My Thali History · FMB Dungarpur" },
      {
        property: "og:description",
        content: "A day-by-day record of your family's FMB thali confirmations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HistoryPage,
});

function HistoryPage() {
  const fetchHistory = useServerFn(getMyHistory);
  const fetchDay = useServerFn(getMyDay);
  const day = useQuery({ queryKey: ["my-day"], queryFn: () => fetchDay() });
  const query = useQuery({ queryKey: ["my-history"], queryFn: () => fetchHistory() });

  return (
    <PageShell isAdmin={day.data?.isAdmin ?? false}>
      <h1 className="font-display text-2xl text-foreground">My recent days</h1>
      <p className="text-sm text-muted-foreground">Last 14 days of thali responses for your family.</p>
      <div className="rule-gold mt-4 w-16" />

      <div className="mt-6">
        {query.isLoading ? (
          <LoadingState label="Loading your history…" />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : !query.data?.days.length ? (
          <EmptyState
            title="No responses yet"
            description="Once you mark today's thali, your daily record will appear here."
          />
        ) : (
          <ol className="space-y-3">
            {query.data.days.map((d) => (
              <li key={d.date} className="surface-card p-4 sm:p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-display text-lg text-foreground">{formatLongDate(d.date)}</p>
                  <p className="text-xs text-muted-foreground">
                    Updated {formatStamp(d.entries[0]?.updatedAt)}
                  </p>
                </div>
                {d.meal ? <p className="mt-1 text-sm text-muted-foreground">{d.meal}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  {d.entries.map((e) => (
                    <span
                      key={e.thaliId}
                      className={
                        e.required
                          ? "inline-flex items-center gap-1.5 rounded-full bg-success/12 px-3 py-1.5 text-sm font-medium text-success"
                          : "inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-sm font-medium text-muted-foreground"
                      }
                    >
                      {e.required ? <Check className="size-4" /> : <X className="size-4" />}
                      Thali #{e.thaliNumber}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </PageShell>
  );
}