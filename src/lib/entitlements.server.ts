import type { Sql } from "./db.server";

export type AccessReason = "free" | "admin" | "video" | "subscription";

// The one rule for who may watch a video. The video page and the media stream both use it.
export async function videoAccessReason(
  sql: Sql,
  userId: string,
  isAdmin: boolean,
  videoId: string,
): Promise<AccessReason | null> {
  const [row] = await sql`
    select v.is_free,
      exists (
        select 1 from connectionzabongo_video_access a
        where a.user_id = ${userId} and a.video_id = v.id and a.status = 'paid'
      ) as has_video,
      exists (
        select 1 from connectionzabongo_subscriptions s
        where s.user_id = ${userId} and s.expires_at > now()
      ) as has_subscription
    from connectionzabongo_videos v
    where v.id = ${videoId}`;
  if (!row) return null;
  if (row.is_free) return "free";
  if (isAdmin) return "admin";
  if (row.has_video) return "video";
  if (row.has_subscription) return "subscription";
  return null;
}
