import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { formatTsh, useAuth } from "@/lib/auth";
import { fetchVideos } from "./index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin — MafunzoHub" },
      { name: "description", content: "Simamia video na malipo." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Admin — MafunzoHub" },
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
  if (!isAdmin) return <main className="mx-auto max-w-3xl p-6 text-foreground">Ukurasa huu ni wa admin tu.</main>;
  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-2">
      <UploadForm />
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
        <h2 className="font-display text-xl font-semibold text-card-foreground">Malipo na ruhusa</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Malipo sasa yanathibitishwa moja kwa moja na Dalipay. Kumpa au kumwondolea mtumiaji ruhusa ya video, tumia ukurasa wa ruhusa.
        </p>
        <Button asChild className="self-start"><Link to="/elly">Fungua ruhusa za video</Link></Button>
      </section>
      <VideoList />
    </main>
  );
}

function UploadForm() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [price, setPrice] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [thumb, setThumb] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) { toast.error("Chagua video"); return; }
    setBusy(true);
    try {
      const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const vpath = `${stamp}-${file.name.replace(/[^\w.]/g, "_")}`;
      const up = await supabase.storage.from("videos").upload(vpath, file);
      if (up.error) throw up.error;
      let tpath: string | null = null;
      if (thumb) {
        tpath = `${stamp}-${thumb.name.replace(/[^\w.]/g, "_")}`;
        const t = await supabase.storage.from("thumbnails").upload(tpath, thumb);
        if (t.error) throw t.error;
      }
      const { error } = await supabase.from("videos").insert({ title: title.trim(), description: desc.trim(), price: Number(price) || 0, video_path: vpath, thumbnail_url: tpath });
      if (error) throw error;
      toast.success("Video imewekwa!");
      setTitle(""); setDesc(""); setPrice(""); setFile(null); setThumb(null);
      (e.target as HTMLFormElement).reset();
      qc.invalidateQueries({ queryKey: ["videos"] });
    } catch {
      toast.error("Imeshindikana kuweka video");
    }
    setBusy(false);
  };

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-display text-xl font-semibold text-card-foreground">Weka video mpya</h2>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div className="space-y-1.5"><Label htmlFor="t">Jina la video</Label><Input id="t" required value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="d">Maelezo (description)</Label><Textarea id="d" rows={4} value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="p">Bei (TSH)</Label><Input id="p" type="number" min={0} required value={price} onChange={(e) => setPrice(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="f">Faili la video</Label><Input id="f" type="file" accept="video/*" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
        <div className="space-y-1.5"><Label htmlFor="th">Picha ya video (hiari)</Label><Input id="th" type="file" accept="image/*" onChange={(e) => setThumb(e.target.files?.[0] ?? null)} /></div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Inapakia…" : "Weka video"}</Button>
      </form>
    </section>
  );
}

function Purchases() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin-purchases"],
    queryFn: async () => {
      const { data } = await supabase.from("purchases").select("id,payment_ref,status,created_at,profiles(full_name,phone),videos(title,price)").order("created_at", { ascending: false });
      return data ?? [];
    },
  });
  const setStatus = async (id: string, status: "approved" | "rejected") => {
    const { error } = await supabase.from("purchases").update({ status }).eq("id", id);
    if (error) { toast.error("Imeshindikana"); return; }
    qc.invalidateQueries({ queryKey: ["admin-purchases"] });
  };
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-display text-xl font-semibold text-card-foreground">Malipo</h2>
      <ul className="mt-4 space-y-3">
        {!data?.length && <li className="text-sm text-muted-foreground">Hakuna malipo bado.</li>}
        {data?.map((p) => (
          <li key={p.id} className="rounded-lg border border-border p-3 text-sm">
            <p className="font-semibold text-card-foreground">{p.videos?.title} · {formatTsh(p.videos?.price ?? 0)}</p>
            <p className="text-muted-foreground">{p.profiles?.full_name} · {p.profiles?.phone} · Ref: {p.payment_ref}</p>
            {p.status === "pending" ? (
              <div className="mt-2 flex gap-2">
                <Button size="sm" onClick={() => setStatus(p.id, "approved")}>Thibitisha</Button>
                <Button size="sm" variant="outline" onClick={() => setStatus(p.id, "rejected")}>Kataa</Button>
              </div>
            ) : (
              <p className={p.status === "approved" ? "mt-1 text-primary" : "mt-1 text-destructive"}>{p.status === "approved" ? "Imethibitishwa" : "Imekataliwa"}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function VideoList() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["videos"], queryFn: fetchVideos });
  const del = async (id: string) => {
    if (!confirm("Futa video hii?")) return;
    await supabase.from("videos").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["videos"] });
  };
  return (
    <section className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
      <h2 className="font-display text-xl font-semibold text-card-foreground">Video zilizopo</h2>
      <ul className="mt-4 divide-y divide-border">
        {data?.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className="min-w-0 truncate text-card-foreground">{v.title} · {formatTsh(v.price)}</span>
            <Button size="sm" variant="ghost" className="shrink-0 text-destructive" onClick={() => del(v.id)}>Futa</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
