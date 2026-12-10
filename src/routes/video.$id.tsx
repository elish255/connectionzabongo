import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { formatTsh, useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/video/$id")({
  head: () => ({
    meta: [
      { title: "Video ya mafunzo — MafunzoHub" },
      { name: "description", content: "Tazama na ulipie video ya mafunzo." },
      { property: "og:title", content: "Video ya mafunzo — MafunzoHub" },
      { property: "og:description", content: "Tazama na ulipie video ya mafunzo." },
      { property: "og:type", content: "video.other" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VideoPage,
});

function VideoPage() {
  const { id } = Route.useParams();
  const { user, isAdmin, ready } = useAuth();
  const qc = useQueryClient();
  const [ref, setRef] = useState("");

  const { data: video, isLoading } = useQuery({
    queryKey: ["video", id],
    queryFn: async () => {
      const { data } = await supabase.from("videos").select("*").eq("id", id).maybeSingle();
      return data;
    },
  });
  const { data: purchase } = useQuery({
    queryKey: ["purchase", id, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("purchases").select("status").eq("video_id", id).eq("user_id", user!.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
      return data;
    },
  });
  const unlocked = isAdmin || purchase?.status === "approved";
  const { data: src } = useQuery({
    queryKey: ["video-src", id, unlocked],
    enabled: !!video && unlocked,
    queryFn: async () => {
      const { data } = await supabase.storage.from("videos").createSignedUrl(video!.video_path, 3600);
      return data?.signedUrl ?? null;
    },
  });

  const buy = async () => {
    if (!user || !ref.trim()) return;
    const { error } = await supabase.from("purchases").insert({ user_id: user.id, video_id: id, payment_ref: ref.trim() });
    if (error) { toast.error("Imeshindikana kutuma. Jaribu tena."); return; }
    toast.success("Ombi limetumwa! Admin atathibitisha malipo.");
    setRef("");
    qc.invalidateQueries({ queryKey: ["purchase", id] });
  };

  if (isLoading) return <main className="mx-auto max-w-3xl p-6 text-muted-foreground">Inapakia…</main>;
  if (!video) return <main className="mx-auto max-w-3xl p-6 text-foreground">Video haipatikani. <Link to="/" className="text-primary">Rudi</Link></main>;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="overflow-hidden rounded-xl border border-border bg-muted">
        {unlocked && src ? (
          <video src={src} controls controlsList="nodownload" className="aspect-video w-full bg-background" />
        ) : (
          <div className="flex aspect-video items-center justify-center text-center text-muted-foreground">🔒 Lipia kufungua video hii</div>
        )}
      </div>
      {unlocked && <p className="mt-3 text-xs font-bold uppercase tracking-widest text-primary">Umefungua video hii</p>}
      <h1 className="mt-4 font-display text-2xl font-bold text-foreground">{video.title}</h1>
      <p className="mt-1 text-lg font-bold text-primary">{formatTsh(video.price)}</p>
      <p className="mt-3 whitespace-pre-line text-muted-foreground">{video.description}</p>

      {ready && !unlocked && (
        <section className="mt-6 rounded-xl border border-border bg-card p-5">
          {!user ? (
            <p className="text-card-foreground">Ili kununua, <Link to="/auth" className="font-semibold text-primary">ingia au jisajili</Link>.</p>
          ) : purchase?.status === "pending" ? (
            <p className="text-card-foreground">⏳ Malipo yako yanasubiri kuthibitishwa na admin.</p>
          ) : (
            <div className="space-y-3">
              {purchase?.status === "rejected" && <p className="text-sm text-destructive">Malipo ya awali yalikataliwa. Jaribu tena.</p>}
              <p className="text-card-foreground">Lipa <b>{formatTsh(video.price)}</b> kupitia <b>Dalipay</b>, kisha weka namba ya muamala hapa:</p>
              <div className="flex gap-2">
                <Input placeholder="Namba ya muamala" value={ref} onChange={(e) => setRef(e.target.value)} />
                <Button onClick={buy} disabled={!ref.trim()}>Tuma</Button>
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
