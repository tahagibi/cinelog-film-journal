import { createFileRoute } from "@tanstack/react-router";

function handle(_request: Request) {
  return new Response(null, { status: 410 });
}
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: async ({ request }) => {
        if (new URL(request.url).pathname !== "/api/auth/handle") return handle(request);
        return (await import("@/lib/handle-login.server")).loginByHandle(request);
      },
    },
  },
});
