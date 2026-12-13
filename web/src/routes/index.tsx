import { FLOOR_PALETTES, WALL_PALETTES } from "@/src/types/room-customization";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookCover } from "~/components/BookCover";
import { CloseIcon, SearchIcon } from "~/components/Icons";
import { themeLabel } from "~/lib/room-labels";
import { roomPreviewUrl } from "~/lib/room-models";
import {
  normalizeHandle,
  validHandle,
  type HubListResponse,
  type HubRoomSummary,
} from "~/lib/share-dto";
import { listHubRooms } from "~/server/shared-rooms";

const APP_DOWNLOAD_URL = "https://www.nooklyapp.site/";
const PAGE_SIZE = 12;

const THEME_FILTERS: Array<{ id: string; label: string }> = [
  { id: "all", label: "Todas" },
  { id: "isometric", label: "Original" },
  { id: "botanic", label: "Botânica" },
  { id: "atelier", label: "Ateliê" },
  { id: "library", label: "Biblioteca" },
  { id: "observatory", label: "Observatório" },
  { id: "teahouse", label: "Casa de Chá" },
];

function paletteSwatch(
  id: string,
  list: ReadonlyArray<{ id: string; previewColor?: string }>,
  fallback: string,
): string {
  return list.find((item) => item.id === id)?.previewColor ?? fallback;
}

export const Route = createFileRoute("/")({
  loader: async () => {
    return listHubRooms({ data: { limit: PAGE_SIZE, offset: 0 } });
  },
  head: () => ({
    meta: [
      { title: "Nookly · Cantinhos de leitura em 3D" },
      {
        property: "og:title",
        content: "Nookly · Cantinhos de leitura em 3D",
      },
      {
        property: "og:description",
        content:
          "Visite salas 3D e bibliotecas compartilhadas por leitores do Nookly direto no navegador.",
      },
    ],
  }),
  component: HubExplorePage,
});

