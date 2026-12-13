import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Calendar, CalendarDays, Loader2, PlayCircle, type LucideIcon } from "lucide-react";
import { formatTsh } from "@/lib/auth";
import {
  checkDalipayPayment,
  getPaymentProvider,
  startDalipayPayment,
  type PaymentChoice,
  type PaymentSummary,
} from "@/lib/payments.functions";
import type { PackageSummary } from "@/lib/packages.functions";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const PROVIDERS = [
  { value: "Mpesa", label: "M-Pesa (Vodacom)" },
  { value: "Tigo", label: "Mixx by Yas (Tigo Pesa)" },
  { value: "Airtel", label: "Airtel Money" },
  { value: "Halopesa", label: "HaloPesa" },
  { value: "Azampesa", label: "AzamPesa" },
] as const;
type Provider = (typeof PROVIDERS)[number]["value"];

const STATUS_TEXT: Record<string, { text: string; tone: "info" | "error" }> = {
  pending: { text: "Tunaandaa ombi la malipo…", tone: "info" },
  processing: {
    text: "Thibitisha ombi kwenye simu yako. Tunasubiri uthibitisho wa malipo…",
    tone: "info",
  },
  failed: { text: "Malipo yameshindwa au yameghairiwa. Jaribu tena.", tone: "error" },
  error: { text: "Ombi la malipo halikufika Push. Jaribu tena.", tone: "error" },
  amount_mismatch: {
    text: "Kiasi kilicholipwa hakilingani na bei. Wasiliana na admin.",
    tone: "error",
  },
};

type Option = {
  code: PaymentChoice;
  name: string;
  detail: string;
  price: number;
  icon: LucideIcon;
  disabled: boolean;
};

function buildOptions(videoPrice: number, packages: PackageSummary[]): Option[] {
  return [
    {
      code: "video",
      name: "Video",
      detail: "Video hii tu",
      price: videoPrice,
      icon: PlayCircle,
      disabled: videoPrice < 1,
    },
    ...packages.map((p): Option => ({
      code: p.code,
      name: p.name,
      detail: `Siku ${p.durationDays}`,
      price: p.price,
      icon: p.code === "wiki" ? CalendarDays : Calendar,
      disabled: false,
    })),
  ];
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  videoId: string;
  videoPrice: number;
  packages: PackageSummary[];
  defaultPhone: string;
  lastPayment: PaymentSummary | null;
  revokedByAdmin: boolean;
};

export function PaymentSheet({
  open,
  onOpenChange,
  videoId,
  videoPrice,
  packages,
  defaultPhone,
  lastPayment,
  revokedByAdmin,
}: Props) {
  const qc = useQueryClient();
  const { data: activeGateway } = useQuery({
    queryKey: ["payment-provider"],
    queryFn: () => getPaymentProvider(),
  });
  const options = buildOptions(videoPrice, packages);
  const [selected, setSelected] = useState<PaymentChoice>(videoPrice >= 1 ? "video" : "wiki");
  const selectedOption = options.find((o) => o.code === selected) ?? options[0]!;
  const [phone, setPhone] = useState(
    defaultPhone.startsWith("255") ? "0" + defaultPhone.slice(3) : defaultPhone,
  );
  const [provider, setProvider] = useState<Provider>("Mpesa");
  const [busy, setBusy] = useState(false);
  const [activePaymentId, setActivePaymentId] = useState<string | null>(
    lastPayment && ["pending", "processing"].includes(lastPayment.status) ? lastPayment.id : null,
  );

  const { data: check } = useQuery({
    queryKey: ["push-check", activePaymentId],
    enabled: !!activePaymentId,
    queryFn: async () => {
      const result = await checkDalipayPayment({ data: { paymentId: activePaymentId! } });
      if (result.status === "success") {
        toast.success("Malipo yamethibitishwa! Umefunguliwa.");
        await qc.invalidateQueries({ queryKey: ["video-access", videoId] });
      }
      return result;
    },
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return !status || status === "pending" || status === "processing" ? 4000 : false;
    },
  });

  const status = activePaymentId ? (check?.status ?? "processing") : lastPayment?.status;
  const waiting = status === "pending" || status === "processing";
  const message = status ? STATUS_TEXT[status] : undefined;
  const description =
    selected === "video"
      ? "Tazama video hii tu."
      : `Tazama videos zote kwa ${selectedOption.detail.toLowerCase()}.`;

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { paymentId } = await startDalipayPayment({
        data: {
          packageCode: selected,
          videoId: selected === "video" ? videoId : null,
          phone: phone.trim(),
          provider,
        },
      });
      setActivePaymentId(paymentId);
      toast.success("Ombi la malipo limetumwa kwenye simu yako.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Imeshindikana kuanzisha malipo.");
    }
    setBusy(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl border-border p-0">
        <div className="flex flex-col gap-5 p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="font-display text-xl">Lipia kutazama video hii</DialogTitle>
            <DialogDescription>
              {activeGateway === "splashpay"
                ? "Lipa kwa SplashPay kwa namba yako ya simu, kisha thibitisha ombi kwenye simu."
                : "Lipa kwa Push kwa namba yako ya simu, kisha thibitisha kwenye simu."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center gap-1 rounded-2xl border border-primary/20 bg-accent p-5 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Kiasi cha kulipia
            </p>
            <p className="font-display text-3xl font-bold text-foreground">
              {formatTsh(selectedOption.price)}
            </p>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Chagua mpango wa kulipia
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {options.map((option) => {
                const Icon = option.icon;
                const active = option.code === selected;
                return (
                  <button
                    key={option.code}
                    type="button"
                    aria-pressed={active}
                    disabled={option.disabled || waiting}
                    onClick={() => setSelected(option.code)}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-xl border-2 p-3 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                      active
                        ? "border-primary bg-accent"
                        : "border-border bg-card hover:border-primary/60",
                    )}
                  >
                    <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {option.name}
                    </span>
                    <span className="text-sm font-bold text-foreground">
                      {formatTsh(option.price)}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{option.detail}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {revokedByAdmin && (
            <p className="text-sm text-destructive">Ruhusa ya video hii imeondolewa na admin.</p>
          )}

          {message && (
            <p
              role="status"
              className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${message.tone === "error" ? "border-destructive/40 text-destructive" : "border-border text-foreground"}`}
            >
              {waiting && (
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
              )}
              {message.text}
            </p>
          )}

          {!waiting && (
            <form onSubmit={pay} className="grid gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="pay-phone">Namba ya simu</Label>
                <Input
                  id="pay-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder="07XXXXXXXX"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">
                  M-Pesa, Tigo Pesa, Airtel Money, Halopesa
                </p>
              </div>
              {activeGateway !== "splashpay" && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="pay-provider">Mtandao</Label>
                  <Select value={provider} onValueChange={(v) => setProvider(v as Provider)}>
                    <SelectTrigger id="pay-provider">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PROVIDERS.map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <Button
                type="submit"
                size="lg"
                className="w-full font-semibold uppercase tracking-wide"
                disabled={busy || !phone.trim() || selectedOption.disabled}
              >
                {busy ? "Inatuma…" : "Lipia sasa"}
              </Button>
            </form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
