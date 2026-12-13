import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { upload } from "@vercel/blob/client";
import { formatTsh, useAuth } from "@/lib/auth";
import {
  adminCreateVideo,
  adminDeleteVideo,
  adminSetVideoFree,
  type VideoSummary,
} from "@/lib/videos.functions";
import {
  adminUpdatePackagePrice,
  listPackages,
  type PackageSummary,
} from "@/lib/packages.functions";
import { adminSetPaymentProvider, getPaymentProvider } from "@/lib/payments.functions";
import { videosQuery } from "./index";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin — CONNECTION TZ" },
      { name: "description", content: "Simamia video na malipo." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Admin — CONNECTION TZ" },
      { property: "og:description", content: "Simamia video na malipo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { isAdmin, ready } = useAuth();
  if (!ready) return <main className="p-6 text-muted-foreground">Inapakia…</main>;
  if (!isAdmin)
    return (
      <main className="mx-auto max-w-3xl p-6 text-foreground">Ukurasa huu ni wa admin tu.</main>
    );
  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-2">
      <UploadForm />
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
        <h2 className="font-display text-xl font-semibold text-card-foreground">
          Malipo na ruhusa
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Malipo yanathibitishwa moja kwa moja na provider iliyowashwa (Dalipay au SplashPay). Kumpa
          au kumwondolea mtumiaji ruhusa ya video, tumia ukurasa wa ruhusa.
        </p>
        <Button asChild className="self-start">
          <Link to="/elly">Fungua ruhusa za video</Link>
        </Button>
      </section>
      <PaymentProviderForm />
      <PackagesForm />
      <VideoList />
    </main>
  );
}

const safeName = (name: string) => name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-100) || "file";

function UploadForm() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [price, setPrice] = useState("");
  const [isFree, setIsFree] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [thumb, setThumb] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!file) {
      toast.error("Chagua video");
      return;
    }
    setProgress(0);
    try {
      const video = await upload(`videos/${safeName(file.name)}`, file, {
        access: "private",
        handleUploadUrl: "/api/blob-upload",
        multipart: file.size > 50 * 1024 * 1024,
        onUploadProgress: ({ percentage }) => setProgress(Math.round(percentage)),
      });
      let thumbnailPath: string | null = null;
      if (thumb) {
        const t = await upload(`thumbnails/${safeName(thumb.name)}`, thumb, {
          access: "private",
          handleUploadUrl: "/api/blob-upload",
        });
        thumbnailPath = t.pathname;
      }
      await adminCreateVideo({
        data: {
          title,
          description: desc,
          price: Number(price) || 0,
          isFree,
          videoPath: video.pathname,
          thumbnailPath,
        },
      });
      toast.success("Video imewekwa!");
      setTitle("");
      setDesc("");
      setPrice("");
      setIsFree(false);
      setFile(null);
      setThumb(null);
      form.reset();
      qc.invalidateQueries({ queryKey: videosQuery.queryKey });
    } catch (err) {
      console.error("[admin] upload failed:", err);
      toast.error("Imeshindikana kuweka video");
    } finally {
      setProgress(null);
    }
  };

  const busy = progress !== null;
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-display text-xl font-semibold text-card-foreground">Weka video mpya</h2>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="t">Jina la video</Label>
          <Input
            id="t"
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="d">Maelezo (description)</Label>
          <Textarea
            id="d"
            rows={4}
            maxLength={5000}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="p">Bei ya video (TSH)</Label>
          <Input
            id="p"
            type="number"
            min={0}
            max={5000000}
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="free"
            checked={isFree}
            onCheckedChange={(checked) => setIsFree(checked === true)}
          />
          <Label htmlFor="free">Video ya bure (kila mtumiaji ataitazama bila kulipia)</Label>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="f">Faili la video (MP4, WebM, MOV)</Label>
          <Input
            id="f"
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/x-matroska"
            required
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="th">Picha ya video (inaonekana mbele kabla ya malipo)</Label>
          <Input
            id="th"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setThumb(e.target.files?.[0] ?? null)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? `Inapakia… ${progress}%` : "Weka video"}
        </Button>
      </form>
    </section>
  );
}