function HubExplorePage() {
  const initial = Route.useLoaderData();
  const navigate = useNavigate();

  const [data, setData] = useState<HubListResponse>(initial);
  const [queryInput, setQueryInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [themeFilter, setThemeFilter] = useState("all");
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [slowLoading, setSlowLoading] = useState(false);
  const requestSeq = useRef(0);

  useEffect(() => {
    setData(initial);
  }, [initial]);

  const directHandle = useMemo(() => {
    const candidate = normalizeHandle(queryInput);
    return validHandle(candidate) ? candidate : null;
  }, [queryInput]);

  const hasActiveFilters = Boolean(appliedQuery.trim() || themeFilter !== "all");

  const runFetch = async (
    nextQuery: string,
    nextTheme: string,
    offset = 0,
    append = false,
  ) => {
    const seq = ++requestSeq.current;
    if (append) {
      setLoadingMore(true);
    } else {
      setRefreshing(true);
    }
    const slowTimer = window.setTimeout(() => {
      if (requestSeq.current === seq) setSlowLoading(true);
    }, 2000);

    try {
      const response = await listHubRooms({
        data: {
          query: nextQuery.trim() || undefined,
          themeId: nextTheme === "all" ? undefined : nextTheme,
          limit: PAGE_SIZE,
          offset,
        },
      });
      if (requestSeq.current !== seq) return;
      setData((prev) =>
        append
          ? {
              ...response,
              rooms: [...prev.rooms, ...response.rooms],
            }
          : response,
      );
    } catch {
      if (requestSeq.current !== seq) return;
      setData((prev) => ({
        ...prev,
        error: "Não foi possível carregar os cantinhos da comunidade agora.",
      }));
    } finally {
      window.clearTimeout(slowTimer);
      if (requestSeq.current === seq) {
        setRefreshing(false);
        setLoadingMore(false);
        setSlowLoading(false);
      }
    }
  };

  const handleSubmitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = queryInput.trim();
    if (trimmed.startsWith("@") && directHandle) {
      void navigate({
        to: "/$handle",
        params: { handle: `@${directHandle}` },
      });
      return;
    }
    setAppliedQuery(trimmed);
    void runFetch(trimmed, themeFilter, 0, false);
  };

  const handleSelectTheme = (nextTheme: string) => {
    setThemeFilter(nextTheme);
    void runFetch(appliedQuery, nextTheme, 0, false);
  };

  const handleClearFilters = () => {
    setQueryInput("");
    setAppliedQuery("");
    setThemeFilter("all");
    void runFetch("", "all", 0, false);
  };

  const showcaseMatchesFilters = useMemo(() => {
    if (themeFilter !== "all" && data.showcase.themeId !== themeFilter) {
      return false;
    }
    if (!appliedQuery.trim()) return true;
    const needle = normalizeHandle(appliedQuery);
    return (
      data.showcase.handle.includes(needle) ||
      data.showcase.displayName.toLowerCase().includes(needle) ||
      data.showcase.libraryName.toLowerCase().includes(needle)
    );
  }, [appliedQuery, data.showcase, themeFilter]);

  const isDirectHandleSubmit = queryInput.trim().startsWith("@") && Boolean(directHandle);

  return (
    <main className="apple-hub-page">
      <section className="apple-hero reveal-item" aria-label="Explorar cantinhos">
        <h1>Cantinhos de leitura em 3D</h1>
        <p className="apple-hero-lead">
          Visite salas e bibliotecas compartilhadas por leitores do Nookly,
          direto no navegador.
        </p>

        <form className="apple-spotlight" onSubmit={handleSubmitSearch}>
          <span className="apple-spotlight-icon" aria-hidden="true">
            <SearchIcon />
          </span>
          <input
            type="search"
            className="apple-spotlight-input"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Buscar @usuário, leitor ou estante"
            aria-label="Buscar cantinhos ou abrir um @usuário"
          />
          {queryInput ? (
            <button
              type="button"
              className="apple-spotlight-clear"
              aria-label="Limpar busca"
              onClick={() => {
                setQueryInput("");
                if (appliedQuery) {
                  setAppliedQuery("");
                  void runFetch("", themeFilter, 0, false);
                }
              }}
            >
              <CloseIcon />
            </button>
          ) : null}
          <button
            type="submit"
            className="apple-spotlight-btn"
            disabled={refreshing}
          >
            {isDirectHandleSubmit ? `Visitar` : "Buscar"}
          </button>
        </form>

        {directHandle && !queryInput.trim().startsWith("@") ? (
          <div className="apple-direct-shortcut">
            <Link
              to="/$handle"
              params={{ handle: `@${directHandle}` }}
              className="apple-inline-pill"
            >
              Abrir /@{directHandle} diretamente →
            </Link>
          </div>
        ) : null}

        <div className="apple-filter-scroller">
          <div
            className="apple-filter-track"
            role="tablist"
            aria-label="Filtrar por coleção"
          >
            {THEME_FILTERS.map((item) => {
              const active = themeFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`apple-filter-pill ${active ? "is-active" : ""}`}
                  onClick={() => handleSelectTheme(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {data.error ? (
        <div className="apple-error-banner reveal-item" role="alert">
          <div>
            <strong>{data.error}</strong>
            <p>Você ainda pode explorar a sala demonstrativa oficial.</p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void runFetch(appliedQuery, themeFilter, 0, false)}
            disabled={refreshing}
          >
            Tentar novamente
          </button>
        </div>
      ) : null}

      {showcaseMatchesFilters ? (
        <section
          className="apple-featured-wrap reveal-item"
          style={{ animationDelay: "70ms" }}
          aria-label="Sala em destaque"
        >
          <FeaturedShowcaseCard room={data.showcase} />
        </section>
      ) : null}

      <section
        className="apple-community reveal-item"
        style={{ animationDelay: "130ms" }}
        aria-label="Cantinhos da comunidade"
      >
        <div className="apple-section-head">
          <div>
            <h2>Comunidade</h2>
            <p className="muted-copy">
              {data.total > 0
                ? `${data.total} ${data.total === 1 ? "cantinho público" : "cantinhos públicos"}`
                : "Salas compartilhadas publicamente pelo app Nookly"}
            </p>
          </div>
          {refreshing ? (
            <span className="apple-status-chip" aria-live="polite">
              {slowLoading ? "Carregando…" : "Atualizando…"}
            </span>
          ) : null}
        </div>

        {refreshing && data.rooms.length === 0 ? (
          <div className="apple-grid" aria-busy="true">
            {Array.from({ length: 3 }, (_, idx) => (
              <div key={idx} className="apple-room-card is-skeleton">
                <div className="apple-skeleton-media" />
                <div className="apple-skeleton-body">
                  <div className="apple-skeleton-line is-wide" />
                  <div className="apple-skeleton-line is-short" />
                </div>
              </div>
            ))}
          </div>
        ) : data.rooms.length > 0 ? (
          <>
            <div className="apple-grid">
              {data.rooms.map((room, index) => (
                <HubRoomCard key={room.handle} room={room} index={index} />
              ))}
            </div>

            {data.hasMore ? (
              <div className="hub-pagination">
                <button
                  type="button"
                  className="apple-pill-secondary"
                  disabled={loadingMore}
                  onClick={() =>
                    void runFetch(
                      appliedQuery,
                      themeFilter,
                      data.rooms.length,
                      true,
                    )
                  }
                >
                  {loadingMore ? "Carregando…" : "Carregar mais cantinhos"}
                </button>
              </div>
            ) : null}
          </>
        ) : hasActiveFilters ? (
          <div className="apple-empty-surface">
            <h3>
              Nenhum cantinho encontrado
              {appliedQuery.trim() ? ` para “${appliedQuery.trim()}”` : ""}
            </h3>
            <p className="muted-copy">
              Tente outro termo, mude a coleção ou abra o link direto se o
              cantinho estiver compartilhado apenas por link.
            </p>
            <div className="apple-empty-actions">
              <button
                type="button"
                className="apple-pill-secondary"
                onClick={handleClearFilters}
              >
                Limpar filtros
              </button>
              {directHandle ? (
                <Link
                  to="/$handle"
                  params={{ handle: `@${directHandle}` }}
                  className="apple-pill-primary"
                >
                  Abrir /@{directHandle}
                </Link>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="apple-empty-surface">
            <h3>Os primeiros cantinhos aparecem aqui</h3>
            <p className="muted-copy">
              No app Nookly, toque em <strong>Compartilhar</strong>, escolha{" "}
              <strong>Link 3D</strong> e ative{" "}
              <strong>Listar no Hub público</strong> para compartilhar sua sala
              e estante com outros leitores.
            </p>
            <div className="apple-empty-actions">
              <Link
                to="/$handle"
                params={{ handle: `@${data.showcase.handle}` }}
                className="apple-pill-primary"
              >
                Explorar sala demo
              </Link>
              <a
                href={APP_DOWNLOAD_URL}
                target="_blank"
                rel="noreferrer"
                className="apple-pill-secondary"
              >
                Conhecer o Nookly ↗
              </a>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

function FeaturedShowcaseCard({ room }: { room: HubRoomSummary }) {
  const wallColor = paletteSwatch(room.wallPaletteId, WALL_PALETTES, "#A7B595");
  const floorColor = paletteSwatch(
    room.floorPaletteId,
    FLOOR_PALETTES,
    "#C89E68",
  );

  return (
    <Link
      to="/$handle"
      params={{ handle: `@${room.handle}` }}
      className="apple-featured-card"
    >
      <div className="apple-featured-media">
        <img
          src={roomPreviewUrl(room.themeId)}
          alt={`Sala 3D de ${room.displayName}`}
        />
        <div className="apple-media-overlay">
          <span className="apple-glass-tag">{themeLabel(room.themeId)}</span>
          <span className="apple-glass-dots" aria-hidden="true">
            <span style={{ background: wallColor }} />
            <span style={{ background: floorColor }} />
          </span>
        </div>
      </div>

      <div className="apple-featured-content">
        <span className="apple-eyebrow">Sala demonstrativa</span>

        <div className="apple-featured-titles">
          <h2>Quarto de {room.displayName}</h2>
          <p className="apple-submeta">
            @{room.handle} · {room.libraryName || "Biblioteca"}
          </p>
        </div>

        <p className="apple-featured-desc">
          Gire a sala em 3D, alterne entre dia, ocaso e noite, acenda a
          luminária e abra os livros na estante.
        </p>

        {room.featuredCovers.length > 0 ? (
          <div className="apple-cover-strip" aria-label="Livros em destaque">
            {room.featuredCovers.slice(0, 4).map((cover, idx) => (
              <BookCover
                key={`${cover.title}-${idx}`}
                title={cover.title}
                author={cover.author}
                coverColor={cover.coverColor}
                coverUrl={cover.coverUrl}
                size="sm"
              />
            ))}
          </div>
        ) : null}

        <div className="apple-featured-footer">
          <span className="muted-small tabular-nums">
            {room.bookCount} {room.bookCount === 1 ? "livro" : "livros"}
            {room.readingCount > 0 ? ` · ${room.readingCount} lendo` : ""}
            {room.completedCount > 0 ? ` · ${room.completedCount} lidos` : ""}
          </span>
          <span className="apple-pill-primary is-compact">
            Explorar em 3D →
          </span>
        </div>
      </div>
    </Link>
  );
}

function HubRoomCard({
  room,
  index,
}: {
  room: HubRoomSummary;
  index: number;
}) {
  const wallColor = paletteSwatch(room.wallPaletteId, WALL_PALETTES, "#E8D6BC");
  const floorColor = paletteSwatch(
    room.floorPaletteId,
    FLOOR_PALETTES,
    "#C89E68",
  );

  return (
    <Link
      to="/$handle"
      params={{ handle: `@${room.handle}` }}
      className="apple-room-card reveal-item"
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
    >
      <div className="apple-room-media">
        <img
          src={roomPreviewUrl(room.themeId)}
          alt={`Quarto 3D de ${room.displayName}`}
          loading="lazy"
        />
        <div className="apple-media-overlay">
          <span className="apple-glass-tag">{themeLabel(room.themeId)}</span>
          <span className="apple-glass-dots" aria-hidden="true">
            <span style={{ background: wallColor }} />
            <span style={{ background: floorColor }} />
          </span>
        </div>
      </div>

      <div className="apple-room-body">
        <div className="apple-room-identity">
          <div className="apple-avatar" aria-hidden="true">
            {room.displayName.slice(0, 1).toUpperCase()}
          </div>
          <div className="apple-room-text">
            <h3>{room.displayName}</h3>
            <p className="muted-small">
              @{room.handle} · {room.libraryName || "Biblioteca"}
            </p>
          </div>
        </div>

        {room.featuredCovers.length > 0 ? (
          <div className="apple-cover-strip">
            {room.featuredCovers.slice(0, 4).map((cover, idx) => (
              <BookCover
                key={`${room.handle}-${idx}`}
                title={cover.title}
                author={cover.author}
                coverColor={cover.coverColor}
                coverUrl={cover.coverUrl}
                size="sm"
              />
            ))}
          </div>
        ) : (
          <p className="muted-small apple-empty-books-copy">
            Sala 3D pronta para visita
          </p>
        )}

        <div className="apple-room-footer">
          <span className="muted-small tabular-nums">
            {room.bookCount} {room.bookCount === 1 ? "livro" : "livros"}
            {room.readingCount > 0 ? ` · ${room.readingCount} lendo` : ""}
          </span>
          <span className="apple-room-visit">Visitar →</span>
        </div>
      </div>
    </Link>
  );
}
