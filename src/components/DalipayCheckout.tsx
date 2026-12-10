import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { formatTsh } from "@/lib/auth";
import { checkDalipayPayment, startDalipayPayment, type PaymentSummary } from "@/lib/payments.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
  processing: { text: "Thibitisha malipo kwenye simu yako (USSD). Tunasubiri jibu la Dalipay…", tone: "info" },
  failed: { text: "Malipo yameshindwa au yameghairiwa. Video bado iko LOCK — jaribu tena.", tone: "error" },
  error: { text: "Ombi la malipo halikufika Dalipay. Jaribu tena.", tone: "error" },
  amount_mismatch: { text: "Kiasi kilicholipwa hakilingani na bei ya video. Video bado iko LOCK — wasiliana na admin.", tone: "error" },
};

type Props = {
  videoId: string;
  price: number;
  defaultPhone: string;
  lastPayment: PaymentSummary | null;
  revokedByAdmin: boolean;
};

export function DalipayCheckout({ videoId, price, defaultPhone, lastPayment, revokedByAdmin }: Props) {
  const qc = useQueryClient();
  const [phone, setPhone] = useState(defaultPhone.startsWith("255") ? "0" + defaultPhone.slice(3) : defaultPhone);
  const [provider, setProvider] = useState<Provider>("Mpesa");
  const [busy, setBusy] = useState(false);
  const [activePaymentId, setActivePaymentId] = useState<string | null>(
    lastPayment && ["pending", "processing"].includes(lastPayment.status) ? lastPayment.id : null,
  );

  const { data: check } = useQuery({
    queryKey: ["dalipay-check", activePaymentId],
    enabled: !!activePaymentId,
    queryFn: async () => {
      const result = await checkDalipayPayment({ data: { paymentId: activePaymentId! } });
      if (result.status === "success") {
        toast.success("Malipo yamethibitishwa! Video imefunguka.");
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

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { paymentId } = await startDalipayPayment({ data: { videoId, phone: phone.trim(), provider } });
      setActivePaymentId(paymentId);
      toast.success("Ombi la malipo limetumwa kwenye simu yako.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Imeshindikana kuanzisha malipo.");
    }
    setBusy(false);
  };

  if (price < 1) {
    return <p className="text-card-foreground">Video hii haiwezi kulipiwa kwa Dalipay. Wasiliana na admin kupata ruhusa.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-lg font-semibold text-card-foreground">Lipa kwa Dalipay</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Lipa <b className="text-card-foreground">{formatTsh(price)}</b> kwa pesa ya simu. Video itafunguka mara Dalipay itakapothibitisha malipo.
        </p>
      </div>

      {revokedByAdmin && <p className="text-sm text-destructive">Ruhusa ya video hii imeondolewa na admin.</p>}

      {message && (
        <p
          role="status"
          className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${message.tone === "error" ? "border-destructive/40 text-destructive" : "border-border text-card-foreground"}`}
        >
          {waiting && <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
          {message.text}
        </p>
      )}

      {!waiting && (
        <form onSubmit={pay} className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pay-phone">Namba ya simu</Label>
            <Input
              id="pay-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="0712345678"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pay-provider">Mtandao</Label>
            <Select value={provider} onValueChange={(v) => setProvider(v as Provider)}>
              <SelectTrigger id="pay-provider">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROVIDERS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" className="sm:col-span-2" disabled={busy || !phone.trim()}>
            {busy ? "Inatuma…" : `Lipa ${formatTsh(price)}`}
          </Button>
        </form>
      )}
    </div>
  );
}
