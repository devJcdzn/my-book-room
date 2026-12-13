import { createReadStream } from "node:fs";
import {
  access,
  copyFile,
  cp,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const panelDirectory = path.dirname(fileURLToPath(import.meta.url));
const carouselDirectory = path.resolve(panelDirectory, "..");
const catalogFile = path.join(carouselDirectory, "carrosseis.json");
const galleryFile = path.join(carouselDirectory, "index.html");
const iCloudDriveDirectory = path.join(
  os.homedir(),
  "Library",
  "Mobile Documents",
  "com~apple~CloudDocs",
);
const exportDirectory = path.join(iCloudDriveDirectory, "Nookly", "Carrosséis");
const trashDirectory = path.join(os.homedir(), ".Trash");
const host = "127.0.0.1";
const port = Number(process.env.NOOKLY_CAROUSEL_PORT || 4173);

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
};

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
    this.publicMessage = message;
  }
}

function isInside(directory, candidate) {
  const relative = path.relative(directory, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function resolveInside(directory, relativePath) {
  const candidate = path.resolve(directory, relativePath);
  if (!isInside(directory, candidate)) {
    throw new HttpError(400, "invalid_path", "O caminho solicitado não é válido.");
  }
  return candidate;
}

function assertCarouselId(id) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new HttpError(400, "invalid_id", "O carrossel selecionado não é válido.");
  }
}

function localDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Sao_Paulo",
    year: "numeric",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

function revisionFor(raw) {
  return createHash("sha256").update(raw).digest("hex");
}

async function loadCatalog() {
  const raw = await readFile(catalogFile, "utf8");
  const data = JSON.parse(raw);
  if (!Array.isArray(data.carousels)) {
    throw new Error("O catálogo não contém uma lista de carrosséis.");
  }
  return { data, raw, revision: revisionFor(raw) };
}

async function saveCatalog(data) {
  data.updatedAt = localDate();
  await writeAtomically(catalogFile, JSON.stringify(data, null, 2) + "\n");
}

async function writeAtomically(file, contents) {
  const temporaryFile = file + ".panel-" + process.pid + "-" + Date.now();
  try {
    await writeFile(temporaryFile, contents, { flag: "wx" });
    await rename(temporaryFile, file);
  } catch (error) {
    await rm(temporaryFile, { force: true }).catch(() => {});
    throw error;
  }
}

async function pathExists(file) {
  try {
    await access(file);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function isDirectory(directory) {
  try {
    return (await stat(directory)).isDirectory();
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

function sourceFor(carousel) {
  const version = carousel.versions?.at(-1);
  if (!version?.href) return { version: null, directory: null };

  const viewerPath = new URL(version.href, "http://127.0.0.1").pathname;
  const relativeViewerPath = decodeURIComponent(viewerPath).replace(/^\/+/, "");
  const viewerFile = resolveInside(carouselDirectory, relativeViewerPath);
  return { version, directory: path.dirname(viewerFile) };
}

async function slidesFor(carousel) {
  const source = sourceFor(carousel);
  if (!source.directory || !(await isDirectory(source.directory))) {
    return { ...source, slides: [] };
  }

  const files = await readdir(source.directory, { withFileTypes: true });
  const slides = files
    .filter((file) => file.isFile() && /^slide-\d+\.png$/i.test(file.name))
    .map((file) => file.name)
    .sort((left, right) => {
      const leftNumber = Number(left.match(/\d+/)[0]);
      const rightNumber = Number(right.match(/\d+/)[0]);
      return leftNumber - rightNumber;
    });

  return { ...source, slides };
}

async function publicCarousel(carousel) {
  const source = await slidesFor(carousel);
  const exportedDirectory = resolveInside(exportDirectory, carousel.id);

  return {
    ...carousel,
    publicationStatus:
      carousel.publicationStatus === "published" ? "published" : "unpublished",
    publishedAt: carousel.publishedAt || null,
    sourceAvailable: source.slides.length > 0,
    availableSlides: source.slides.length,
    expectedSlides: Number(carousel.slideCount) || source.slides.length,
    sourceVersion: source.version?.label || "Última versão",
    sourceDirectoryExists: source.directory ? await isDirectory(source.directory) : false,
    exported: await isDirectory(exportedDirectory),
  };
}

async function catalogPayload() {
  const catalog = await loadCatalog();
  const cloudAvailable = await isDirectory(iCloudDriveDirectory);
  const carousels = await Promise.all(catalog.data.carousels.map(publicCarousel));

  return {
    carousels,
    cloudAvailable,
    destination: "iCloud Drive/Nookly/Carrosséis",
    updatedAt: catalog.data.updatedAt || null,
    revision: catalog.revision,
  };
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 64_000) {
      throw new HttpError(413, "body_too_large", "O pedido enviado é muito grande.");
    }
  }
  if (!raw) return {};

  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, "invalid_json", "Não consegui ler os dados enviados.");
  }
}

