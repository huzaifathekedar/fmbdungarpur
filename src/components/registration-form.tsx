import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registerFamily } from "@/lib/thali.functions";

export function RegistrationForm({ mobile }: { mobile: string }) {
  const register = useServerFn(registerFamily);
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState("");
  const [area, setArea] = useState("");
  const [numbers, setNumbers] = useState<string[]>([""]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleaned = numbers.map((n) => n.trim()).filter(Boolean);
    if (fullName.trim().length < 2) return setError("Please enter your full name.");
    if (!cleaned.length) return setError("Please add at least one thali number.");
    setBusy(true);
    try {
      await register({ data: { fullName: fullName.trim(), area: area.trim(), thaliNumbers: cleaned } });
      toast.success("Registration complete");
      await queryClient.invalidateQueries();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your registration.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="surface-card mx-auto w-full max-w-xl p-6 sm:p-8">
      <h1 className="font-display text-2xl text-foreground">Complete your registration</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        One-time setup. After this you only need to mark yes or no each day.
      </p>
      <div className="rule-gold mt-5 w-16" />

      <form className="mt-6 space-y-5" onSubmit={submit}>
        <div className="space-y-2">
          <Label htmlFor="name">Full name (head of family)</Label>
          <Input
            id="name"
            value={fullName}
            maxLength={80}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Mustafa Bhai Saifuddin"
            className="h-13 text-base"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="mobile-ro">Mobile number</Label>
          <Input id="mobile-ro" value={`+91 ${mobile}`} readOnly className="h-13 bg-muted text-base" />
        </div>

        <div className="space-y-2">
          <Label htmlFor="area">Mohallah / area in Dungarpur (optional)</Label>
          <Input
            id="area"
            value={area}
            maxLength={80}
            onChange={(e) => setArea(e.target.value)}
            placeholder="e.g. Bohrawad"
            className="h-13 text-base"
          />
        </div>

        <div className="space-y-2">
          <Label>Thali number(s)</Label>
          <p className="text-xs text-muted-foreground">
            Add every thali number your family is responsible for.
          </p>
          <div className="space-y-2">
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
                  className="h-13 text-base"
                />
                {numbers.length > 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-13"
                    aria-label="Remove thali number"
                    onClick={() => setNumbers((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <X className="size-4" />
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
          {numbers.length < 10 ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => setNumbers((p) => [...p, ""])}>
              <Plus className="size-4" /> Add another thali
            </Button>
          ) : null}
        </div>

        {error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}

        <Button type="submit" size="lg" className="h-14 w-full text-base" disabled={busy}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : null}
          Save and continue
        </Button>
      </form>
    </div>
  );
}