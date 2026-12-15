import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookCover } from "~/components/BookCover";
import {
  AutoAmbienceIcon,
  BookIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronUpIcon,
  CloseIcon,
  LampIcon,
  MoonIcon,
  ResetIcon,
  ShareIcon,
  SidebarIcon,
  SunIcon,
  SunsetIcon,
} from "~/components/Icons";
import { PersonalizedBookshelf } from "~/components/library/PersonalizedBookshelf";
import {
  Room3DViewer,
  type Room3DViewerHandle,
  type RoomSceneHit,
} from "~/components/room/Room3DViewer";
import {
  AMBIENCE_LABELS,
  SCENE_AMBIENCE_LABEL,
  useResolvedAmbience,
} from "~/lib/ambience";
import type { WebAmbience } from "~/lib/demo";
import { defaultLibraryAppearance } from "~/lib/library-mimos";
import { pieceDisplayName, surfaceDisplayName } from "~/lib/piece-labels";
import { BOOK_STATUS_LABEL, finishLabel, themeLabel } from "~/lib/room-labels";
import type { HubRoomRecord, SharedBook } from "~/lib/share-dto";

const APP_DOWNLOAD_URL = "https://www.nooklyapp.site/";

export function SharedRoomNotFound() {
  return (
    <main className="page-shell centered-state">
      <div className="state-card apple-state-card">
        <span className="apple-eyebrow">Cantinho indisponível</span>
        <h1>Este cantinho não está disponível</h1>
        <p>
          O link pode estar incorreto ou o leitor retirou a sala do ar. Explore
          outros cantinhos ou visite a sala demonstrativa oficial.
        </p>
        <div className="state-actions">
          <Link to="/" className="apple-pill-primary">
            Explorar cantinhos
          </Link>
          <Link
            to="/$handle"
            params={{ handle: "@nookly" }}
            className="apple-pill-secondary"
          >
            Ver sala demo
          </Link>
        </div>
      </div>
    </main>
  );
}

