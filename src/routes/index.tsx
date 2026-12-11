import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { formatTsh } from "@/lib/auth";
import { listVideos } from "@/lib/videos.functions";
import { PlayCircle } from "lucide-react";

const PREVIEW_IMAGE_URL =
  "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/FB_IMG_1796957760209-HvhvaqM1nI5imDRB3CDR2iIuE5YKTD.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CONNECTION TZ — Video za Mafunzo" },
      { name: "description", content: "Jifunze ujuzi mpya kwa video za mafunzo za bei nafuu." },
      { property: "og:title", content: "CONNECTION TZ — Video za Mafunzo" },
      { property: "og:description", content: "Jifunze ujuzi mpya kwa video za mafunzo za bei nafuu." },
      { property: "og:type", content: "website" },
      { property: "og:image", content: PREVIEW_IMAGE_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: PREVIEW_IMAGE_URL },
    ],
  }),
  component: Index,
});

export const videosQuery = { queryKey: ["videos"], queryFn: () => listVideos() } as const;

function Index() {
  const { data, isLoading } = useQuery(videosQuery);
  return (
    <main className="mx-auto max-w-6xl px-4 pb-16">
      <section className="py-10 sm:py-14">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Jifunze leo</p>
        <h1 className="mt-2 font-display text-4xl font-bold leading-tight text-foreground sm:text-5xl">
          Video za mafunzo <br className="hidden sm:block" />zinazobadilisha maisha.
        </h1>
        <p className="mt-3 max-w-xl text-muted-foreground">Chagua video, lipia kwa Push, na uanze kujifunza papo hapo.</p>
      </section>
      <h2 className="mb-4 font-display text-xl font-semibold text-foreground">Video Zote</h2>
      {isLoading ? (
        <p className="text-muted-foreground">Inapakia…</p>
      ) : !data?.length ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">Bado hakuna video. Admin ataweka hivi karibuni.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {data.map((v) => (
            <Link key={v.id} to="/video/$id" params={{ id: v.id }} className="group overflow-hidden rounded-xl border border-border bg-card transition hover:border-primary">
              <div className="relative aspect-video bg-muted">
                {v.hasThumbnail ? (
                  <img src={`/api/media/thumb/${v.id}`} alt={v.title} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <PlayCircle className="absolute inset-0 m-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
                )}
                <span className="absolute left-2 top-2 rounded bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">{v.isFree ? "BURE" : "PREMIUM"}</span>
              </div>
              <div className="p-3">
                <h3 className="line-clamp-2 text-sm font-semibold text-card-foreground">{v.title}</h3>
                <p className="mt-1 text-xs font-bold text-primary">{v.isFree ? "Bure" : formatTsh(v.price)} <span className="font-normal text-muted-foreground">{v.isFree ? "— Bofya kutazama" : "— Bofya kulipia"}</span></p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
