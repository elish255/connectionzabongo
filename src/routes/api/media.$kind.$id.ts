import { createFileRoute } from "@tanstack/react-router";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PASSTHROUGH = ["content-type", "content-length", "content-range", "etag", "last-modified"];

export const Route = createFileRoute("/api/media/$kind/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { kind, id } = params;
        if ((kind !== "video" && kind !== "thumb") || !UUID.test(id)) {
          return new Response("Not found", { status: 404 });
        }
        const { db } = await import("@/lib/db.server");
        const [video] = await db()`
          select video_path, thumbnail_path from connectionzabongo_videos where id = ${id}`;
        const pathname: string | null = kind === "video" ? video?.video_path : video?.thumbnail_path;
        if (!pathname) return new Response("Not found", { status: 404 });

        if (kind === "video") {
          const { getSessionUser } = await import("@/lib/session.server");
          const user = await getSessionUser();
          if (!user) return new Response("Unauthorized", { status: 401 });
          if (!user.isAdmin) {
            const [access] = await db()`
              select 1 from connectionzabongo_video_access
              where user_id = ${user.id} and video_id = ${id} and status = 'paid'`;
            if (!access) return new Response("Forbidden", { status: 403 });
          }
        }

        const range = kind === "video" ? request.headers.get("range") : null;
        const { get } = await import("@vercel/blob");
        const ifNoneMatch = kind === "thumb" ? request.headers.get("if-none-match") : null;
        const result = await get(pathname, {
          access: "private",
          ...(ifNoneMatch ? { ifNoneMatch } : {}),
          ...(range ? { headers: { Range: range } } : {}),
        });
        if (!result) return new Response("Not found", { status: 404 });

        const headers = new Headers({
          "X-Content-Type-Options": "nosniff",
          "Accept-Ranges": "bytes",
          "Cache-Control": kind === "video" ? "private, no-store" : "private, no-cache",
        });
        for (const name of PASSTHROUGH) {
          const value = result.headers.get(name);
          if (value) headers.set(name, value);
        }
        if (result.statusCode === 304) return new Response(null, { status: 304, headers });
        const status = range && headers.has("content-range") ? 206 : 200;
        return new Response(result.stream, { status, headers });
      },
    },
  },
});
