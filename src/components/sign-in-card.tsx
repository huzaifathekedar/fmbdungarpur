import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Loader2, ShieldCheck, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { supabase } from "@/integrations/supabase/client";
import { getDemoCredentials, requestOtp, verifyOtp } from "@/lib/auth.functions";
import { normalizeMobile } from "@/lib/time";

export function SignInCard() {
  const navigate = useNavigate();
  const askOtp = useServerFn(requestOtp);
  const confirmOtp = useServerFn(verifyOtp);

  const [step, setStep] = useState<"mobile" | "code">("mobile");
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const demo = useQuery({ queryKey: ["demo-credentials"], queryFn: () => getDemoCredentials() });

  async function handleRequest(target?: string) {
    const value = normalizeMobile(target ?? mobile);
    setError(null);
    if (!/^[6-9]\d{9}$/.test(value)) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }
    setBusy(true);
    try {
      const res = await askOtp({ data: { mobile: value } });
      setMobile(value);
      setDemoCode(res.demoCode);
      setCode("");
      setStep("code");
      toast.success(res.demoMode ? "Demo code generated" : "Code sent by SMS");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(value: string) {
    setError(null);
    setBusy(true);
    try {
      const res = await confirmOtp({ data: { mobile, code: value } });
      const { error: sessionError } = await supabase.auth.verifyOtp({
        token_hash: res.tokenHash,
        type: "email",
      });
      if (sessionError) throw new Error(sessionError.message);
      toast.success("Welcome back");
      navigate({ to: res.isAdmin ? "/admin" : "/today", replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not verify the code.");
      setBusy(false);
    }
  }

  return (
    <div className="surface-card w-full max-w-md p-6 sm:p-8">
      {step === "mobile" ? (
        <>
          <div className="mb-6">
            <h2 className="font-display text-2xl text-foreground">Sign in</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Enter your registered mobile number. We will send a one-time code.
            </p>
          </div>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void handleRequest();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="mobile" className="text-sm">
                Mobile number
              </Label>
              <div className="relative">
                <Smartphone className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
                <span className="pointer-events-none absolute left-10 top-1/2 -translate-y-1/2 text-base text-muted-foreground">
                  +91
                </span>
                <Input
                  id="mobile"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={10}
                  placeholder="98290 10001"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  className="h-14 pl-[4.5rem] text-lg tracking-wide"
                />
              </div>
            </div>
            {error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}
            <Button type="submit" size="lg" className="h-14 w-full text-base" disabled={busy}>
              {busy ? <Loader2 className="size-5 animate-spin" /> : null}
              Send one-time code
            </Button>
          </form>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setStep("mobile")}
            className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Change number
          </button>
          <h2 className="font-display text-2xl text-foreground">Enter the code</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Sent to +91 {mobile.slice(0, 5)} {mobile.slice(5)}
          </p>
          <div className="my-6 flex justify-center">
            <InputOTP
              maxLength={6}
              value={code}
              onChange={(v) => {
                setCode(v);
                if (v.length === 6) void handleVerify(v);
              }}
            >
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <InputOTPSlot key={i} index={i} className="size-12 text-lg" />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          {demoCode ? (
            <div className="mb-4 rounded-lg border border-gold/40 bg-gold-soft/40 p-3 text-center text-sm">
              <p className="font-semibold text-foreground">Demo mode — no SMS gateway connected</p>
              <p className="text-muted-foreground">
                Your one-time code is <span className="font-mono text-lg font-bold text-foreground">{demoCode}</span>
              </p>
            </div>
          ) : null}
          {error ? <p className="mb-3 text-center text-sm font-medium text-destructive">{error}</p> : null}
          <Button
            className="h-14 w-full text-base"
            size="lg"
            disabled={busy || code.length !== 6}
            onClick={() => void handleVerify(code)}
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : <ShieldCheck className="size-5" />}
            Verify and continue
          </Button>
          <button
            type="button"
            className="mt-4 w-full text-sm text-muted-foreground underline-offset-4 hover:underline"
            onClick={() => void handleRequest(mobile)}
            disabled={busy}
          >
            Resend code
          </button>
        </>
      )}

      {demo.data?.demoMode && step === "mobile" ? (
        <div className="mt-6 rounded-lg border border-dashed border-gold/50 bg-gold-soft/25 p-4 text-sm">
          <p className="font-semibold text-foreground">Demo accounts</p>
          <p className="mt-1 text-muted-foreground">
            This preview has no live SMS gateway, so the code is shown on screen.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void handleRequest(demo.data.familyMobile)}>
              Family · {demo.data.familyMobile}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void handleRequest(demo.data.adminMobile)}>
              Committee · {demo.data.adminMobile}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}