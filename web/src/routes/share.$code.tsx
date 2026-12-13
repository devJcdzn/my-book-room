import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import {
  SharedRoomNotFound,
  SharedRoomShowcase,
} from "~/components/hub/SharedRoomShowcase";
import {
  SHOWCASE_HANDLE,
  normalizeHandle,
  validHandle,
} from "~/lib/share-dto";
import { getSharedRoom } from "~/server/shared-rooms";

export const Route = createFileRoute("/share/$code")({
  loader: async ({ params }) => {
    const code = (params.code ?? "").trim();
    if (code === "nookly-demo") {
      throw redirect({
        to: "/$handle",
        params: { handle: `@${SHOWCASE_HANDLE}` },
      });
    }
    const normalized = normalizeHandle(code);
    if (validHandle(normalized)) {
      throw redirect({
        to: "/$handle",
        params: { handle: `@${normalized}` },
      });
    }
    const record = await getSharedRoom({ data: code });
    if (!record) throw notFound();
    return record;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `Quarto de ${loaderData.dto.publicProfile.displayName} · Nookly`
          : "Cantinho indisponível · Nookly",
      },
      {
        property: "og:title",
        content: loaderData
          ? `Explore o quarto 3D de ${loaderData.dto.publicProfile.displayName}`
          : "Cantinho indisponível · Nookly",
      },
      {
        property: "og:description",
        content: "Um cantinho de leitura em 3D para explorar no Nookly.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
  component: LegacySharePage,
  notFoundComponent: SharedRoomNotFound,
});

function LegacySharePage() {
  const record = Route.useLoaderData();
  return <SharedRoomShowcase record={record} />;
}
