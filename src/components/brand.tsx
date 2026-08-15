import { Link } from "@tanstack/react-router";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Menu } from "lucide-react";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-xl border border-gold/40 bg-primary/5",
        className,
      )}
    >
      <span className="relative block size-5 rotate-45 rounded-[3px] border-2 border-gold">
        <span className="absolute inset-1 rounded-[1px] bg-gold/50" />
      </span>
    </span>
  );
}

export function BrandLockup({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <BrandMark className="size-10 sm:size-11" />
      <div className="min-w-0 leading-tight">
        <p
          className={cn(
            "truncate font-display tracking-wide text-primary-foreground",
            compact ? "text-base" : "text-base sm:text-xl",
          )}
        >
          <span className="sm:hidden">FMB Thali</span>
          <span className="hidden sm:inline">Faizul Mawaid il Burhaniyah</span>
        </p>
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Daily Thali Management</p>
      </div>
    </div>
  );
}

const navLinkClass =
  "rounded-lg px-3 py-2 text-sm font-medium text-primary-foreground/75 transition-colors hover:bg-white/10 hover:text-primary-foreground";

export function AppHeader({ isAdmin }: { isAdmin?: boolean | undefined }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const links = (
    <>
      <Link to="/today" className={navLinkClass} activeProps={{ className: "bg-white/12 text-primary-foreground" }}>
        Today
      </Link>
      <Link to="/history" className={navLinkClass} activeProps={{ className: "bg-white/12 text-primary-foreground" }}>
        My history
      </Link>
      {isAdmin ? (
        <Link
          to="/admin"
          className={navLinkClass}
          activeProps={{ className: "bg-white/12 text-primary-foreground" }}
        >
          Committee
        </Link>
      ) : null}
    </>
  );

  return (
    <header className="gradient-emerald sticky top-0 z-40 border-b border-white/10 print:hidden">
      <div className="pattern-lattice">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/today" className="min-w-0">
            <BrandLockup />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {links}
            <Button variant="ghost" size="sm" onClick={signOut} className="ml-1 text-primary-foreground/80 hover:bg-white/10 hover:text-primary-foreground">
              <LogOut className="size-4" /> Sign out
            </Button>
          </nav>
          <Button
            variant="ghost"
            size="icon"
            className="text-primary-foreground hover:bg-white/10 md:hidden"
            aria-label="Open menu"
            onClick={() => setOpen((v) => !v)}
          >
            <Menu className="size-5" />
          </Button>
        </div>
        {open ? (
          <div className="flex flex-col gap-1 border-t border-white/10 px-4 pb-4 pt-2 md:hidden">
            {links}
            <Button
              variant="ghost"
              onClick={signOut}
              className="justify-start text-primary-foreground/80 hover:bg-white/10 hover:text-primary-foreground"
            >
              <LogOut className="size-4" /> Sign out
            </Button>
          </div>
        ) : null}
      </div>
    </header>
  );
}

export function PageShell({
  children,
  isAdmin,
}: {
  children: React.ReactNode;
  isAdmin?: boolean | undefined;
}) {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader isAdmin={isAdmin} />
      <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 sm:px-6">{children}</main>
      <footer className="border-t border-border/70 py-6 text-center text-xs text-muted-foreground print:hidden">
        Anjuman-e-Burhani, Dungarpur (Rajasthan) · Timings shown in IST
      </footer>
    </div>
  );
}