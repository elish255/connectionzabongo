import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { formatTsh, useAuth } from "@/lib/auth";
import { adminListUsers, adminSetVideoAccess, adminUserVideos, type AdminUserVideo } from "@/lib/access.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/elly")({
  head: () => ({
    meta: [
      { title: "Ruhusa za Video — MafunzoHub" },
      { name: "description", content: "Simamia ruhusa za video kwa kila mtumiaji." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: EllyPage,
});

function EllyPage() {
  const { isAdmin, ready } = useAuth();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  if (!ready) return <main className="p-6 text-muted-foreground">Inapakia…</main>;
  if (!isAdmin) return <main className="mx-auto max-w-3xl p-6 text-foreground">Ukurasa huu ni wa admin tu.</main>;
  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-[320px_1fr]">
      <UserPicker selectedId={selectedId} onSelect={setSelectedId} />
      <UserVideos userId={selectedId} />
    </main>
  );
}

function UserPicker({ selectedId, onSelect }: { selectedId: string | null; onSelect: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const { data, isLoading, error } = useQuery({ queryKey: ["admin-users"], queryFn: () => adminListUsers() });
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data ?? [];
    return (data ?? []).filter((u) => u.full_name.toLowerCase().includes(q) || u.phone.includes(q));
  }, [data, search]);

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4" aria-labelledby="users-heading">
      <h2 id="users-heading" className="font-display text-lg font-semibold text-card-foreground">Watumiaji</h2>
      <Input placeholder="Tafuta jina au simu" aria-label="Tafuta mtumiaji" value={search} onChange={(e) => setSearch(e.target.value)} />
      {isLoading && <p className="text-sm text-muted-foreground">Inapakia…</p>}
      {error && <p className="text-sm text-destructive">Imeshindikana kupata watumiaji.</p>}
      <ul className="flex max-h-[60vh] flex-col gap-1 overflow-y-auto">
        {filtered.map((u) => (
          <li key={u.id}>
            <button
              type="button"
              onClick={() => onSelect(u.id)}
              aria-pressed={selectedId === u.id}
              className={cn(
                "flex w-full flex-col rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted",
                selectedId === u.id && "bg-muted ring-1 ring-primary",
              )}
            >
              <span className="font-semibold text-card-foreground">{u.full_name || "Bila jina"}</span>
              <span className="text-xs text-muted-foreground">{u.phone || "—"}</span>
            </button>
          </li>
        ))}
        {!isLoading && !filtered.length && <li className="text-sm text-muted-foreground">Hakuna mtumiaji.</li>}
      </ul>
    </section>
  );
}

function UserVideos({ userId }: { userId: string | null }) {
  const qc = useQueryClient();
  const [pending, setPending] = useState<string | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-user-videos", userId],
    enabled: !!userId,
    queryFn: () => adminUserVideos({ data: { userId: userId! } }),
  });

  const setStatus = async (videoId: string, status: "paid" | "unpaid") => {
    if (!userId) return;
    setPending(videoId);
    try {
      await adminSetVideoAccess({ data: { userId, videoId, status } });
      await qc.invalidateQueries({ queryKey: ["admin-user-videos", userId] });
      toast.success(status === "paid" ? "Video imewekwa PAID" : "Video imewekwa UNPAID");
    } catch {
      toast.error("Imeshindikana kubadilisha ruhusa.");
    }
    setPending(null);
  };

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4" aria-labelledby="videos-heading">
      <h2 id="videos-heading" className="font-display text-lg font-semibold text-card-foreground">Video za mtumiaji</h2>
      {!userId ? (
        <p className="text-sm text-muted-foreground">Chagua mtumiaji kuona video na ruhusa zake.</p>
      ) : isLoading ? (
        <p className="text-sm text-muted-foreground">Inapakia…</p>
      ) : (
        <ul className="divide-y divide-border">
          {data?.map((v) => (
            <VideoRow key={v.id} video={v} busy={pending === v.id} onSet={setStatus} />
          ))}
          {!data?.length && <li className="py-2 text-sm text-muted-foreground">Hakuna video.</li>}
        </ul>
      )}
    </section>
  );
}

function VideoRow({ video, busy, onSet }: { video: AdminUserVideo; busy: boolean; onSet: (id: string, s: "paid" | "unpaid") => void }) {
  const isPaid = video.status === "paid";
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="truncate text-sm font-semibold text-card-foreground">{video.title}</span>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{formatTsh(video.price)}</span>
          <Badge variant={isPaid ? "default" : "outline"}>{isPaid ? "PAID" : "UNPAID"}</Badge>
          {video.source && (
            <Badge variant="secondary">{video.source === "dalipay" ? "Chanzo: Dalipay" : "Chanzo: Admin"}</Badge>
          )}
          {video.lastPaymentStatus && <span>Dalipay: {video.lastPaymentStatus}</span>}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" disabled={busy || isPaid} onClick={() => onSet(video.id, "paid")}>Weka PAID</Button>
        <Button size="sm" variant="outline" disabled={busy || !isPaid} onClick={() => onSet(video.id, "unpaid")}>Weka UNPAID</Button>
      </div>
    </li>
  );
}
