import { coverUrlForId, validateOpenLibraryCoverUrl } from "../lib/book-cover";
export async function serveBookCover(
  request: Request,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const keys = [...params.keys()];
  if (
    keys.some((key) => !["url", "coverId", "size"].includes(key)) ||
    keys.some((key) => params.getAll(key).length !== 1) ||
    (params.has("url") && keys.length !== 1)
  )
    return new Response("Parâmetros inválidos", { status: 400 });
  let source: string | undefined;
  if (params.has("url"))
    source = validateOpenLibraryCoverUrl(params.get("url")!);
  else {
    const id = params.get("coverId") ?? "",
      size = params.get("size") ?? "L";
    if (/^\d{1,12}$/.test(id) && Number(id) > 0 && ["M", "L"].includes(size))
      source = coverUrlForId(Number(id))?.replace("-L.jpg", `-${size}.jpg`);
  }
  if (!source) return new Response("Capa inválida", { status: 400 });
  try {
    const signal = AbortSignal.timeout(20000);
    let upstream = await fetcher(source, { signal, redirect: "manual" });
    for (let hop = 0; [301, 302, 307, 308].includes(upstream.status); hop++) {
      const destination = upstream.headers.get("location") ?? "";
      if (hop >= 2 || !trustedCoverRedirect(destination))
        return new Response("Redirecionamento de capa inválido", {
          status: 502,
        });
      upstream = await fetcher(destination, { signal, redirect: "manual" });
    }
    if (upstream.status === 404)
      return new Response("Capa não encontrada", { status: 404 });
    if (!upstream.ok) return new Response("Capa indisponível", { status: 502 });
    const type = upstream.headers.get("content-type") ?? "";
    if (!/^image\/(jpeg|png|webp|gif|avif)(;|$)/i.test(type))
      return new Response("Imagem inválida", { status: 502 });
    const bytes = await upstream.arrayBuffer();
    if (bytes.byteLength > 8 * 1024 * 1024 || bytes.byteLength < 32)
      return new Response("Imagem inválida", { status: 502 });
    return new Response(bytes, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Allow-Origin": "*",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(
      "Tempo de resposta da capa excedido ou serviço indisponível",
      { status: 504 },
    );
  }
}

function trustedCoverRedirect(value: string): boolean {
  if (
    /^https:\/\/archive\.org\/download\/l_covers_\d+\/l_covers_\d+_\d+\.zip\/\d+-[SML]\.jpg$/.test(
      value,
    )
  )
    return true;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      /^ia\d+\.us\.archive\.org$/.test(url.hostname) &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.hash &&
      url.pathname === "/view_archive.php" &&
      [...url.searchParams.keys()].length === 2 &&
      /^\/\d+\/items\/l_covers_\d+\/l_covers_\d+_\d+\.zip$/.test(
        url.searchParams.get("archive") ?? "",
      ) &&
      /^\d+-[SML]\.jpg$/.test(url.searchParams.get("file") ?? "")
    );
  } catch {
    return false;
  }
}
