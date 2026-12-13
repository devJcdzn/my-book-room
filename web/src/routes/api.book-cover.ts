import { createFileRoute } from "@tanstack/react-router";
import { serveBookCover } from "~/server/book-cover";
export const Route = createFileRoute("/api/book-cover")({
  server: { handlers: { GET: ({ request }) => serveBookCover(request) } },
});
