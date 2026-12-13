import { createFileRoute, notFound } from "@tanstack/react-router";
import {
  SharedRoomNotFound,
  SharedRoomShowcase,
} from "~/components/hub/SharedRoomShowcase";
import { normalizeHandle, validHandle } from "~/lib/share-dto";
import { getSharedRoom } from "~/server/shared-rooms";

export const Route = createFileRoute("/$handle")({
  loader: async ({ params }) => {
    const raw = params.handle ?? "";
    if (!raw.startsWith("@")) {
      throw notFound();
    }
    const handle = normalizeHandle(raw);
    if (!validHandle(handle)) {
      throw notFound();
    }
    const record = await getSharedRoom({ data: handle });
    if (!record) throw notFound();
    return record;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `Quarto de ${loaderData.dto.publicProfile.displayName} (@${loaderData.dto.publicProfile.handle}) · Nookly`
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
        content: loaderData
          ? `Visite a sala 3D e a biblioteca com ${loaderData.dto.displayedBooks.length} livros de @${loaderData.dto.publicProfile.handle} no Nookly.`
          : "Um cantinho de leitura em 3D para explorar no Nookly.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
  component: HandleRoomPage,
  notFoundComponent: SharedRoomNotFound,
});

function HandleRoomPage() {
  const record = Route.useLoaderData();
  return <SharedRoomShowcase record={record} />;
}
