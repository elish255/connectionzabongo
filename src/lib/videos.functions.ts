import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type VideoSummary = {
  id: string;
  title: string;
  description: string;
  price: number;
  hasThumbnail: boolean;
  isFree: boolean;
};

type VideoRow = {
  id: string;
  title: string;
  description: string;
  price: number;
  has_thumbnail: boolean;
  is_free: boolean;
};

const toSummary = (r: VideoRow): VideoSummary => ({
  id: r.id,
  title: r.title,
  description: r.description,
  price: r.price,
  hasThumbnail: r.has_thumbnail,
  isFree: r.is_free,
});

const blobPath = (prefix: string) =>
  z.string().max(300).regex(new RegExp(`^${prefix}/[A-Za-z0-9._-]+$`), "Invalid file path");

export const listVideos = createServerFn({ method: "GET" }).handler(async () => {
  const { db } = await import("./db.server");
  const rows = await db()`
    select id, title, description, price, is_free, thumbnail_path is not null as has_thumbnail
    from connectionzabongo_videos order by created_at desc`;
  return rows.map((r): VideoSummary => toSummary(r));
});

export const getVideo = createServerFn({ method: "GET" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { db } = await import("./db.server");
    const rows = await db()`
      select id, title, description, price, is_free, thumbnail_path is not null as has_thumbnail
      from connectionzabongo_videos where id = ${data.id}`;
    return rows[0] ? toSummary(rows[0]) : null;
  });

export const adminCreateVideo = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      title: z.string().trim().min(1).max(200),
      description: z.string().trim().max(5000),
      price: z.number().int().min(0).max(5_000_000),
      isFree: z.boolean(),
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
      insert into connectionzabongo_videos (title, description, price, is_free, video_path, thumbnail_path)
      values (${data.title}, ${data.description}, ${data.price}, ${data.isFree}, ${data.videoPath}, ${data.thumbnailPath})
      returning id`;
    return { id: rows[0]!.id as string };
  });

export const adminSetVideoFree = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid(), isFree: z.boolean() }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./session.server");
    await requireAdmin();
    const { db } = await import("./db.server");
    const rows = await db()`
      update connectionzabongo_videos set is_free = ${data.isFree} where id = ${data.id} returning id`;
    if (!rows[0]) throw new Error("Video haipatikani.");
    return { ok: true };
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
