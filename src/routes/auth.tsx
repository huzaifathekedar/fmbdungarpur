import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { BrandLockup } from "@/components/brand";
import { SignInCard } from "@/components/sign-in-card";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign in · FMB Daily Thali · Dungarpur" },
      {
        name: "description",
        content:
          "Sign in with your thali number and 4-digit PIN to confirm today's Faizul Mawaid il Burhaniyah thali for your family in Dungarpur.",
      },
      { property: "og:title", content: "Sign in · FMB Daily Thali Management" },
      {
        property: "og:description",
        content: "Thali number and PIN sign-in for registered FMB thali families of Dungarpur.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/today", replace: true });
    });
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-emerald">
        <div className="pattern-lattice">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
            <BrandLockup />
            <Link to="/" className="text-sm text-primary-foreground/80 hover:text-primary-foreground">
              About
            </Link>
          </div>
        </div>
      </div>
      <div className="mx-auto flex max-w-6xl justify-center px-4 py-10 sm:px-6 sm:py-16">
        <SignInCard />
      </div>
    </div>
  );
}