export function SharedRoomShowcase({ record }: { record: HubRoomRecord }) {
  const { dto, isShowcase } = record;
  const viewerRef = useRef<Room3DViewerHandle | null>(null);

  const [ambienceMode, setAmbienceMode] = useState<WebAmbience>(
    dto.roomAppearance.ambienceMode,
  );
  const [isLampOn, setIsLampOn] = useState(dto.roomAppearance.isLampOn);
  const [shelfLightsOn, setShelfLightsOn] = useState(
    dto.libraryAppearance?.lightsOn ?? true,
  );
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const libraryVisible = dto.libraryVisible !== false;
  const [desktopDrawerOpen, setDesktopDrawerOpen] = useState(libraryVisible);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const dragStartYRef = useRef<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setAmbienceMode(dto.roomAppearance.ambienceMode);
    setIsLampOn(dto.roomAppearance.isLampOn);
    setShelfLightsOn(dto.libraryAppearance?.lightsOn ?? true);
    setSelectedBookId(null);
    setSelectedPieceId(null);
    setMobileSheetOpen(false);
    setSheetDragY(0);
    setCopied(false);
  }, [
    dto.code,
    dto.roomAppearance.ambienceMode,
    dto.roomAppearance.isLampOn,
    dto.libraryAppearance?.lightsOn,
  ]);

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileSheetOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileSheetOpen]);

  const resolvedAmbience = useResolvedAmbience(ambienceMode);

  const sharedLibraryAppearance = useMemo(
    () => ({
      ...(dto.libraryAppearance ?? defaultLibraryAppearance()),
      libraryName:
        dto.libraryAppearance?.libraryName?.trim() ||
        `Biblioteca de ${dto.publicProfile.displayName}`,
      lightsOn: shelfLightsOn,
    }),
    [dto.libraryAppearance, dto.publicProfile.displayName, shelfLightsOn],
  );

  const selectedBook: SharedBook | null = useMemo(
    () => dto.displayedBooks.find((b) => b.id === selectedBookId) ?? null,
    [dto.displayedBooks, selectedBookId],
  );

  const selectedPiece = useMemo(
    () => dto.layout.pieces.find((p) => p.id === selectedPieceId) ?? null,
    [dto.layout.pieces, selectedPieceId],
  );

  const dockPreviewBooks = useMemo(() => {
    const desk = dto.deskBookIds
      .map((id) => dto.displayedBooks.find((b) => b.id === id))
      .filter((b): b is SharedBook => Boolean(b));
    if (desk.length >= 3) return desk.slice(0, 3);
    const seen = new Set(desk.map((b) => b.id));
    const extra = dto.displayedBooks.filter((b) => !seen.has(b.id));
    return [...desk, ...extra].slice(0, 3);
  }, [dto.deskBookIds, dto.displayedBooks]);

  const handleSelectHit = (hit: RoomSceneHit | null) => {
    if (!libraryVisible || !hit) {
      setSelectedBookId(null);
      setSelectedPieceId(null);
      return;
    }
    if (hit.bookId) {
      setSelectedBookId(hit.bookId);
      setSelectedPieceId(null);
      setDesktopDrawerOpen(true);
      setMobileSheetOpen(true);
      return;
    }
    setSelectedBookId(null);
    setSelectedPieceId(hit.pieceId);
    setDesktopDrawerOpen(true);
    setMobileSheetOpen(true);
  };

  const handleCopyLink = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleSheetTouchStart = (event: React.TouchEvent) => {
    dragStartYRef.current = event.touches[0]?.clientY ?? null;
  };

  const handleSheetTouchMove = (event: React.TouchEvent) => {
    if (dragStartYRef.current === null) return;
    const currentY = event.touches[0]?.clientY ?? dragStartYRef.current;
    const delta = Math.max(0, currentY - dragStartYRef.current);
    setSheetDragY(delta);
  };

  const handleSheetTouchEnd = () => {
    if (sheetDragY > 80) {
      setMobileSheetOpen(false);
    }
    setSheetDragY(0);
    dragStartYRef.current = null;
  };

  const ambienceButtons: Array<{
    id: WebAmbience;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: "auto", label: AMBIENCE_LABELS.auto, icon: <AutoAmbienceIcon /> },
    { id: "day", label: AMBIENCE_LABELS.day, icon: <SunIcon /> },
    { id: "sunset", label: AMBIENCE_LABELS.sunset, icon: <SunsetIcon /> },
    { id: "night", label: AMBIENCE_LABELS.night, icon: <MoonIcon /> },
  ];

  const panelContent = selectedBook ? (
    <div className="panel-body inspector-enter" key={`book-${selectedBook.id}`}>
      <div className="inspector-nav-bar">
        <button
          type="button"
          className="apple-back-inline"
          onClick={() => setSelectedBookId(null)}
        >
          <ChevronLeftIcon />
          <span>Voltar à estante</span>
        </button>
      </div>

      <div className="apple-inspector-card">
        <div className="inspector-book-hero">
          <BookCover
            title={selectedBook.title}
            author={selectedBook.author}
            coverColor={selectedBook.coverColor}
            coverUrl={selectedBook.coverUrl}
            size="md"
          />
          <div className="inspector-book-meta">
            {selectedBook.status && (
              <span className={`status-pill is-${selectedBook.status}`}>
                {BOOK_STATUS_LABEL[selectedBook.status]}
              </span>
            )}
            <h2>{selectedBook.title}</h2>
            <p className="muted-copy">{selectedBook.author}</p>
            <p className="muted-small tabular-nums">
              {selectedBook.totalPages > 0
                ? `${selectedBook.totalPages} páginas`
                : "Páginas não informadas"}
            </p>
          </div>
        </div>

        {selectedBook.currentPage !== undefined &&
          selectedBook.totalPages > 0 && (
            <div className="inspector-block">
              <div className="field-head">
                <span className="field-label">Progresso compartilhado</span>
                <span className="progress-num tabular-nums">
                  {selectedBook.currentPage}/{selectedBook.totalPages} págs
                </span>
              </div>
              <div className="sage-track">
                <div
                  className="sage-fill"
                  style={{
                    width: `${Math.round((selectedBook.currentPage / selectedBook.totalPages) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}
      </div>

      <div className="apple-inspector-cta">
        <h3>Crie seu cantinho de leitura</h3>
        <p>
          Organize seus livros, acompanhe suas páginas e compartilhe sua sala 3D
          pelo Nookly.
        </p>
        <div className="apple-inspector-cta-actions">
          <a
            href={APP_DOWNLOAD_URL}
            target="_blank"
            rel="noreferrer"
            className="apple-pill-primary is-block"
          >
            Obter o app Nookly ↗
          </a>
          <Link to="/" className="apple-pill-secondary is-block">
            Explorar outros cantinhos
          </Link>
        </div>
      </div>
    </div>
  ) : selectedPiece ? (
    <div
      className="panel-body inspector-enter"
      key={`piece-${selectedPiece.id}`}
    >
      <div className="inspector-nav-bar">
        <button
          type="button"
          className="apple-back-inline"
          onClick={() => setSelectedPieceId(null)}
        >
          <ChevronLeftIcon />
          <span>Voltar à estante</span>
        </button>
      </div>
      <div className="apple-inspector-card">
        <span className="apple-eyebrow">Peça do ambiente</span>
        <h2>{pieceDisplayName(selectedPiece)}</h2>
        <dl className="piece-meta-grid">
          <div>
            <dt>Coleção</dt>
            <dd>{themeLabel(selectedPiece.modelId)}</dd>
          </div>
          <div>
            <dt>Acabamento</dt>
            <dd>{finishLabel(selectedPiece.finish)}</dd>
          </div>
          <div>
            <dt>Posição</dt>
            <dd>{surfaceDisplayName(selectedPiece.surface)}</dd>
          </div>
        </dl>
      </div>
    </div>
  ) : (
    <div className="panel-bookshelf-fill">
      <PersonalizedBookshelf
        books={dto.displayedBooks}
        appearance={sharedLibraryAppearance}
        ambience={resolvedAmbience}
        deskBookIds={dto.deskBookIds}
        selectedBookId={selectedBookId}
        readOnly
        compact
        onSelectBook={(bookId) => {
          setSelectedBookId(bookId);
          setSelectedPieceId(null);
        }}
        onToggleLights={() => setShelfLightsOn((v) => !v)}
      />

      <div className="apple-drawer-footer">
        <a
          href={APP_DOWNLOAD_URL}
          target="_blank"
          rel="noreferrer"
          className="apple-pill-primary is-block is-compact"
        >
          Montar meu cantinho no Nookly ↗
        </a>
      </div>
    </div>
  );

  return (
    <main
      className={`immersive-room-shell is-ambience-${resolvedAmbience} ${libraryVisible && desktopDrawerOpen ? "has-desktop-drawer" : "is-full-canvas"}`}
    >
      {/* Full-bleed 3D Stage */}
      <section className="immersive-stage" aria-label="Sala 3D interativa">
        <Room3DViewer
          ref={viewerRef}
          layout={dto.layout}
          books={dto.displayedBooks}
          deskBookIds={dto.deskBookIds}
          wallPaletteId={dto.roomAppearance.wallPaletteId}
          floorPaletteId={dto.roomAppearance.floorPaletteId}
          rugPaletteId={dto.roomAppearance.rugPaletteId}
          bookcasePaletteId={dto.roomAppearance.bookcasePaletteId}
          windowStyleId={dto.roomAppearance.windowStyleId}
          posterFrameId={dto.roomAppearance.posterFrameId}
          pictureFrameStyleId={dto.roomAppearance.pictureFrameStyleId}
          catId={dto.roomAppearance.catId}
          petPresence={dto.roomAppearance.petPresence}
          ambienceMode={ambienceMode}
          isLampOn={isLampOn}
          themeId={dto.roomAppearance.themeId}
          selectedBookId={selectedBookId}
          selectedPieceId={selectedPieceId}
          onSelectHit={handleSelectHit}
        />
      </section>

      {/* Top Floating iOS Frosted Glass Bar */}
      <header className="immersive-topbar">
        <div className="immersive-identity-pill glass-surface">
          <Link
            to="/"
            className="immersive-back-btn"
            aria-label="Voltar para o Hub"
            title="Explorar cantinhos"
          >
            <ChevronLeftIcon />
          </Link>
          <div className="immersive-avatar" aria-hidden="true">
            {dto.publicProfile.displayName.slice(0, 1).toUpperCase()}
          </div>
          <div className="immersive-identity-copy">
            <h1>Quarto de {dto.publicProfile.displayName}</h1>
            <p>
              @{dto.publicProfile.handle}
              {isShowcase ? " · Demo" : ""}
            </p>
          </div>
        </div>

        <div className="immersive-actions-cluster">
          <div
            className="glass-segmented"
            role="group"
            aria-label="Iluminação do ambiente"
          >
            {ambienceButtons.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`glass-seg-btn ${ambienceMode === opt.id ? "is-active" : ""}`}
                aria-pressed={ambienceMode === opt.id}
                aria-label={opt.label}
                title={opt.label}
                onClick={() => setAmbienceMode(opt.id)}
              >
                {opt.icon}
                <span className="glass-seg-label">{opt.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`glass-icon-pill ${isLampOn ? "is-lamp-on" : ""}`}
            aria-pressed={isLampOn}
            aria-label={isLampOn ? "Apagar luminária" : "Acender luminária"}
            title={isLampOn ? "Luminária acesa" : "Luminária apagada"}
            onClick={() => setIsLampOn((v) => !v)}
          >
            <LampIcon />
          </button>

          <button
            type="button"
            className="glass-icon-pill"
            aria-label="Resetar câmera"
            title="Resetar câmera"
            onClick={() => viewerRef.current?.resetCamera()}
          >
            <ResetIcon />
          </button>

          <button
            type="button"
            className={`glass-action-pill immersive-share-btn ${copied ? "is-copied" : ""}`}
            onClick={() => void handleCopyLink()}
            aria-label={copied ? "Link copiado" : "Copiar link do cantinho"}
          >
            {copied ? <CheckIcon /> : <ShareIcon />}
            <span className="immersive-share-label">
              {copied ? "Copiado" : "Compartilhar"}
            </span>
          </button>

          {libraryVisible && <button
            type="button"
            className={`glass-action-pill desktop-drawer-toggle ${desktopDrawerOpen ? "is-active" : ""}`}
            aria-pressed={desktopDrawerOpen}
            onClick={() => setDesktopDrawerOpen((v) => !v)}
          >
            <SidebarIcon />
            <span>{desktopDrawerOpen ? "Ocultar" : "Estante"}</span>
          </button>}
        </div>
      </header>

      {/* Copied Link Toast */}
      <div
        className={`immersive-copied-toast glass-surface ${copied ? "is-visible" : ""}`}
        role="status"
        aria-live="polite"
      >
        <CheckIcon />
        <span>Link copiado</span>
      </div>

      {/* Whisper-quiet bottom stage hint (desktop) */}
      <div className="immersive-stage-hint" aria-live="polite">
        <span className="glass-hint-pill">
          Gire, dê zoom e toque nos livros ou móveis
          {ambienceMode === "auto"
            ? ` · ${SCENE_AMBIENCE_LABEL[resolvedAmbience]}`
            : ""}
        </span>
      </div>

      {libraryVisible && <>
      {/* Desktop Floating Frosted Bookshelf Drawer */}
      <aside
        className={`desktop-floating-drawer ${desktopDrawerOpen ? "is-open" : ""}`}
        aria-label="Biblioteca compartilhada"
        aria-hidden={!desktopDrawerOpen}
      >
        {panelContent}
      </aside>

      {/* Mobile Floating Reading Dock (mirrors native app bottom dock) */}
      <div
        className={`mobile-floating-dock-wrap ${mobileSheetOpen ? "is-hidden" : ""}`}
      >
        <button
          type="button"
          className="mobile-floating-dock glass-surface"
          onClick={() => setMobileSheetOpen(true)}
          aria-expanded={mobileSheetOpen}
        >
          <div className="mobile-dock-covers" aria-hidden="true">
            {dockPreviewBooks.length > 0 ? (
              dockPreviewBooks.map((book) => (
                <BookCover
                  key={book.id}
                  title={book.title}
                  author={book.author}
                  coverColor={book.coverColor}
                  coverUrl={book.coverUrl}
                  size="sm"
                  className="mobile-dock-thumb"
                />
              ))
            ) : (
              <span className="mobile-dock-icon-fallback">
                <BookIcon />
              </span>
            )}
          </div>

          <div className="mobile-dock-copy">
            <strong>{sharedLibraryAppearance.libraryName}</strong>
            <span className="tabular-nums">
              {dto.displayedBooks.length}{" "}
              {dto.displayedBooks.length === 1 ? "livro" : "livros"} · Toque
              para abrir
            </span>
          </div>

          <span className="mobile-dock-chevron" aria-hidden="true">
            <ChevronUpIcon />
          </span>
        </button>
      </div>

      {/* Mobile iOS Spring Bottom Sheet */}
      <div
        className={`mobile-sheet-backdrop ${mobileSheetOpen ? "is-open" : ""}`}
        aria-hidden={!mobileSheetOpen}
        onClick={() => setMobileSheetOpen(false)}
      />
      <section
        className={`mobile-ios-sheet ${mobileSheetOpen ? "is-open" : ""} ${sheetDragY > 0 ? "is-dragging" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Biblioteca compartilhada"
        aria-hidden={!mobileSheetOpen}
        style={
          sheetDragY > 0
            ? { transform: `translateY(${sheetDragY}px)` }
            : undefined
        }
      >
        <div
          className="mobile-sheet-handle-bar"
          onTouchStart={handleSheetTouchStart}
          onTouchMove={handleSheetTouchMove}
          onTouchEnd={handleSheetTouchEnd}
        >
          <span className="mobile-sheet-grabber" aria-hidden="true" />
          <div className="mobile-sheet-head-row">
            <span className="mobile-sheet-context">
              {selectedBook
                ? "Detalhes do livro"
                : selectedPiece
                  ? "Peça do ambiente"
                  : "Biblioteca"}
            </span>
            <button
              type="button"
              className="mobile-sheet-close"
              aria-label="Fechar estante"
              onClick={() => setMobileSheetOpen(false)}
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        <div className="mobile-sheet-body">{panelContent}</div>
      </section>
      </>}
    </main>
  );
}
