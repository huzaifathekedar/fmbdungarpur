import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CalendarCheck, ClipboardList, ShieldCheck, Smartphone } from "lucide-react";

import { BrandLockup } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { formatLongDate, istToday } from "@/lib/time";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FMB Daily Thali · Dungarpur Jamaat" },
      {
        name: "description",
        content:
          "Daily Faizul Mawaid il Burhaniyah thali management for the Dawoodi Bohra jamaat of Dungarpur — mark yes or no in seconds and help the committee cook the right count.",
      },
      { property: "og:title", content: "FMB Daily Thali · Dungarpur Jamaat" },
      {
        property: "og:description",
        content:
          "Confirm your family's daily thali before the cut-off. Accurate counts, less waste, one tap.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const points = [
  {
    icon: Smartphone,
    title: "Mobile number sign-in",
    body: "No passwords. Sign in with your registered mobile number and a one-time code.",
  },
  {
    icon: CalendarCheck,
    title: "One tap every day",
    body: "Mark each of your thalis as required or not required before the daily cut-off time.",
  },
  {
    icon: ClipboardList,
    title: "Live count for the committee",
    body: "Thali-wise totals, menu notes and printable lists so the degh is never over or under.",
  },
  {
    icon: ShieldCheck,
    title: "Private and secure",
    body: "Each family sees only their own thalis. Committee access is role protected.",
  },
];

function Landing() {
  const navigate = useNavigate();
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <header className="gradient-emerald text-primary-foreground">
        <div className="pattern-lattice">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
            <BrandLockup />
            <Button
              variant="secondary"
              onClick={() => navigate({ to: signedIn ? "/today" : "/auth" })}
            >
              {signedIn ? "Open my thali" : "Sign in"}
            </Button>
          </div>

          <div className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pb-24 sm:pt-16">
            <p className="text-xs uppercase tracking-[0.28em] text-gold">
              Dungarpur · Rajasthan · {formatLongDate(istToday())}
            </p>
            <h1 className="mt-4 max-w-3xl font-display text-3xl leading-tight sm:text-5xl">
              Faizul Mawaid il Burhaniyah daily thali, managed simply.
            </h1>
            <p className="mt-4 max-w-2xl text-base text-primary-foreground/85 sm:text-lg">
              Every family confirms their thali with a single tap. The committee sees an exact,
              thali-wise count long before cooking begins — less waste, more barakat.
            </p>
            <div className="rule-gold mt-8 w-24" />
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" variant="secondary" className="h-13 px-7 text-base" asChild>
                <Link to={signedIn ? "/today" : "/auth"}>
                  {signedIn ? "Go to today's thali" : "Sign in with mobile number"}
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <h2 className="font-display text-2xl text-foreground sm:text-3xl">
          Built for the jamaat, not for paperwork
        </h2>
        <div className="rule-gold mt-4 w-16" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {points.map((p) => (
            <div key={p.title} className="surface-card p-6">
              <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
                <p.icon className="size-5" />
              </span>
              <h3 className="mt-4 font-display text-lg text-foreground">{p.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
            </div>
          ))}
        </div>
      </main>

      <footer className="border-t border-border bg-muted/40">
        <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted-foreground sm:px-6">
          FMB Daily Thali · Dungarpur Jamaat · All times shown in IST (Asia/Kolkata).
        </div>
      </footer>
    </div>
  );
}
