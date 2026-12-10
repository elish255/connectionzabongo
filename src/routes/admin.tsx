import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { upload } from "@vercel/blob/client";
import { formatTsh, useAuth } from "@/lib/auth";
import { adminCreateVideo, adminDeleteVideo } from "@/lib/videos.functions";
import { videosQuery } from "./index";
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
          Malipo yanathibitishwa moja kwa moja na Dalipay. Kumpa au kumwondolea mtumiaji ruhusa ya video, tumia ukurasa wa ruhusa.
        </p>
        <Button asChild className="self-start"><Link to="/elly">Fungua ruhusa za video</Link></Button>
      </section>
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
  const [file, setFile] = useState<File | null>(null);
  const [thumb, setThumb] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!file) { toast.error("Chagua video"); return; }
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
        data: { title, description: desc, price: Number(price) || 0, videoPath: video.pathname, thumbnailPath },
      });
      toast.success("Video imewekwa!");
      setTitle(""); setDesc(""); setPrice(""); setFile(null); setThumb(null);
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
        <div className="flex flex-col gap-1.5"><Label htmlFor="t">Jina la video</Label><Input id="t" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor="d">Maelezo (description)</Label><Textarea id="d" rows={4} maxLength={5000} value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor="p">Bei (TSH)</Label><Input id="p" type="number" min={0} max={5000000} required value={price} onChange={(e) => setPrice(e.target.value)} /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor="f">Faili la video (MP4, WebM, MOV)</Label><Input id="f" type="file" accept="video/mp4,video/webm,video/quicktime,video/x-matroska" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor="th">Picha ya video (hiari)</Label><Input id="th" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setThumb(e.target.files?.[0] ?? null)} /></div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? `Inapakia… ${progress}%` : "Weka video"}</Button>
      </form>
    </section>
  );
}

function VideoList() {
  const qc = useQueryClient();
  const { data } = useQuery(videosQuery);
  const del = async (id: string) => {
    if (!confirm("Futa video hii?")) return;
    try {
      await adminDeleteVideo({ data: { id } });
      qc.invalidateQueries({ queryKey: videosQuery.queryKey });
    } catch {
      toast.error("Imeshindikana kufuta video");
    }
  };
  return (
    <section className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
      <h2 className="font-display text-xl font-semibold text-card-foreground">Video zilizopo</h2>
      <ul className="mt-4 divide-y divide-border">
        {!data?.length && <li className="py-2 text-sm text-muted-foreground">Bado hakuna video.</li>}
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
