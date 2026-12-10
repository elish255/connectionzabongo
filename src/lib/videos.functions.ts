import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type VideoSummary = {
  id: string;
  title: string;
  description: string;
  price: number;
  hasThumbnail: boolean;
};

const blobPath = (prefix: string) =>
  z.string().max(300).regex(new RegExp(`^${prefix}/[A-Za-z0-9._-]+$`), "Invalid file path");

export const listVideos = createServerFn({ method: "GET" }).handler(async () => {
  const { db } = await import("./db.server");
  const rows = await db()`
    select id, title, description, price, thumbnail_path is not null as has_thumbnail
    from connectionzabongo_videos order by created_at desc`;
  return rows.map(
    (r): VideoSummary => ({
      id: r.id,
      title: r.title,
      description: r.description,
      price: r.price,
      hasThumbnail: r.has_thumbnail,
    }),
  );
});

export const getVideo = createServerFn({ method: "GET" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { db } = await import("./db.server");
    const rows = await db()`
      select id, title, description, price, thumbnail_path is not null as has_thumbnail
      from connectionzabongo_videos where id = ${data.id}`;
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      price: r.price,
      hasThumbnail: r.has_thumbnail,
    } as VideoSummary;
  });

export const adminCreateVideo = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      title: z.string().trim().min(1).max(200),
      description: z.string().trim().max(5000),
      price: z.number().int().min(0).max(5_000_000),
      videoPath: blobPath("videos"),
      thumbnailPath: blobPath("thumbnails").nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./session.server");
    await requireAdmin();
    const { head } = await import("@vercel/blob");
    await head(data.videoPath).catch(() => {
      throw new Error("Faili la video halipatikani kwenye storage.");
    });
    if (data.thumbnailPath) {
      await head(data.thumbnailPath).catch(() => {
        throw new Error("Picha ya video haipatikani kwenye storage.");
      });
    }
    const { db } = await import("./db.server");
    const rows = await db()`
      insert into connectionzabongo_videos (title, description, price, video_path, thumbnail_path)
      values (${data.title}, ${data.description}, ${data.price}, ${data.videoPath}, ${data.thumbnailPath})
      returning id`;
    return { id: rows[0]!.id as string };
  });

export const adminDeleteVideo = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./session.server");
    await requireAdmin();
    const { db } = await import("./db.server");
    const rows = await db()`
      delete from connectionzabongo_videos where id = ${data.id} returning video_path, thumbnail_path`;
    const removed = rows[0];
    if (removed) {
      const { del } = await import("@vercel/blob");
      const paths = [removed.video_path, removed.thumbnail_path].filter(Boolean) as string[];
      await del(paths).catch((err) => console.error("[blob] delete failed:", err));
    }
    return { ok: true };
  });
