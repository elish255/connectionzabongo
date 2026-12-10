import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { formatTsh, useAuth } from "@/lib/auth";
import { getVideoAccess } from "@/lib/payments.functions";
import { getVideo } from "@/lib/videos.functions";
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const localPhone = (p: string) => (p.startsWith("255") ? "0" + p.slice(3) : p);

function VideoPage() {
  const { id } = Route.useParams();
  const validId = UUID.test(id);
  const { user, isAdmin, ready } = useAuth();

  const { data: video, isLoading } = useQuery({
    queryKey: ["video", id],
    enabled: validId,
    queryFn: () => getVideo({ data: { id } }),
  });
  const { data: access } = useQuery({
    queryKey: ["video-access", id, user?.id],
    enabled: !!user && validId,
    queryFn: () => getVideoAccess({ data: { videoId: id } }),
  });
  const unlocked = isAdmin || access?.status === "paid";

  if (validId && isLoading) return <main className="mx-auto max-w-3xl p-6 text-muted-foreground">Inapakia…</main>;
  if (!video) return <main className="mx-auto max-w-3xl p-6 text-foreground">Video haipatikani. <Link to="/" className="text-primary">Rudi</Link></main>;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="overflow-hidden rounded-xl border border-border bg-muted">
        {unlocked ? (
          <video
            key={`${id}-${access?.source ?? "admin"}`}
            src={`/api/media/video/${id}`}
            poster={video.hasThumbnail ? `/api/media/thumb/${id}` : undefined}
            controls
            controlsList="nodownload"
            className="aspect-video w-full bg-background"
          />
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
              defaultPhone={localPhone(user.phone)}
              lastPayment={access?.payment ?? null}
              revokedByAdmin={access?.status === "unpaid" && access.source === "admin"}
            />
          )}
        </section>
      )}
    </main>
  );
}
