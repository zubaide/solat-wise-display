import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { db } from "@/server/db.server";
import { getSessionData, isFullAdmin } from "@/server/session.server";
import { emit } from "@/server/events.server";

const Body = z.object({
  event_slide_scale: z.number().int().min(80).max(200),
});

export const Route = createFileRoute("/api/admin/event-slide-scale")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const s = await getSessionData(request);
        if (!s.admin) return new Response("Unauthorized", { status: 401 });
        if (!isFullAdmin(s)) return new Response("Forbidden", { status: 403 });
        let parsed;
        try {
          parsed = Body.parse(await request.json());
        } catch {
          return new Response("Invalid body", { status: 400 });
        }
        db()
          .prepare(
            "UPDATE mosque_settings SET event_slide_scale=@event_slide_scale, updated_at=datetime('now')",
          )
          .run(parsed);
        emit("settings");
        return Response.json({ ok: true });
      },
    },
  },
});
