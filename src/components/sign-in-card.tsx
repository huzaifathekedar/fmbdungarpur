import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Hash, KeyRound, Loader2, LogIn, Plus, UserPlus, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { registerWithPin, signInWithPin } from "@/lib/auth.functions";

const digitsOnly = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);

const MOHALLAS = ["Safiee Mohalla", "Najmi Mohalla", "Badri Mohalla"] as const;

function PinInput({
  id,
  label,
  value,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-base">
        {label}
      </Label>
      <div className="relative">
        <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          placeholder="••••"
          value={value}
          onChange={(e) => onChange(digitsOnly(e.target.value, 4))}
          className="h-14 pl-11 text-2xl tracking-[0.5em]"
        />
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function SignInCard() {
  const navigate = useNavigate();
  const login = useServerFn(signInWithPin);
  const register = useServerFn(registerWithPin);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [thali, setThali] = useState("");
  const [pin, setPin] = useState("");

  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [area, setArea] = useState("");
  const [numbers, setNumbers] = useState<string[]>([""]);
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  async function finish(res: { tokenHash: string; isAdmin: boolean }, message: string) {
    const { error: sessionError } = await supabase.auth.verifyOtp({
      token_hash: res.tokenHash,
      type: "email",
    });
    if (sessionError) throw new Error(sessionError.message);
    toast.success(message);
    navigate({ to: res.isAdmin ? "/admin" : "/today", replace: true });
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!thali.trim()) return setError("Please enter your thali number.");
    if (pin.length !== 4) return setError("Please enter your 4-digit PIN.");
    setBusy(true);
    try {
      await finish(await login({ data: { thaliNumber: thali.trim(), pin } }), "Welcome back");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign you in.");
      setBusy(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleaned = numbers.map((n) => n.trim()).filter(Boolean);
    if (fullName.trim().length < 2) return setError("Please enter your full name.");
    if (!/^[6-9]\d{9}$/.test(mobile)) return setError("Please enter a valid 10-digit mobile number.");
    if (!cleaned.length) return setError("Please add at least one thali number.");
    if (newPin.length !== 4) return setError("Please choose a 4-digit PIN.");
    if (newPin !== confirmPin) return setError("Both PINs must match.");
    setBusy(true);
    try {
      const res = await register({
        data: {
          fullName: fullName.trim(),
          mobile,
          area: area.trim(),
          thaliNumbers: cleaned,
          pin: newPin,
          confirmPin,
        },
      });
      await finish(res, "Registration complete");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete registration.");
      setBusy(false);
    }
  }

  return (
    <div className="surface-card w-full max-w-md p-6 sm:p-8">
      <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(["login", "register"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={
              "h-11 rounded-lg text-sm font-semibold transition-colors " +
              (mode === m ? "bg-card text-foreground shadow-[var(--shadow-soft)]" : "text-muted-foreground")
            }
          >
            {m === "login" ? "Sign in" : "New registration"}
          </button>
        ))}
      </div>

      {mode === "login" ? (
        <form className="space-y-5" onSubmit={handleLogin}>
          <div>
            <h2 className="font-display text-2xl text-foreground">Sign in</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Enter your thali number and your 4-digit PIN.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="thali" className="text-base">
              Thali number
            </Label>
            <div className="relative">
              <Hash className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="thali"
                inputMode="numeric"
                autoComplete="username"
                maxLength={12}
                placeholder="e.g. 125"
                value={thali}
                onChange={(e) => setThali(e.target.value)}
                className="h-14 pl-11 text-xl tracking-wide"
              />
            </div>
          </div>

          <PinInput id="pin" label="4-digit PIN" value={pin} onChange={setPin} />

          {error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}

          <Button type="submit" size="lg" className="h-14 w-full text-base" disabled={busy}>
            {busy ? <Loader2 className="size-5 animate-spin" /> : <LogIn className="size-5" />}
            Login
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            Forgot PIN? Please contact the FMB committee.
          </p>
        </form>
      ) : (
        <form className="space-y-5" onSubmit={handleRegister}>
          <div>
            <h2 className="font-display text-2xl text-foreground">New registration</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              One-time setup. No SMS or code is needed.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="name" className="text-base">
              Full name (head of family)
            </Label>
            <Input
              id="name"
              value={fullName}
              maxLength={80}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Mustafa Bhai Saifuddin"
              className="h-14 text-base"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="mobile" className="text-base">
              Mobile number
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-muted-foreground">
                +91
              </span>
              <Input
                id="mobile"
                inputMode="numeric"
                autoComplete="tel"
                maxLength={10}
                placeholder="98290 10001"
                value={mobile}
                onChange={(e) => setMobile(digitsOnly(e.target.value, 10))}
                className="h-14 pl-14 text-lg tracking-wide"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="area" className="text-base">
              Mohallah / area (optional)
            </Label>
            <Select value={area} onValueChange={setArea}>
              <SelectTrigger id="area" className="h-14 text-base">
                <SelectValue placeholder="Select your mohalla" />
              </SelectTrigger>
              <SelectContent>
                {MOHALLAS.map((m) => (
                  <SelectItem key={m} value={m} className="text-base">
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-base">Thali number(s)</Label>
            <p className="text-xs text-muted-foreground">
              Add every thali number of your family, for example 125, 126, 127.
            </p>
            {numbers.map((value, index) => (
              <div key={index} className="flex gap-2">
                <Input
                  value={value}
                  inputMode="numeric"
                  maxLength={12}
                  placeholder={`Thali number ${index + 1}`}
                  onChange={(e) =>
                    setNumbers((prev) => prev.map((v, i) => (i === index ? e.target.value : v)))
                  }
                  className="h-14 text-base"
                />
                {numbers.length > 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-14"
                    aria-label="Remove thali number"
                    onClick={() => setNumbers((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <X className="size-4" />
                  </Button>
                ) : null}
              </div>
            ))}
            {numbers.length < 10 ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => setNumbers((p) => [...p, ""])}>
                <Plus className="size-4" /> Add another thali
              </Button>
            ) : null}
          </div>

          <PinInput
            id="new-pin"
            label="Choose a 4-digit PIN"
            value={newPin}
            onChange={setNewPin}
            hint="You will use this PIN every time you sign in. Please remember it."
          />
          <PinInput id="confirm-pin" label="Confirm PIN" value={confirmPin} onChange={setConfirmPin} />

          {error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}

          <Button type="submit" size="lg" className="h-14 w-full text-base" disabled={busy}>
            {busy ? <Loader2 className="size-5 animate-spin" /> : <UserPlus className="size-5" />}
            Register and continue
          </Button>
        </form>
      )}
    </div>
  );
}
