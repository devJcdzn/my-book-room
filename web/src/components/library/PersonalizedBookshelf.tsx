import type { SceneAmbience } from "@/src/types/ambience";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { WebBook, WebBookStatus } from "~/lib/demo";
import {
  MAX_SHELF_PROPS,
  SHELF_PROPS,
  SHELF_PROP_DIMENSIONS,
  libraryMimoUrls,
  type LibraryAppearance,
  type ShelfPropId,
} from "~/lib/library-mimos";
import {
  resolveLibraryPaletteTokens,
  resolveShelfPlankStyle,
  type ResolvedShelfPlank,
} from "~/lib/library-visuals";
import { BOOK_STATUS_LABEL } from "~/lib/room-labels";
import type { SharedBook, SharedLibraryAppearance } from "~/lib/share-dto";
import { BookCover } from "../BookCover";
import {
  ListViewIcon,
  PaletteIcon,
  PlusIcon,
  ShelfViewIcon,
} from "../Icons";

export type BookshelfBook = WebBook | SharedBook;
export type ShelfFilter = "all" | WebBookStatus;

type Props = {
  books: BookshelfBook[];
  appearance: LibraryAppearance | SharedLibraryAppearance;
  ambience?: SceneAmbience;
  deskBookIds?: string[];
  selectedBookId?: string | null;
  readOnly?: boolean;
  compact?: boolean;
  showHeader?: boolean;
  emptyActionLabel?: string;
  onSelectBook?: (bookId: string) => void;
  onAddBook?: () => void;
  onCustomize?: () => void;
  onToggleLights?: () => void;
  onChangeViewMode?: (mode: "shelf" | "list") => void;
};

type ShelfRowItem =
  | { kind: "book"; key: string; book: BookshelfBook }
  | { kind: "prop"; key: string; propId: ShelfPropId };

const STATUS_FILTER_OPTIONS: Array<[ShelfFilter, string]> = [
  ["all", "Todos"],
  ["reading", "Lendo"],
  ["finished", "Lidos"],
  ["want_to_read", "Quero ler"],
];

