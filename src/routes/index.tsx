import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatTsh } from "@/lib/auth";
import { PlayCircle } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "MafunzoHub — Video za Mafunzo" },
      { name: "description", content: "Jifunze ujuzi mpya kwa video za mafunzo za bei nafuu." },
      { property: "og:title", content: "MafunzoHub — Video za Mafunzo" },
      { property: "og:description", content: "Jifunze ujuzi mpya kwa video za mafunzo za bei nafuu." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

export async function fetchVideos() {
  const { data, error } = await supabase
    .from("videos")
    .select("id,title,description,price,thumbnail_url")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const paths = data.map((v) => v.thumbnail_url).filter((p): p is string => !!p);
  const urls: Record<string, string> = {};
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("thumbnails").createSignedUrls(paths, 3600);
    signed?.forEach((s) => { if (s.path && s.signedUrl) urls[s.path] = s.signedUrl; });
  }
  return data.map((v) => ({ ...v, thumb: v.thumbnail_url ? urls[v.thumbnail_url] ?? null : null }));
}

function Index() {
  const { data, isLoading } = useQuery({ queryKey: ["videos"], queryFn: fetchVideos });
  return (
    <main className="mx-auto max-w-6xl px-4 pb-16">
      <section className="py-10 sm:py-14">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Jifunze leo</p>
        <h1 className="mt-2 font-display text-4xl font-bold leading-tight text-foreground sm:text-5xl">
          Video za mafunzo <br className="hidden sm:block" />zinazobadilisha maisha.
        </h1>
        <p className="mt-3 max-w-xl text-muted-foreground">Chagua video, lipia kwa Dalipay, na uanze kujifunza papo hapo.</p>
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
                {v.thumb ? <img src={v.thumb} alt={v.title} loading="lazy" className="h-full w-full object-cover" /> : <PlayCircle className="absolute inset-0 m-auto h-10 w-10 text-muted-foreground" />}
                <span className="absolute left-2 top-2 rounded bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">PREMIUM</span>
              </div>
              <div className="p-3">
                <h3 className="line-clamp-2 text-sm font-semibold text-card-foreground">{v.title}</h3>
                <p className="mt-1 text-xs font-bold text-primary">{formatTsh(v.price)} <span className="font-normal text-muted-foreground">— Bofya kulipia</span></p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
