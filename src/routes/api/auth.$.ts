import { createFileRoute } from "@tanstack/react-router";

function handle(_request: Request) {
  return new Response(null, { status: 410 });
}
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
});
