import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Lock, PlayCircle } from "lucide-react";
import { formatTsh, useAuth } from "@/lib/auth";
import { getVideoAccess, type AccessReason } from "@/lib/payments.functions";
import { listPackages } from "@/lib/packages.functions";
import { getVideo } from "@/lib/videos.functions";
import { PaymentSheet } from "@/components/PaymentSheet";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/video/$id")({
  head: () => ({
    meta: [
      { title: "Video ya mafunzo — CONNECTION TZ" },
      { name: "description", content: "Tazama na ulipie video ya mafunzo." },
      { property: "og:title", content: "Video ya mafunzo — CONNECTION TZ" },
      { property: "og:description", content: "Tazama na ulipie video ya mafunzo." },
      { property: "og:type", content: "video.other" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VideoPage,
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const localPhone = (p: string) => (p.startsWith("255") ? "0" + p.slice(3) : p);

const REASON_LABEL: Record<AccessReason, string> = {
  free: "Video ya bure",
  admin: "Ruhusa ya admin",
  video: "Umelipia video hii",
  subscription: "Kifurushi chako kinaendelea",
};

function VideoPage() {
  const { id } = Route.useParams();
  const validId = UUID.test(id);
  const { user } = useAuth();
  const [sheetOpen, setSheetOpen] = useState(false);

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
  const { data: packages = [] } = useQuery({
    queryKey: ["packages"],
    enabled: validId,
    queryFn: () => listPackages(),
  });

  const reason = access?.reason ?? null;
  const unlocked = reason !== null;

  if (validId && isLoading) return <main className="mx-auto max-w-3xl p-6 text-muted-foreground">Inapakia…</main>;
  if (!video) return <main className="mx-auto max-w-3xl p-6 text-foreground">Video haipatikani. <Link to="/" className="font-semibold text-primary">Rudi</Link></main>;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="relative aspect-video overflow-hidden rounded-xl border border-border bg-muted">
        {unlocked ? (
          <video
            key={`${id}-${reason}`}
            src={`/api/media/video/${id}`}
            poster={video.hasThumbnail ? `/api/media/thumb/${id}` : undefined}
            controls
            controlsList="nodownload"
            className="h-full w-full bg-background"
          />
        ) : (
          <>
            {video.hasThumbnail ? (
              <img src={`/api/media/thumb/${id}`} alt={video.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-accent">
                <PlayCircle className="h-16 w-16 text-primary" aria-hidden="true" />
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/95 p-3 backdrop-blur">
              {user ? (
                <>
                  <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
                    {video.isFree ? "Video hii ipo wazi" : `Bei ya video: ${formatTsh(video.price)}`}
                  </p>
                  <Button onClick={() => setSheetOpen(true)}>Lipia kufungua</Button>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-foreground">Ingia ili uitazame video hii</p>
                  <Button asChild>
                    <Link to="/auth">Ingia</Link>
                  </Button>
                </>
              )}
            </div>
          </>
        )}
        <span className="absolute left-3 top-3 rounded bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
          {video.isFree ? "BURE" : "PREMIUM"}
        </span>
      </div>

      {unlocked && reason && (
        <p className="mt-3 text-xs font-bold uppercase tracking-widest text-primary">
          Umefungua · {REASON_LABEL[reason]}
        </p>
      )}
      <h1 className="mt-4 font-display text-2xl font-bold text-foreground">{video.title}</h1>
      <p className="mt-1 text-lg font-bold text-primary">{video.isFree ? "Bure" : formatTsh(video.price)}</p>
      <p className="mt-3 whitespace-pre-line text-muted-foreground">{video.description}</p>

      {user && !unlocked && (
        <PaymentSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          videoId={id}
          videoPrice={video.price}
          packages={packages}
          defaultPhone={localPhone(user.phone)}
          lastPayment={access?.payment ?? null}
          revokedByAdmin={!!access?.revokedByAdmin}
        />
      )}
    </main>
  );
}
