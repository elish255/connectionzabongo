import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatTsh, useAuth } from "@/lib/auth";
import { getVideoAccess } from "@/lib/payments.functions";
import { DalipayCheckout } from "@/components/DalipayCheckout";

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

  const { data: video, isLoading } = useQuery({
    queryKey: ["video", id],
    queryFn: async () => {
      const { data } = await supabase.from("videos").select("*").eq("id", id).maybeSingle();
      return data;
    },
  });
  const { data: access } = useQuery({
    queryKey: ["video-access", id, user?.id],
    enabled: !!user,
    queryFn: () => getVideoAccess({ data: { videoId: id } }),
  });
  const unlocked = isAdmin || access?.status === "paid";
  const { data: src } = useQuery({
    queryKey: ["video-src", id, unlocked],
    enabled: !!video && unlocked,
    queryFn: async () => {
      const { data } = await supabase.storage.from("videos").createSignedUrl(video!.video_path, 3600);
      return data?.signedUrl ?? null;
    },
  });

  if (isLoading) return <main className="mx-auto max-w-3xl p-6 text-muted-foreground">Inapakia…</main>;
  if (!video) return <main className="mx-auto max-w-3xl p-6 text-foreground">Video haipatikani. <Link to="/" className="text-primary">Rudi</Link></main>;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="overflow-hidden rounded-xl border border-border bg-muted">
        {unlocked && src ? (
          <video src={src} controls controlsList="nodownload" className="aspect-video w-full bg-background" />
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-2 text-center text-muted-foreground">
            <Lock className="h-6 w-6" aria-hidden="true" />
            <span className="text-sm font-semibold uppercase tracking-widest">Lock — lipia kufungua video hii</span>
          </div>
        )}
      </div>
      {unlocked && (
        <p className="mt-3 text-xs font-bold uppercase tracking-widest text-primary">
          Umefungua video hii{access?.source === "admin" ? " · ruhusa ya admin" : access?.source === "dalipay" ? " · Dalipay" : ""}
        </p>
      )}
      <h1 className="mt-4 font-display text-2xl font-bold text-foreground">{video.title}</h1>
      <p className="mt-1 text-lg font-bold text-primary">{formatTsh(video.price)}</p>
      <p className="mt-3 whitespace-pre-line text-muted-foreground">{video.description}</p>

      {ready && !unlocked && (
        <section className="mt-6 rounded-xl border border-border bg-card p-5">
          {!user ? (
            <p className="text-card-foreground">Ili kununua, <Link to="/auth" className="font-semibold text-primary">ingia au jisajili</Link>.</p>
          ) : (
            <DalipayCheckout
              videoId={id}
              price={video.price}
              defaultPhone={(user.user_metadata?.["phone"] as string | undefined) ?? ""}
              lastPayment={access?.payment ?? null}
              revokedByAdmin={access?.status === "unpaid" && access.source === "admin"}
            />
          )}
        </section>
      )}
    </main>
  );
}