function requireFreshCatalog(body, catalog) {
  if (body.revision && body.revision !== catalog.revision) {
    throw new HttpError(
      409,
      "catalog_changed",
      "O catálogo mudou fora do painel. Atualize a lista antes de continuar.",
    );
  }
}

function findCarousel(data, id) {
  assertCarouselId(id);
  const index = data.carousels.findIndex((carousel) => carousel.id === id);
  if (index < 0) {
    throw new HttpError(404, "carousel_not_found", "Esse carrossel não está mais no catálogo.");
  }
  return { carousel: data.carousels[index], index };
}

function normalizeHashtags(values) {
  if (!Array.isArray(values)) {
    throw new HttpError(400, "invalid_hashtags", "Informe as hashtags como uma lista.");
  }

  const hashtags = values
    .map((value) => String(value).trim())
    .filter(Boolean)
    .map((value) => value.startsWith("#") ? value : "#" + value.replace(/^#+/, ""));

  if (hashtags.length > 40 || hashtags.some((value) => value.length > 60)) {
    throw new HttpError(400, "invalid_hashtags", "Revise a quantidade ou o tamanho das hashtags.");
  }
  return hashtags;
}

function readJsonArray(source, marker) {
  const markerIndex = source.lastIndexOf(marker);
  const start = source.indexOf("[", markerIndex + marker.length);
  if (markerIndex < 0 || start < 0) {
    throw new Error("Não encontrei a lista de carrosséis da galeria.");
  }

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === "\"") inString = false;
      continue;
    }
    if (character === "\"") inString = true;
    else if (character === "[") depth += 1;
    else if (character === "]") {
      depth -= 1;
      if (depth === 0) {
        return { start, end: index + 1, value: JSON.parse(source.slice(start, index + 1)) };
      }
    }
  }
  throw new Error("A lista de carrosséis da galeria está incompleta.");
}

function removeCarouselFromGallery(html, id, nextCount) {
  const marker = "const config=";
  const config = readJsonArray(html, marker);
  const item = config.value.find((entry) => entry.id === id);
  if (!item?.dialog) {
    throw new Error("Não encontrei o carrossel selecionado na galeria.");
  }

  const cardToken = "data-open=\"" + item.dialog + "\"";
  const cardPosition = html.indexOf(cardToken);
  const cardStart = html.lastIndexOf("<article", cardPosition);
  const cardClose = html.indexOf("</article>", cardPosition);
  if (cardPosition < 0 || cardStart < 0 || cardClose < 0) {
    throw new Error("Não consegui remover o carrossel da galeria.");
  }

  let updated = html.slice(0, cardStart) + html.slice(cardClose + "</article>".length);
  const dialogToken = "id=\"" + item.dialog + "\"";
  const dialogPosition = updated.indexOf(dialogToken);
  const dialogStart = updated.lastIndexOf("<dialog", dialogPosition);
  const dialogClose = updated.indexOf("</dialog>", dialogPosition);
  if (dialogPosition < 0 || dialogStart < 0 || dialogClose < 0) {
    throw new Error("Não consegui remover a prévia do carrossel da galeria.");
  }
  updated =
    updated.slice(0, dialogStart) +
    updated.slice(dialogClose + "</dialog>".length);

  const updatedConfig = readJsonArray(updated, marker);
  const remaining = updatedConfig.value.filter((entry) => entry.id !== id);
  updated =
    updated.slice(0, updatedConfig.start) +
    JSON.stringify(remaining) +
    updated.slice(updatedConfig.end);

  updated = updated.replace(
    /(<div class="collection"><b>)\d+(<\/b> peças na coleção<\/div>)/,
    "$1" + nextCount + "$2",
  );
  updated = updated.replace(
    /(<span>Atualizado em )\d{2}\/\d{2}\/\d{4}(<\/span>)/,
    "$1" + localDate().split("-").reverse().join("/") + "$2",
  );
  return updated;
}

