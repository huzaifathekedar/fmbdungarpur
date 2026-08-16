import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Download, KeyRound, Pencil, Printer, Search, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { PageShell } from "@/components/brand";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  deleteFamily,
  getAdminDay,
  getAdminFamilies,
  getAdminHistory,
  resetFamilyPin,
  saveDaySetting,
  saveFamily,
  setFamilyDisabled,
  setFamilyAdmin,
} from "@/lib/admin.functions";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatLongDate, formatStamp, formatTime12, istToday } from "@/lib/time";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Committee Dashboard · FMB Dungarpur" },
      {
        name: "description",
        content:
          "Consolidated daily thali counts, thali-wise lists, menu settings and reports for the FMB committee of Dungarpur.",
      },
      { property: "og:title", content: "Committee Dashboard · FMB Dungarpur" },
      {
        property: "og:description",
        content: "Daily thali totals, thali-wise status and exportable reports for the masjid committee.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminPage,
});

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "primary" | "success" | "muted" | "warning";
}) {
  const tones = {
    primary: "border-primary/25 bg-primary/5 text-primary",
    success: "border-success/30 bg-success/8 text-success",
    muted: "border-border bg-muted/60 text-muted-foreground",
    warning: "border-warning/40 bg-warning/10 text-warning",
  } as const;
  return (
    <div className={cn("rounded-xl border p-4 sm:p-5", tones[tone])}>
      <p className="text-xs font-medium uppercase tracking-[0.14em] opacity-80">{label}</p>
      <p className="mt-2 font-display text-4xl text-foreground">{value}</p>
    </div>
  );
}

