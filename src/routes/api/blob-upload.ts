import { createFileRoute } from "@tanstack/react-router";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";

const VIDEO_PATH = /^videos\/[A-Za-z0-9._-]{1,150}$/;
const THUMB_PATH = /^thumbnails\/[A-Za-z0-9._-]{1,150}$/;

export const Route = createFileRoute("/api/blob-upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: HandleUploadBody;
        try {
          body = (await request.json()) as HandleUploadBody;
        } catch {
          return Response.json({ error: "Invalid body" }, { status: 400 });
        }
        try {
          const result = await handleUpload({
            body,
            request,
            onBeforeGenerateToken: async (pathname) => {
              // Session cookies are SameSite=None for the preview iframe, so reject
              // cross-site requests explicitly before issuing an upload token.
              if (request.headers.get("sec-fetch-site") !== "same-origin") {
                throw new Error("Forbidden");
              }
              const { requireAdmin } = await import("@/lib/session.server");
              const admin = await requireAdmin();
              if (VIDEO_PATH.test(pathname)) {
                return {
                  allowedContentTypes: ["video/mp4", "video/webm", "video/quicktime", "video/x-matroska"],
                  maximumSizeInBytes: 2 * 1024 * 1024 * 1024,
                  addRandomSuffix: true,
                  tokenPayload: JSON.stringify({ adminId: admin.id }),
                };
              }
              if (THUMB_PATH.test(pathname)) {
                return {
                  allowedContentTypes: ["image/jpeg", "image/png", "image/webp"],
                  maximumSizeInBytes: 5 * 1024 * 1024,
                  addRandomSuffix: true,
                  tokenPayload: JSON.stringify({ adminId: admin.id }),
                };
              }
              throw new Error("Invalid upload path");
            },
            onUploadCompleted: async () => {},
          });
          return Response.json(result);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Upload failed";
          const status = /Unauthorized|Forbidden/.test(message) ? 403 : 400;
          return Response.json({ error: message }, { status });
        }
      },
    },
  },
});