function PaymentProviderForm() {
  const qc = useQueryClient();
  const { data: provider, isLoading } = useQuery({
    queryKey: ["payment-provider"],
    queryFn: () => getPaymentProvider(),
  });
  const [saving, setSaving] = useState(false);

  const updateProvider = async (useSplashPay: boolean) => {
    setSaving(true);
    const nextProvider = useSplashPay ? "splashpay" : "dalipay";
    try {
      await adminSetPaymentProvider({ data: { provider: nextProvider } });
      qc.setQueryData(["payment-provider"], nextProvider);
      toast.success(
        `Provider ya malipo imebadilishwa kwenda ${useSplashPay ? "SplashPay" : "Dalipay"}`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Imeshindikana kubadilisha provider");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
      aria-labelledby="payment-provider-heading"
    >
      <div>
        <h2
          id="payment-provider-heading"
          className="font-display text-xl font-semibold text-card-foreground"
        >
          Provider ya malipo
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Chagua provider atakayetumiwa na wateja wanapolipia. Mabadiliko hayaathiri malipo
          yaliyokwisha anzishwa.
        </p>
      </div>
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="payment-provider-switch" className="text-sm font-medium">
          {isLoading
            ? "Inapakia provider…"
            : provider === "splashpay"
              ? "SplashPay imewashwa"
              : "Dalipay imewashwa"}
        </Label>
        <Switch
          id="payment-provider-switch"
          checked={provider === "splashpay"}
          onCheckedChange={updateProvider}
          disabled={isLoading || saving}
          aria-label="Washa SplashPay, au zima kutumia Dalipay"
        />
      </div>
    </section>
  );
}

function PackagesForm() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["packages"],
    queryFn: () => listPackages(),
  });
  return (
    <section
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5"
      aria-labelledby="packages-heading"
    >
      <h2 id="packages-heading" className="font-display text-xl font-semibold text-card-foreground">
        Vifurushi
      </h2>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Bei ya kila video inawekwa kwenye video yenyewe. Hapa weka bei ya vifurushi vya Wiki na
        Mwezi.
      </p>
      {isLoading && <p className="text-sm text-muted-foreground">Inapakia…</p>}
      {error && <p className="text-sm text-destructive">Imeshindikana kupata vifurushi.</p>}
      <ul className="flex flex-col gap-4">
        {data?.map((pkg) => (
          <PackagePriceRow
            key={pkg.code}
            pkg={pkg}
            onSaved={() => qc.invalidateQueries({ queryKey: ["packages"] })}
          />
        ))}
      </ul>
    </section>
  );
}

function PackagePriceRow({ pkg, onSaved }: { pkg: PackageSummary; onSaved: () => void }) {
  const [price, setPrice] = useState(String(pkg.price));
  const [saving, setSaving] = useState(false);
  const inputId = `pkg-${pkg.code}`;

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminUpdatePackagePrice({ data: { code: pkg.code, price: Number(price) } });
      toast.success(`Bei ya ${pkg.name} imehifadhiwa`);
      onSaved();
    } catch {
      toast.error("Imeshindikana kuhifadhi bei");
    }
    setSaving(false);
  };

  return (
    <li>
      <form onSubmit={save} className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Label htmlFor={inputId}>
            {pkg.name} · siku {pkg.durationDays} (TSH)
          </Label>
          <Input
            id={inputId}
            type="number"
            min={1}
            max={5000000}
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={saving}>
          {saving ? "Inahifadhi…" : "Hifadhi"}
        </Button>
      </form>
    </li>
  );
}

function VideoList() {
  const qc = useQueryClient();
  const { data } = useQuery(videosQuery);
  const refresh = () => qc.invalidateQueries({ queryKey: videosQuery.queryKey });

  const toggleFree = async (video: VideoSummary) => {
    try {
      await adminSetVideoFree({ data: { id: video.id, isFree: !video.isFree } });
      refresh();
    } catch {
      toast.error("Imeshindikana kubadilisha video");
    }
  };

  const del = async (id: string) => {
    if (!confirm("Futa video hii?")) return;
    try {
      await adminDeleteVideo({ data: { id } });
      refresh();
    } catch {
      toast.error("Imeshindikana kufuta video");
    }
  };

  return (
    <section className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
      <h2 className="font-display text-xl font-semibold text-card-foreground">Video zilizopo</h2>
      <ul className="mt-4 divide-y divide-border">
        {!data?.length && (
          <li className="py-2 text-sm text-muted-foreground">Bado hakuna video.</li>
        )}
        {data?.map((v) => (
          <li
            key={v.id}
            className="flex flex-col gap-2 py-2 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="min-w-0 truncate text-card-foreground">
              {v.title} · {v.isFree ? "Bure" : formatTsh(v.price)}
            </span>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => toggleFree(v)}>
                {v.isFree ? "Ondoa bure" : "Weka bure"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => del(v.id)}
              >
                Futa
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