function uniqueTrashPath(label) {
  const safeLabel = label.replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/^-+|-+$/g, "");
  return path.join(trashDirectory, "Nookly-" + safeLabel + "-" + Date.now());
}

async function moveToTrash(source, label) {
  if (!(await pathExists(source))) return null;
  await mkdir(trashDirectory, { recursive: true });
  const destination = uniqueTrashPath(label);

  try {
    await rename(source, destination);
  } catch (error) {
    if (error.code !== "EXDEV") throw error;
    try {
      await cp(source, destination, { recursive: true });
      await rm(source, { recursive: true });
    } catch (copyError) {
      await rm(destination, { recursive: true, force: true }).catch(() => {});
      throw copyError;
    }
  }
  return { source, destination };
}

async function restoreFromTrash(move) {
  if (!move) return;
  await mkdir(path.dirname(move.source), { recursive: true });
  await rename(move.destination, move.source);
}

function carouselText(carousel) {
  const hashtags = Array.isArray(carousel.hashtags) ? carousel.hashtags.join(" ") : "";
  const caption = carousel.caption || "";
  return [
    carousel.title || carousel.id,
    "",
    "Legenda",
    caption,
    "",
    "Hashtags",
    hashtags,
    "",
  ].join("\n");
}

async function exportCarousel(carousel, replaceExisting) {
  if (!(await isDirectory(iCloudDriveDirectory))) {
    throw new HttpError(503, "icloud_unavailable", "O iCloud Drive não está disponível neste Mac.");
  }

  const source = await slidesFor(carousel);
  if (!source.slides.length) {
    throw new HttpError(
      409,
      "source_missing",
      "Os arquivos originais deste carrossel não estão disponíveis na pasta.",
    );
  }

  await mkdir(exportDirectory, { recursive: true });
  const target = resolveInside(exportDirectory, carousel.id);
  const targetExists = await pathExists(target);
  if (targetExists && !replaceExisting) {
    throw new HttpError(
      409,
      "already_exported",
      "Já existe um pacote deste carrossel no iCloud Drive.",
    );
  }

  const staging = path.join(
    exportDirectory,
    "." + carousel.id + ".pending-" + process.pid + "-" + Date.now(),
  );
  await mkdir(staging);
  const copiedSlides = [];
  const failedSlides = [];
  try {
    for (const name of source.slides) {
      try {
        await copyFile(path.join(source.directory, name), path.join(staging, name));
        copiedSlides.push(name);
      } catch {
        failedSlides.push(name);
      }
    }
    await writeFile(path.join(staging, "legenda.txt"), carouselText(carousel), "utf8");

    if (!copiedSlides.length) {
      throw new HttpError(500, "export_failed", "Não consegui copiar os slides. Tente novamente.");
    }

    const expectedSlides = Number(carousel.slideCount) || source.slides.length;
    const partial = copiedSlides.length < expectedSlides || failedSlides.length > 0;
    let previousExport = null;
    try {
      if (targetExists) {
        previousExport = await moveToTrash(target, "copia-iCloud-" + carousel.id);
      }
      await rename(staging, target);
    } catch (error) {
      await restoreFromTrash(previousExport).catch(() => {});
      throw error;
    }

    return {
      copiedSlides,
      failedSlides,
      expectedSlides,
      partial,
      destination: "iCloud Drive/Nookly/Carrosséis/" + carousel.id,
    };
  } catch (error) {
    await rm(staging, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

async function deleteCarousel(catalog, id) {
  const { carousel, index } = findCarousel(catalog.data, id);
  const originalDirectory = resolveInside(carouselDirectory, id);
  const exportedDirectory = resolveInside(exportDirectory, id);
  const originalGallery = await readFile(galleryFile, "utf8");
  const updatedData = structuredClone(catalog.data);
  updatedData.carousels.splice(index, 1);
  updatedData.updatedAt = localDate();
  const updatedGallery = removeCarouselFromGallery(
    originalGallery,
    id,
    updatedData.carousels.length,
  );

  const catalogTemporary = catalogFile + ".panel-" + process.pid + "-" + Date.now();
  const galleryTemporary = galleryFile + ".panel-" + process.pid + "-" + Date.now();
  await writeFile(catalogTemporary, JSON.stringify(updatedData, null, 2) + "\n", { flag: "wx" });
  await writeFile(galleryTemporary, updatedGallery, { flag: "wx" });

  const moved = [];
  let catalogReplaced = false;
  let galleryReplaced = false;
  try {
    const originalMove = await moveToTrash(originalDirectory, "original-" + id);
    if (originalMove) moved.push(originalMove);
    const exportMove = await moveToTrash(exportedDirectory, "iCloud-" + id);
    if (exportMove) moved.push(exportMove);
    await rename(catalogTemporary, catalogFile);
    catalogReplaced = true;
    await rename(galleryTemporary, galleryFile);
    galleryReplaced = true;
  } catch (error) {
    await rm(catalogTemporary, { force: true }).catch(() => {});
    await rm(galleryTemporary, { force: true }).catch(() => {});
    if (catalogReplaced) {
      await writeAtomically(catalogFile, catalog.raw).catch(() => {});
    }
    if (galleryReplaced) {
      await writeAtomically(galleryFile, originalGallery).catch(() => {});
    }
    for (const move of moved.reverse()) {
      await restoreFromTrash(move).catch(() => {});
    }
    throw error;
  }

  return {
    title: carousel.title || carousel.id,
    movedToTrash: moved.map((move) => move.destination),
  };
}

async function serveFile(response, root, relativePath) {
  const file = resolveInside(root, relativePath);
  const fileInfo = await stat(file);
  if (!fileInfo.isFile()) {
    throw new HttpError(404, "file_not_found", "O arquivo solicitado não foi encontrado.");
  }
  response.writeHead(200, {
    "Cache-Control": "no-store",
    "Content-Length": fileInfo.size,
    "Content-Type": contentTypes[path.extname(file).toLowerCase()] || "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
  });
  createReadStream(file).pipe(response);
}

async function handleRequest(request, response) {
  try {
    const url = new URL(request.url, "http://" + host + ":" + port);
    if (request.method === "GET" && url.pathname === "/api/carousels") {
      sendJson(response, 200, await catalogPayload());
      return;
    }

    const apiMatch = url.pathname.match(/^\/api\/carousels\/([^/]+)\/(hashtags|publication|export)$/);
    if (apiMatch && ["PATCH", "POST"].includes(request.method)) {
      const id = decodeURIComponent(apiMatch[1]);
      const body = await readJsonBody(request);
      const catalog = await loadCatalog();
      requireFreshCatalog(body, catalog);
      const { carousel } = findCarousel(catalog.data, id);

      if (apiMatch[2] === "hashtags") {
        carousel.hashtags = normalizeHashtags(body.hashtags);
        await saveCatalog(catalog.data);
        sendJson(response, 200, await catalogPayload());
        return;
      }

      if (apiMatch[2] === "publication") {
        const published = body.published === true;
        carousel.publicationStatus = published ? "published" : "unpublished";
        if (published) carousel.publishedAt = localDate();
        else delete carousel.publishedAt;
        await saveCatalog(catalog.data);
        sendJson(response, 200, await catalogPayload());
        return;
      }

      const exportResult = await exportCarousel(carousel, body.replace === true);
      sendJson(response, 200, { ...(await catalogPayload()), exportResult });
      return;
    }

    const deleteMatch = url.pathname.match(/^\/api\/carousels\/([^/]+)$/);
    if (request.method === "DELETE" && deleteMatch) {
      const id = decodeURIComponent(deleteMatch[1]);
      const body = await readJsonBody(request);
      const catalog = await loadCatalog();
      requireFreshCatalog(body, catalog);
      const deletion = await deleteCarousel(catalog, id);
      sendJson(response, 200, { ...(await catalogPayload()), deletion });
      return;
    }

    if (request.method === "GET" && url.pathname.startsWith("/files/")) {
      const relativePath = decodeURIComponent(url.pathname.slice("/files/".length));
      await serveFile(response, carouselDirectory, relativePath);
      return;
    }

    if (request.method === "GET") {
      const relativePath = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      if (!["index.html", "styles.css", "app.js"].includes(relativePath)) {
        throw new HttpError(404, "file_not_found", "A página solicitada não foi encontrada.");
      }
      await serveFile(response, panelDirectory, relativePath);
      return;
    }

    throw new HttpError(405, "method_not_allowed", "Essa ação não está disponível.");
  } catch (error) {
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    sendJson(response, status, {
      code: error.code || "server_error",
      error: error.publicMessage || "A operação falhou. Confira os arquivos e tente novamente.",
    });
  }
}

const server = createServer(handleRequest);
server.listen(port, host, () => {
  console.log("Painel local: http://" + host + ":" + port);
  console.log("Destino: iCloud Drive/Nookly/Carrosséis");
});