export function BookshelfWallpaperLayer({
  wallpaperId,
  isDarkSurface,
  ambience = "day",
  lightsOn = true,
  fairyLights = false,
}: {
  wallpaperId: string;
  isDarkSurface: boolean;
  ambience?: SceneAmbience;
  lightsOn?: boolean;
  fairyLights?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const effectiveFairy = fairyLights || wallpaperId === "fairylights";
  const hasGlow =
    lightsOn &&
    (wallpaperId === "vignette" ||
      wallpaperId === "fairylights" ||
      effectiveFairy);

  const stars = useMemo(() => {
    if (wallpaperId !== "starlight") return [];
    return Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 0.61803398875 + 0.13) % 1) * 100,
      y: ((i * 0.38196601125 + 0.07 + (i % 5) * 0.03) % 0.88) * 100,
      r: i % 5 === 0 ? 1.8 : 1.0,
      sparkle: i % 6 === 0,
      alpha: 0.34 + (i % 4) * 0.14,
    }));
  }, [wallpaperId]);

  const beamStop =
    ambience === "night"
      ? isDarkSurface
        ? "rgba(186, 214, 255, 0.20)"
        : "rgba(188, 212, 255, 0.42)"
      : ambience === "sunset"
        ? isDarkSurface
          ? "rgba(255, 190, 128, 0.22)"
          : "rgba(255, 214, 162, 0.56)"
        : isDarkSurface
          ? "rgba(255, 234, 196, 0.15)"
          : "rgba(255, 253, 240, 0.62)";

  return (
    <div className="lib-wallpaper-layer" aria-hidden="true">
      <div
        className={`lib-wallpaper-depth ${isDarkSurface ? "is-dark" : "is-light"}`}
      />

      {wallpaperId === "knit" && (
        <svg className="lib-wallpaper-svg" width="100%" height="100%">
          <defs>
            <pattern
              id={`knit-${uid}`}
              width="24"
              height="14"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="12"
                y1="0"
                x2="12"
                y2="14"
                stroke={
                  isDarkSurface
                    ? "rgba(0,0,0,0.18)"
                    : "rgba(72,48,30,0.05)"
                }
                strokeWidth="1.4"
              />
              <path
                d="M3 0 Q6 6 12 10"
                fill="none"
                stroke={
                  isDarkSurface
                    ? "rgba(255,240,220,0.08)"
                    : "rgba(255,252,246,0.5)"
                }
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <path
                d="M21 0 Q18 6 12 10"
                fill="none"
                stroke={
                  isDarkSurface
                    ? "rgba(0,0,0,0.24)"
                    : "rgba(84,54,32,0.085)"
                }
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#knit-${uid})`} />
        </svg>
      )}

      {wallpaperId === "linen" && (
        <div
          className="lib-wallpaper-linen"
          style={{
            backgroundImage: isDarkSurface
              ? "linear-gradient(90deg, rgba(255,246,234,0.035) 1px, transparent 1px), linear-gradient(0deg, rgba(0,0,0,0.14) 1px, transparent 1px)"
              : "linear-gradient(90deg, rgba(50,37,31,0.04) 1px, transparent 1px), linear-gradient(0deg, rgba(255,255,255,0.42) 1px, transparent 1px)",
          }}
        />
      )}

      {wallpaperId === "dots" && (
        <div
          className="lib-wallpaper-dots"
          style={{
            backgroundImage: isDarkSurface
              ? "radial-gradient(rgba(255,244,228,0.11) 1.4px, transparent 1.4px)"
              : "radial-gradient(rgba(50,37,31,0.09) 1.4px, transparent 1.4px)",
          }}
        />
      )}

      {wallpaperId === "stripes" && (
        <div className="lib-wallpaper-boiserie">
          <div
            className="lib-boiserie-panel"
            style={{
              borderColor: isDarkSurface
                ? "rgba(0,0,0,0.24)"
                : "rgba(50,37,31,0.08)",
              boxShadow: isDarkSurface
                ? "inset 0 0 0 1px rgba(255,246,234,0.055)"
                : "inset 0 0 0 1px rgba(255,255,255,0.44)",
            }}
          />
          <div
            className="lib-boiserie-panel"
            style={{
              borderColor: isDarkSurface
                ? "rgba(0,0,0,0.24)"
                : "rgba(50,37,31,0.08)",
              boxShadow: isDarkSurface
                ? "inset 0 0 0 1px rgba(255,246,234,0.055)"
                : "inset 0 0 0 1px rgba(255,255,255,0.44)",
            }}
          />
        </div>
      )}

      {wallpaperId === "botanical" && (
        <svg
          className="lib-wallpaper-svg lib-wallpaper-botanical"
          viewBox="0 0 400 400"
          preserveAspectRatio="none"
        >
          <g
            fill={
              isDarkSurface
                ? "rgba(8,12,9,0.34)"
                : ambience === "sunset"
                  ? "rgba(86,56,36,0.08)"
                  : "rgba(42,54,40,0.075)"
            }
          >
            <path d="M-10,20 Q60,10 120,75 Q50,80 -10,20 Z" />
            <path d="M20,-5 Q85,25 110,100 Q45,75 20,-5 Z" />
            <path d="M-15,65 Q50,70 105,120 Q40,125 -15,65 Z" />
            <path d="M410,95 Q335,105 285,160 Q355,165 410,95 Z" />
            <path d="M405,140 Q345,155 305,205 Q365,200 405,140 Z" />
          </g>
        </svg>
      )}

      {wallpaperId === "starlight" && (
        <svg
          className="lib-wallpaper-svg"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <defs>
            <radialGradient id={`star-glow-${uid}`} cx="22%" cy="12%" r="65%">
              <stop
                offset="0%"
                stopColor={
                  isDarkSurface
                    ? "rgba(182, 206, 250, 0.16)"
                    : "rgba(164, 178, 228, 0.18)"
                }
              />
              <stop offset="100%" stopColor="rgba(0,0,0,0)" />
            </radialGradient>
          </defs>
          <rect width="100" height="100" fill={`url(#star-glow-${uid})`} />
          {stars.map((s, idx) => {
            const rgb = isDarkSurface ? "245, 240, 220" : "98, 92, 128";
            return (
              <g key={idx}>
                {s.sparkle && (
                  <>
                    <line
                      x1={s.x - 1.6}
                      y1={s.y}
                      x2={s.x + 1.6}
                      y2={s.y}
                      stroke={`rgba(${rgb}, ${s.alpha * 0.7})`}
                      strokeWidth="0.3"
                    />
                    <line
                      x1={s.x}
                      y1={s.y - 1.6}
                      x2={s.x}
                      y2={s.y + 1.6}
                      stroke={`rgba(${rgb}, ${s.alpha * 0.7})`}
                      strokeWidth="0.3"
                    />
                  </>
                )}
                <circle
                  cx={s.x}
                  cy={s.y}
                  r={s.r * 0.38}
                  fill={`rgba(${rgb}, ${s.alpha})`}
                />
              </g>
            );
          })}
        </svg>
      )}

      {wallpaperId === "sunbeam" && (
        <svg
          className="lib-wallpaper-svg lib-wallpaper-sunbeam"
          viewBox="0 0 400 400"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient
              id={`beam-${uid}`}
              x1="15%"
              y1="0%"
              x2="75%"
              y2="100%"
            >
              <stop offset="0%" stopColor={beamStop} />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>
          </defs>
          <polygon points="16,0 144,0 336,400 168,400" fill={`url(#beam-${uid})`} />
          <polygon points="184,0 264,0 400,280 360,400" fill={`url(#beam-${uid})`} />
        </svg>
      )}

      {wallpaperId === "vignette" && !lightsOn && (
        <div
          className="lib-wallpaper-vignette-off"
          style={{
            background: isDarkSurface
              ? "radial-gradient(circle at 50% 25%, rgba(0,0,0,0.02), rgba(0,0,0,0.34))"
              : "radial-gradient(circle at 50% 25%, rgba(50,37,31,0), rgba(50,37,31,0.09))",
          }}
        />
      )}

      {hasGlow && (
        <div
          className="lib-wallpaper-warm-glow"
          style={{
            background:
              wallpaperId === "vignette"
                ? isDarkSurface
                  ? "radial-gradient(circle at 50% 18%, rgba(255, 212, 152, 0.24) 0%, rgba(255, 226, 182, 0.08) 46%, rgba(0,0,0,0.22) 100%)"
                  : "radial-gradient(circle at 50% 18%, rgba(255, 248, 224, 0.65) 0%, rgba(255, 253, 244, 0.24) 48%, rgba(50,37,31,0.07) 100%)"
                : isDarkSurface
                  ? "radial-gradient(circle at 50% 42%, rgba(255, 206, 134, 0.14), rgba(0,0,0,0.14))"
                  : "radial-gradient(circle at 50% 42%, rgba(255, 236, 194, 0.30), rgba(50,37,31,0.03))",
          }}
        />
      )}
    </div>
  );
}