function AdminPage() {
  const fetchDay = useServerFn(getAdminDay);
  const [date, setDate] = useState(istToday());

  const dayQuery = useQuery({
    queryKey: ["admin-day", date],
    queryFn: () => fetchDay({ data: { date } }),
    retry: false,
  });

  if (dayQuery.isLoading) {
    return (
      <PageShell isAdmin>
        <LoadingState label="Loading committee dashboard…" />
      </PageShell>
    );
  }
  if (dayQuery.isError) {
    return (
      <PageShell>
        <ErrorState error={dayQuery.error} onRetry={() => void dayQuery.refetch()} />
      </PageShell>
    );
  }

  const data = dayQuery.data!;

  return (
    <PageShell isAdmin>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl text-foreground sm:text-3xl">Committee dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {formatLongDate(data.date)} · Dungarpur, Rajasthan
          </p>
          <div className="rule-gold mt-3 w-16" />
        </div>
        <div className="flex items-end gap-2 print:hidden">
          <div className="space-y-1">
            <Label htmlFor="admin-date" className="text-xs">
              Report date
            </Label>
            <Input
              id="admin-date"
              type="date"
              value={date}
              max={istToday()}
              onChange={(e) => setDate(e.target.value || istToday())}
              className="h-11 w-[11rem]"
            />
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Registered thalis" value={data.totals.registered} tone="primary" />
        <StatCard label="Required" value={data.totals.required} tone="success" />
        <StatCard label="Not required" value={data.totals.notRequired} tone="muted" />
        <StatCard label="No response" value={data.totals.noResponse} tone="warning" />
      </div>

      <Tabs defaultValue="list" className="mt-8">
        <TabsList className="print:hidden">
          <TabsTrigger value="list">Thali list</TabsTrigger>
          <TabsTrigger value="menu">Day settings</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
          <TabsTrigger value="families">Families</TabsTrigger>
        </TabsList>

        <TabsContent value="list">
          <ThaliList date={date} rows={data.rows} />
        </TabsContent>
        <TabsContent value="menu">
          <DaySettings date={date} setting={data.setting} />
        </TabsContent>
        <TabsContent value="reports">
          <Reports />
        </TabsContent>
        <TabsContent value="families">
          <Families />
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}

type Row = {
  thaliId: string;
  thaliNumber: string;
  familyName: string;
  mobile: string;
  area: string | null;
  isDemo: boolean;
  status: string;
  updatedAt: string | null;
};

function StatusBadge({ status }: { status: string }) {
  if (status === "yes") return <Badge className="border-transparent bg-success text-success-foreground">Required</Badge>;
  if (status === "no") return <Badge variant="secondary">Not required</Badge>;
  return (
    <Badge variant="outline" className="border-warning/50 text-warning">
      No response
    </Badge>
  );
}

function ThaliList({ date, rows }: { date: string; rows: Row[] }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const matchQ =
        !q ||
        r.thaliNumber.toLowerCase().includes(q) ||
        r.familyName.toLowerCase().includes(q) ||
        r.mobile.includes(q);
      const matchS = status === "all" || r.status === status;
      return matchQ && matchS;
    });
  }, [rows, search, status]);

  function exportCsv() {
    const csv = toCsv(
      ["Thali number", "Family", "Mobile", "Area", "Status", "Last updated (IST)"],
      filtered.map((r) => [
        r.thaliNumber,
        r.familyName,
        r.mobile,
        r.area ?? "",
        r.status === "yes" ? "Required" : r.status === "no" ? "Not required" : "No response",
        formatStamp(r.updatedAt),
      ]),
    );
    downloadCsv(`fmb-thali-${date}.csv`, csv);
    toast.success("CSV downloaded");
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search thali number, name or mobile"
            className="h-11 pl-9"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-11 w-[11rem]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="yes">Required</SelectItem>
            <SelectItem value="no">Not required</SelectItem>
            <SelectItem value="none">No response</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" className="h-11" onClick={exportCsv}>
          <Download className="size-4" /> CSV
        </Button>
        <Button variant="outline" className="h-11" onClick={() => window.print()}>
          <Printer className="size-4" /> Print
        </Button>
      </div>

      <div className="surface-card mt-4 overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState title="No thalis match this filter" description="Try clearing the search or status filter." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Thali</TableHead>
                <TableHead>Family</TableHead>
                <TableHead className="hidden sm:table-cell">Mobile</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Last updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((r) => (
                <TableRow key={r.thaliId}>
                  <TableCell className="font-display text-lg">#{r.thaliNumber}</TableCell>
                  <TableCell>
                    <span className="font-medium text-foreground">{r.familyName}</span>
                    {r.area ? <span className="block text-xs text-muted-foreground">{r.area}</span> : null}
                    {r.isDemo ? (
                      <Badge variant="outline" className="mt-1 border-gold/50 text-[10px] text-gold">
                        DEMO
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell tabular-nums">{r.mobile}</TableCell>
                  <TableCell>
                    <StatusBadge status={r.status} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                    {formatStamp(r.updatedAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}

function DaySettings({
  date,
  setting,
}: {
  date: string;
  setting: {
    meal_name: string;
    notes: string | null;
    cutoff_time: string;
    is_active: boolean;
    updated_at: string;
  } | null;
}) {
  const save = useServerFn(saveDaySetting);
  const queryClient = useQueryClient();
  const [mealName, setMealName] = useState(setting?.meal_name ?? "");
  const [notes, setNotes] = useState(setting?.notes ?? "");
  const [cutoff, setCutoff] = useState((setting?.cutoff_time ?? "11:00").slice(0, 5));
  const [isActive, setIsActive] = useState(setting?.is_active ?? true);

  useEffect(() => {
    setMealName(setting?.meal_name ?? "");
    setNotes(setting?.notes ?? "");
    setCutoff((setting?.cutoff_time ?? "11:00").slice(0, 5));
    setIsActive(setting?.is_active ?? true);
  }, [setting, date]);

  const mutation = useMutation({
    mutationFn: () =>
      save({ data: { date, mealName: mealName.trim(), notes: notes.trim(), cutoffTime: cutoff, isActive } }),
    onSuccess: async () => {
      toast.success("Day settings saved");
      await queryClient.invalidateQueries({ queryKey: ["admin-day"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });

  return (
    <div className="surface-card mt-4 max-w-2xl p-5 sm:p-6">
      <h2 className="font-display text-xl text-foreground">Menu &amp; cut-off for {formatLongDate(date)}</h2>
      <p className="text-sm text-muted-foreground">
        Families see this on their home screen. Responses lock at the cut-off time.
      </p>

      <div className="mt-5 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="meal">Today's meal / menu</Label>
          <Input
            id="meal"
            value={mealName}
            maxLength={200}
            onChange={(e) => setMealName(e.target.value)}
            placeholder="e.g. Dal Chawal Palidu, Kheema Samosa"
            className="h-12"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="notes">Note for the community (optional)</Label>
          <Textarea
            id="notes"
            value={notes}
            maxLength={500}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Thali distribution from 12:15 PM at the masjid hall"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="cutoff">Cut-off time (IST)</Label>
            <Input
              id="cutoff"
              type="time"
              value={cutoff}
              onChange={(e) => setCutoff(e.target.value || "11:00")}
              className="h-12"
            />
            <p className="text-xs text-muted-foreground">Currently {formatTime12(cutoff)}</p>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border p-4">
            <div>
              <p className="font-medium text-foreground">Thali service active</p>
              <p className="text-xs text-muted-foreground">Turn off if there is no thali today</p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>
        </div>
        {setting ? (
          <p className="text-xs text-muted-foreground">Last updated {formatStamp(setting.updated_at)}</p>
        ) : null}
        <Button size="lg" className="h-12" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
          Save day settings
        </Button>
      </div>
    </div>
  );
}

function Reports() {
  const fetchHistory = useServerFn(getAdminHistory);
  const query = useQuery({ queryKey: ["admin-history"], queryFn: () => fetchHistory(), retry: false });

  if (query.isLoading) return <LoadingState label="Loading reports…" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data?.days.length) return <EmptyState title="No daily records yet" />;

  function exportCsv() {
    const csv = toCsv(
      ["Date", "Menu", "Required", "Not required", "No response"],
      (query.data?.days ?? []).map((d) => [
        d.date,
        d.meal ?? "",
        String(d.required),
        String(d.notRequired),
        String(d.noResponse),
      ]),
    );
    downloadCsv("fmb-daily-report.csv", csv);
    toast.success("Report downloaded");
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button variant="outline" className="h-11" onClick={exportCsv}>
          <Download className="size-4" /> Export 30-day report
        </Button>
        <Button variant="outline" className="h-11" onClick={() => window.print()}>
          <Printer className="size-4" /> Print
        </Button>
      </div>
      <div className="surface-card mt-4 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead className="hidden md:table-cell">Menu</TableHead>
              <TableHead className="text-right">Required</TableHead>
              <TableHead className="text-right">Not required</TableHead>
              <TableHead className="text-right">No response</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data.days.map((d) => (
              <TableRow key={d.date}>
                <TableCell className="font-medium">{formatLongDate(d.date)}</TableCell>
                <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                  {d.meal ?? "—"}
                </TableCell>
                <TableCell className="text-right font-display text-lg text-success">{d.required}</TableCell>
                <TableCell className="text-right tabular-nums">{d.notRequired}</TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">{d.noResponse}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

type FamilyRow = {
  id: string;
  full_name: string;
  mobile: string;
  area: string | null;
  is_demo: boolean;
  user_id: string | null;
  is_disabled: boolean;
  pin_updated_at: string | null;
  is_admin?: boolean;
  thalis: { id: string; thali_number: string; is_active: boolean }[];
};

function Families() {
  const fetchFamilies = useServerFn(getAdminFamilies);
  const persist = useServerFn(saveFamily);
  const remove = useServerFn(deleteFamily);
  const resetPin = useServerFn(resetFamilyPin);
  const toggleDisabled = useServerFn(setFamilyDisabled);
  const toggleAdmin = useServerFn(setFamilyAdmin);
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["admin-families"], queryFn: () => fetchFamilies(), retry: false });

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<FamilyRow | null>(null);
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [area, setArea] = useState("");
  const [thaliNumbers, setThaliNumbers] = useState("");
  const [search, setSearch] = useState("");
  const [pinTarget, setPinTarget] = useState<FamilyRow | null>(null);
  const [newPin, setNewPin] = useState("");

  function openDialog(family: FamilyRow | null) {
    setEditing(family);
    setFullName(family?.full_name ?? "");
    setMobile(family?.mobile ?? "");
    setArea(family?.area ?? "");
    setThaliNumbers((family?.thalis ?? []).map((t) => t.thali_number).join(", "));
    setOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      persist({
        data: {
          ...(editing ? { familyId: editing.id } : {}),
          fullName: fullName.trim(),
          mobile,
          area: area.trim(),
          thaliNumbers: thaliNumbers
            .split(",")
            .map((n) => n.trim())
            .filter(Boolean),
        },
      }),
    onSuccess: async () => {
      toast.success("Family saved");
      setOpen(false);
      await queryClient.invalidateQueries();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });

  const deleteMutation = useMutation({
    mutationFn: (familyId: string) => remove({ data: { familyId } }),
    onSuccess: async () => {
      toast.success("Family removed");
      await queryClient.invalidateQueries();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not remove"),
  });

  const pinMutation = useMutation({
    mutationFn: (vars: { familyId: string; newPin: string }) => resetPin({ data: vars }),
    onSuccess: async () => {
      toast.success("PIN reset. Share the new PIN with the family.");
      setPinTarget(null);
      setNewPin("");
      await queryClient.invalidateQueries({ queryKey: ["admin-families"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not reset the PIN"),
  });

  const disableMutation = useMutation({
    mutationFn: (vars: { familyId: string; disabled: boolean }) => toggleDisabled({ data: vars }),
    onSuccess: async (_d, vars) => {
      toast.success(vars.disabled ? "Account disabled" : "Account enabled");
      await queryClient.invalidateQueries({ queryKey: ["admin-families"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not update the account"),
  });

  const adminMutation = useMutation({
    mutationFn: (vars: { familyId: string; isAdmin: boolean }) => toggleAdmin({ data: vars }),
    onSuccess: async (_d, vars) => {
      toast.success(vars.isAdmin ? "Committee access granted" : "Committee access removed");
      await queryClient.invalidateQueries({ queryKey: ["admin-families"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not update committee access"),
  });

  if (query.isLoading) return <LoadingState label="Loading families…" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const families = (query.data?.families ?? []) as FamilyRow[];
  const q = search.trim().toLowerCase();
  const filtered = families.filter(
    (f) =>
      !q ||
      f.full_name.toLowerCase().includes(q) ||
      f.mobile.includes(q) ||
      f.thalis.some((t) => t.thali_number.includes(q)),
  );

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search family, mobile or thali"
            className="h-11 pl-9"
          />
        </div>
        <Button className="h-11" onClick={() => openDialog(null)}>
          <UserPlus className="size-4" /> Add family
        </Button>
      </div>

      <div className="surface-card mt-4 overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState title="No families found" description="Add a family to register their thali numbers." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Family</TableHead>
                <TableHead className="hidden sm:table-cell">Mobile</TableHead>
                <TableHead>Thalis</TableHead>
                <TableHead className="hidden md:table-cell">Account</TableHead>
                <TableHead className="hidden lg:table-cell">Committee</TableHead>
                <TableHead className="w-40 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((f) => (
                <TableRow key={f.id}>
                  <TableCell>
                    <span className="font-medium text-foreground">{f.full_name}</span>
                    {f.area ? <span className="block text-xs text-muted-foreground">{f.area}</span> : null}
                    {f.is_demo ? (
                      <Badge variant="outline" className="mt-1 border-gold/50 text-[10px] text-gold">
                        DEMO
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell tabular-nums">{f.mobile}</TableCell>
                  <TableCell className="text-sm">
                    {f.thalis.map((t) => `#${t.thali_number}`).join(", ") || "—"}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex flex-wrap items-center gap-2">
                      {f.pin_updated_at ? (
                        <Badge variant="secondary">PIN set</Badge>
                      ) : (
                        <Badge variant="outline">No PIN</Badge>
                      )}
                      {f.is_disabled ? <Badge variant="destructive">Disabled</Badge> : null}
                      <Switch
                        checked={!f.is_disabled}
                        aria-label={f.is_disabled ? "Enable account" : "Disable account"}
                        onCheckedChange={(checked) =>
                          disableMutation.mutate({ familyId: f.id, disabled: !checked })
                        }
                      />
                    </div>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={!!f.is_admin}
                        disabled={!f.user_id || adminMutation.isPending}
                        aria-label={f.is_admin ? "Remove committee access" : "Grant committee access"}
                        onCheckedChange={(checked) =>
                          adminMutation.mutate({ familyId: f.id, isAdmin: checked })
                        }
                      />
                      {f.is_admin ? (
                        <Badge variant="secondary">Admin</Badge>
                      ) : !f.user_id ? (
                        <span className="text-xs text-muted-foreground">Not registered</span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Reset PIN"
                      onClick={() => {
                        setPinTarget(f);
                        setNewPin("");
                      }}
                    >
                      <KeyRound className="size-4" />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => openDialog(f)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove"
                      onClick={() => {
                        if (window.confirm(`Remove ${f.full_name} and their thalis?`))
                          deleteMutation.mutate(f.id);
                      }}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display">{editing ? "Edit family" : "Add family"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="f-name">Full name</Label>
              <Input id="f-name" value={fullName} maxLength={80} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="f-mobile">Mobile number</Label>
              <Input
                id="f-mobile"
                inputMode="numeric"
                maxLength={10}
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="f-area">Area (optional)</Label>
              <Input id="f-area" value={area} maxLength={80} onChange={(e) => setArea(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="f-thalis">Thali numbers (comma separated)</Label>
              <Input
                id="f-thalis"
                value={thaliNumbers}
                onChange={(e) => setThaliNumbers(e.target.value)}
                placeholder="101, 102"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              Save family
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={pinTarget !== null} onOpenChange={(o) => !o && setPinTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display">Reset PIN</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Set a new 4-digit PIN for <span className="font-medium text-foreground">{pinTarget?.full_name}</span>.
              The old PIN is never shown to anyone. Share the new PIN with the family in person.
            </p>
            <div className="space-y-2">
              <Label htmlFor="reset-pin">New 4-digit PIN</Label>
              <Input
                id="reset-pin"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                className="h-12 text-xl tracking-[0.4em]"
                placeholder="0000"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPinTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={pinMutation.isPending || newPin.length !== 4}
              onClick={() => pinTarget && pinMutation.mutate({ familyId: pinTarget.id, newPin })}
            >
              Reset PIN
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}