export function BookshelfPlankWeb({
  plank,
  fairyLights,
  lightsOn,
  isDarkSurface,
  compact = false,
}: {
  plank: ResolvedShelfPlank;
  fairyLights: boolean;
  lightsOn: boolean;
  isDarkSurface: boolean;
  compact?: boolean;
}) {
  const swags = compact ? 4 : 5;
  const perSwag = 3;
  const bulbs = useMemo(() => {
    if (!fairyLights) return [];
    const list: Array<{ x: number; y: number; group: 0 | 1 }> = [];
    const startX = 4;
    const endX = 96;
    const span = (endX - startX) / swags;
    const sag = 8;
    const baseY = 2;
    let idx = 0;
    for (let i = 0; i < swags; i++) {
      const x0 = startX + i * span;
      for (let j = 1; j <= perSwag; j++) {
        const t = j / (perSwag + 1);
        const x = x0 + t * span;
        const y =
          2 * (1 - t) * t * (baseY + sag) +
          ((1 - t) * (1 - t) + t * t) * baseY;
        list.push({ x, y, group: (idx % 2) as 0 | 1 });
        idx++;
      }
    }
    return list;
  }, [fairyLights, swags]);

  const wirePath = useMemo(() => {
    if (!fairyLights) return "";
    const startX = 4;
    const endX = 96;
    const span = (endX - startX) / swags;
    let d = `M ${startX} 2`;
    for (let i = 0; i < swags; i++) {
      const x0 = startX + i * span;
      const x1 = x0 + span;
      d += ` Q ${x0 + span * 0.5} 10 ${x1} 2`;
    }
    return d;
  }, [fairyLights, swags]);

  return (
    <div className="lib-plank-wrap" aria-hidden="true">
      <div
        className="lib-plank-top"
        style={{
          background: `linear-gradient(180deg, ${plank.front} 0%, ${plank.top} 100%)`,
        }}
      />
      <div
        className="lib-plank-front"
        style={{
          backgroundColor: plank.front,
          borderTopColor: plank.rim,
        }}
      >
        {plank.woodGrain && <div className="lib-plank-grain" />}
      </div>
      <div
        className="lib-plank-shadow"
        style={{
          background: `linear-gradient(180deg, ${plank.shadow} 0%, transparent 100%)`,
        }}
      >
        <span
          className="lib-plank-bracket is-left"
          style={{ backgroundColor: plank.front }}
        />
        <span
          className="lib-plank-bracket is-right"
          style={{ backgroundColor: plank.front }}
        />
      </div>

      {fairyLights && (
        <div
          className={`lib-fairy-garland ${lightsOn ? "is-lit" : "is-unlit"} ${isDarkSurface ? "is-dark" : ""}`}
        >
          <svg
            className="lib-fairy-wire"
            viewBox="0 0 100 18"
            preserveAspectRatio="none"
          >
            <path
              d={wirePath}
              fill="none"
              stroke="rgba(45, 32, 24, 0.45)"
              strokeWidth="0.65"
            />
          </svg>
          {bulbs.map((b, i) => (
            <span
              key={i}
              className={`lib-fairy-bulb group-${b.group}`}
              style={{
                left: `${b.x}%`,
                top: `${(b.y / 18) * 100}%`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function ShelfMimoSprite({
  propId,
  lightsOn = true,
  interactive = false,
  scale = 1,
  onToggleLights,
}: {
  propId: ShelfPropId;
  lightsOn?: boolean;
  interactive?: boolean;
  scale?: number;
  onToggleLights?: () => void;
}) {
  const dim = SHELF_PROP_DIMENSIONS[propId];
  const def = SHELF_PROPS.find((p) => p.id === propId);
  const label = def?.label ?? propId;
  const isLightProp = propId === "candle" || propId === "lamp";
  const w = Math.round(dim.width * scale);
  const h = Math.round(dim.height * scale);

  const inner = (
    <span
      className={`lib-mimo-inner is-${propId} ${lightsOn ? "is-lit" : ""}`}
      style={{ width: w, height: h }}
    >
      <img
        src={libraryMimoUrls[propId]}
        alt={interactive ? "" : label}
        width={w}
        height={h}
      />
      {propId === "candle" && lightsOn && (
        <span className="lib-mimo-flame" aria-hidden="true" />
      )}
      {propId === "lamp" && lightsOn && (
        <span className="lib-mimo-lamp-glow" aria-hidden="true" />
      )}
      {propId === "mug" && (
        <span className="lib-mimo-steam" aria-hidden="true" />
      )}
    </span>
  );

  if (interactive && isLightProp && onToggleLights) {
    return (
      <button
        type="button"
        className="lib-mimo-btn"
        aria-label={`${label}: ${lightsOn ? "apagar luzes da estante" : "acender luzes da estante"}`}
        aria-pressed={lightsOn}
        title={`${label} — clique para ${lightsOn ? "apagar" : "acender"} as luzes`}
        onClick={onToggleLights}
      >
        {inner}
      </button>
    );
  }

  return (
    <span className="lib-mimo-static" title={label}>
      {inner}
    </span>
  );
}

export function PersonalizedBookshelf({
  books,
  appearance,
  ambience = "day",
  deskBookIds = [],
  selectedBookId = null,
  readOnly = false,
  compact = false,
  showHeader = true,
  emptyActionLabel = "Adicionar livro",
  onSelectBook,
  onAddBook,
  onCustomize,
  onToggleLights,
  onChangeViewMode,
}: Props) {
  const [filter, setFilter] = useState<ShelfFilter>("all");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(compact ? 360 : 760);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) {
        setContainerWidth((prev) => (Math.abs(w - prev) > 8 ? w : prev));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const viewMode: "shelf" | "list" =
    "viewMode" in appearance && appearance.viewMode === "list"
      ? "list"
      : "shelf";

  const hasStatusData = books.some((b) => "status" in b && Boolean(b.status));

  const filteredBooks = useMemo(() => {
    if (filter === "all" || !hasStatusData) return books;
    return books.filter((b) => "status" in b && b.status === filter);
  }, [books, filter, hasStatusData]);

  const { tokens, isDarkSurface } = useMemo(
    () => resolveLibraryPaletteTokens(appearance.backgroundId, ambience),
    [appearance.backgroundId, ambience],
  );

  const plank = useMemo(
    () =>
      resolveShelfPlankStyle(
        appearance.backgroundId,
        appearance.shelfStyleId,
        ambience,
      ),
    [appearance.backgroundId, appearance.shelfStyleId, ambience],
  );

  const fairyLightsActive =
    appearance.fairyLights || appearance.wallpaperId === "fairylights";

  // Build shelf rows interleaving books with the selected mimos (.webp)
  const shelfRows = useMemo(() => {
    const itemSlotWidth = compact ? 74 : 90;
    const usableWidth = Math.max(240, containerWidth - 32);
    const maxItemsPerRow = Math.max(3, Math.floor(usableWidth / itemSlotWidth));

    const propsList = appearance.shelfProps.slice(0, MAX_SHELF_PROPS);
    const combined: ShelfRowItem[] = [];
    const totalBooks = filteredBooks.length;

    if (totalBooks === 0) {
      propsList.forEach((propId) => {
        combined.push({ kind: "prop", key: `prop-${propId}`, propId });
      });
    } else {
      // Interleave mimos organically across shelves (first near start/end, others spaced)
      const insertPositions = new Map<number, ShelfPropId[]>();
      propsList.forEach((propId, idx) => {
        const targetIndex = Math.min(
          totalBooks,
          Math.round(((idx + 1) / (propsList.length + 1)) * totalBooks),
        );
        const list = insertPositions.get(targetIndex) ?? [];
        list.push(propId);
        insertPositions.set(targetIndex, list);
      });

      filteredBooks.forEach((book, idx) => {
        const before = insertPositions.get(idx);
        if (before) {
          before.forEach((propId) =>
            combined.push({ kind: "prop", key: `prop-${propId}`, propId }),
          );
        }
        combined.push({ kind: "book", key: `book-${book.id}`, book });
      });
      const tail = insertPositions.get(totalBooks);
      if (tail) {
        tail.forEach((propId) =>
          combined.push({ kind: "prop", key: `prop-${propId}`, propId }),
        );
      }
    }

    const rows: ShelfRowItem[][] = [];
    for (let i = 0; i < combined.length; i += maxItemsPerRow) {
      rows.push(combined.slice(i, i + maxItemsPerRow));
    }
    if (rows.length === 0) rows.push([]);
    return rows;
  }, [filteredBooks, appearance.shelfProps, containerWidth, compact]);

  const themeVars = {
    "--lib-bg": tokens.background,
    "--lib-surface": tokens.surface,
    "--lib-muted-surface": tokens.mutedSurface,
    "--lib-text": tokens.text,
    "--lib-muted-text": tokens.mutedText,
    "--lib-border": tokens.border,
    "--lib-shelf": tokens.shelf,
    "--lib-accent": tokens.accent,
  } as React.CSSProperties;

  return (
    <section
      ref={containerRef}
      className={`lib-stage-container ${isDarkSurface ? "is-dark-surface" : "is-light-surface"} ${compact ? "is-compact" : ""}`}
      style={themeVars}
      aria-label={appearance.libraryName || "Biblioteca personalizada"}
    >
      <BookshelfWallpaperLayer
        wallpaperId={appearance.wallpaperId}
        isDarkSurface={isDarkSurface}
        ambience={ambience}
        lightsOn={appearance.lightsOn}
        fairyLights={fairyLightsActive}
      />

      <div className="lib-stage-inner">
        {showHeader && (
          <header className="lib-stage-header">
            <div className="lib-stage-title-group">
              <h2 className="lib-stage-title">
                {appearance.libraryName || "Minha Biblioteca"}
              </h2>
              <span className="lib-stage-count tabular-nums">
                {books.length} {books.length === 1 ? "livro" : "livros"}
              </span>
            </div>

            {!readOnly && (
              <div className="lib-stage-actions">
                {onChangeViewMode && (
                  <div
                    className="lib-view-toggle"
                    role="group"
                    aria-label="Modo de visualização da estante"
                  >
                    <button
                      type="button"
                      className={`lib-icon-pill ${viewMode === "shelf" ? "is-active" : ""}`}
                      aria-pressed={viewMode === "shelf"}
                      title="Visualização em estante"
                      onClick={() => onChangeViewMode("shelf")}
                    >
                      <ShelfViewIcon />
                      <span>Estante</span>
                    </button>
                    <button
                      type="button"
                      className={`lib-icon-pill ${viewMode === "list" ? "is-active" : ""}`}
                      aria-pressed={viewMode === "list"}
                      title="Visualização em lista"
                      onClick={() => onChangeViewMode("list")}
                    >
                      <ListViewIcon />
                      <span>Lista</span>
                    </button>
                  </div>
                )}

                {onCustomize && (
                  <button
                    type="button"
                    className="lib-action-btn"
                    onClick={onCustomize}
                  >
                    <PaletteIcon />
                    <span>Personalizar</span>
                  </button>
                )}

                {onAddBook && (
                  <button
                    type="button"
                    className="lib-action-btn is-accent"
                    onClick={onAddBook}
                  >
                    <PlusIcon />
                    <span>Livro</span>
                  </button>
                )}
              </div>
            )}
          </header>
        )}

        {hasStatusData && (
          <div
            className="lib-filter-row"
            role="group"
            aria-label="Filtrar livros por status"
          >
            {STATUS_FILTER_OPTIONS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`lib-filter-chip ${filter === id ? "is-active" : ""}`}
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {viewMode === "list" && !readOnly ? (
          <div className="lib-list-view">
            {filteredBooks.length === 0 ? (
              <div className="lib-empty-box">
                <p>Nenhum livro neste filtro.</p>
                {onAddBook && (
                  <button
                    type="button"
                    className="lib-action-btn is-accent"
                    onClick={onAddBook}
                  >
                    <PlusIcon />
                    <span>{emptyActionLabel}</span>
                  </button>
                )}
              </div>
            ) : (
              filteredBooks.map((book) => {
                const total = book.totalPages;
                const current =
                  "currentPage" in book && typeof book.currentPage === "number"
                    ? book.currentPage
                    : 0;
                const pct = total > 0 ? Math.round((current / total) * 100) : 0;
                const isSelected = selectedBookId === book.id;
                const onDesk = deskBookIds.includes(book.id);

                return (
                  <button
                    key={book.id}
                    type="button"
                    className={`lib-list-card ${isSelected ? "is-selected" : ""}`}
                    onClick={() => onSelectBook?.(book.id)}
                  >
                    <BookCover
                      title={book.title}
                      coverColor={book.coverColor}
                      coverUrl={book.coverUrl}
                      size="sm"
                    />
                    <div className="lib-list-info">
                      <div className="lib-list-top">
                        <strong>{book.title}</strong>
                        {"status" in book && book.status && (
                          <span className="lib-status-tag">
                            {BOOK_STATUS_LABEL[book.status]}
                          </span>
                        )}
                      </div>
                      <span className="lib-list-author">
                        {book.author}
                        {onDesk ? " · Na mesa 3D" : ""}
                      </span>
                      {total > 0 && (
                        <div className="lib-list-progress">
                          <div className="lib-progress-track">
                            <div
                              className="lib-progress-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="tabular-nums">
                            {current}/{total}
                          </span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="lib-shelves-stack">
            {shelfRows.map((row, rowIndex) => {
              const rowBooks = row.filter(
                (i): i is Extract<ShelfRowItem, { kind: "book" }> =>
                  i.kind === "book",
              );
              const lastBookId =
                rowBooks.length > 1
                  ? rowBooks[rowBooks.length - 1].book.id
                  : undefined;

              return (
                <div key={rowIndex} className="lib-single-shelf">
                  <div className="lib-shelf-items">
                    {row.map((item) => {
                      if (item.kind === "prop") {
                        return (
                          <div key={item.key} className="lib-shelf-prop-slot">
                            <ShelfMimoSprite
                              propId={item.propId}
                              lightsOn={appearance.lightsOn}
                              interactive={Boolean(onToggleLights)}
                              scale={compact ? 0.82 : 0.96}
                              onToggleLights={onToggleLights}
                            />
                          </div>
                        );
                      }

                      const b = item.book;
                      const isSelected = selectedBookId === b.id;
                      const onDesk = deskBookIds.includes(b.id);
                      const hasProgress =
                        "currentPage" in b &&
                        typeof b.currentPage === "number" &&
                        b.totalPages > 0;
                      const pct = hasProgress
                        ? Math.round(
                            ((b.currentPage as number) / b.totalPages) * 100,
                          )
                        : 0;
                      const lean = b.id === lastBookId && !isSelected;

                      return (
                        <button
                          key={item.key}
                          type="button"
                          className={`lib-shelf-book-btn ${isSelected ? "is-selected" : ""} ${lean ? "is-leaning" : ""}`}
                          onClick={() => onSelectBook?.(b.id)}
                          aria-pressed={isSelected}
                          title={`${b.title} — ${b.author}${onDesk ? " (Na mesa 3D)" : ""}`}
                        >
                          {onDesk && (
                            <span
                              className="lib-desk-bookmark"
                              title="Livro na mesa 3D"
                              aria-label="Na mesa 3D"
                            />
                          )}
                          <BookCover
                            title={b.title}
                            author={b.author}
                            coverColor={b.coverColor}
                            coverUrl={b.coverUrl}
                            size={compact ? "sm" : "md"}
                          />
                          {hasProgress && (
                            <span
                              className="lib-shelf-book-bar"
                              aria-hidden="true"
                            >
                              <span style={{ width: `${pct}%` }} />
                            </span>
                          )}
                        </button>
                      );
                    })}

                    {!readOnly &&
                      onAddBook &&
                      rowIndex === shelfRows.length - 1 && (
                        <button
                          type="button"
                          className="lib-shelf-add-slot"
                          onClick={onAddBook}
                          title="Adicionar livro à prateleira"
                        >
                          <PlusIcon />
                          <span>Adicionar</span>
                        </button>
                      )}
                  </div>

                  <BookshelfPlankWeb
                    plank={plank}
                    fairyLights={fairyLightsActive}
                    lightsOn={appearance.lightsOn}
                    isDarkSurface={isDarkSurface}
                    compact={compact}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
