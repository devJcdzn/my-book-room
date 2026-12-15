import { useResolvedAmbience } from "~/lib/ambience";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { RoomLayout } from "@/src/types/room-layout";
import { roomPreviewUrl } from "~/lib/room-models";
import type { WebAmbience } from "~/lib/demo";
import type { RoomViewerBook } from "./book-mesh";
import type { RoomSceneController, RoomSceneHit } from "./room-scene-core";

export type { RoomSceneHit, RoomViewerBook };

export type Room3DViewerHandle = {
  resetCamera: () => void;
};

type Props = {
  layout: RoomLayout;
  books: RoomViewerBook[];
  deskBookIds: string[];
  wallPaletteId: string;
  floorPaletteId: string;
  rugPaletteId?: string;
  bookcasePaletteId?: string;
  windowStyleId?: string;
  posterFrameId?: string;
  pictureFrameStyleId?: string;
  catId?: string;
  petPresence?: 'subtle' | 'natural' | 'bold';
  ambienceMode: WebAmbience;
  isLampOn: boolean;
  themeId: string;
  selectedBookId?: string | null;
  selectedPieceId?: string | null;
  onSelectHit?: (hit: RoomSceneHit | null) => void;
  className?: string;
};

let cachedWebGLSupport: boolean | null = null;

function supportsWebGL(): boolean {
  if (typeof window === "undefined") return false;
  if (cachedWebGLSupport !== null) return cachedWebGLSupport;
  try {
    const testCanvas = document.createElement("canvas");
    const ctx =
      testCanvas.getContext("webgl2") ||
      testCanvas.getContext("webgl") ||
      testCanvas.getContext("experimental-webgl");
    if (!ctx) {
      cachedWebGLSupport = false;
      return false;
    }
    (ctx as WebGLRenderingContext)
      .getExtension("WEBGL_lose_context")
      ?.loseContext();
    cachedWebGLSupport = true;
    return true;
  } catch {
    cachedWebGLSupport = false;
    return false;
  }
}

export const Room3DViewer = forwardRef<Room3DViewerHandle, Props>(
  function Room3DViewer(props, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const controllerRef = useRef<RoomSceneController | null>(null);
    const [mounted, setMounted] = useState(false);
    const [progress, setProgress] = useState({ loaded: 0, total: 11 });
    const [ready, setReady] = useState(false);
    const [webglFailed, setWebglFailed] = useState(false);

    const latestProps = useRef(props);
    latestProps.current = props;

    useImperativeHandle(
      ref,
      () => ({
        resetCamera() {
          controllerRef.current?.resetCamera(true);
        },
      }),
      [],
    );

    useEffect(() => {
      setMounted(true);
    }, []);

    useEffect(() => {
      if (!mounted) return;
      if (!supportsWebGL()) {
        setWebglFailed(true);
        return;
      }
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      let cancelled = false;

      void import("./room-scene-core")
        .then(({ RoomSceneController }) => {
          if (cancelled) return;
          const ctrl = new RoomSceneController(container, canvas, {
            ...latestProps.current,
            onSelectHit: (hit) => latestProps.current.onSelectHit?.(hit),
            onProgress: (loaded, total) => setProgress({ loaded, total }),
            onReady: () => setReady(true),
            onError: () => setWebglFailed(true),
          });
          controllerRef.current = ctrl;
        })
        .catch(() => {
          if (!cancelled) setWebglFailed(true);
        });

      return () => {
        cancelled = true;
        controllerRef.current?.dispose();
        controllerRef.current = null;
      };
    }, [mounted]);

    const resolvedAmbience = useResolvedAmbience(props.ambienceMode);

    useEffect(() => {
      controllerRef.current?.update({
        ...props,
        onSelectHit: (hit) => latestProps.current.onSelectHit?.(hit),
      });
    }, [
      props.layout,
      props.books,
      props.deskBookIds,
      props.wallPaletteId,
      props.floorPaletteId,
      props.rugPaletteId,
      props.bookcasePaletteId,
      props.windowStyleId,
      props.posterFrameId,
      props.pictureFrameStyleId,
      props.catId, props.petPresence,
      props.ambienceMode,
      props.isLampOn,
      props.selectedBookId,
      props.selectedPieceId,
      resolvedAmbience,
    ]);

    const stageClass = [
      "room-stage",
      `is-ambience-${resolvedAmbience === "sunset" ? "dusk" : resolvedAmbience}`,
      props.className ?? "",
    ]
      .filter(Boolean)
      .join(" ");

    if (webglFailed) {
      return (
        <div className={stageClass} ref={containerRef}>
          <div className="room-fallback">
            <img
              src={roomPreviewUrl(props.themeId)}
              alt="Prévia do cantinho de leitura Nookly"
              className="room-fallback-img"
            />
            <p className="room-fallback-note">
              Visualização 3D interativa indisponível neste navegador — exibindo
              prévia do tema.
            </p>
          </div>
        </div>
      );
    }

    const pct = progress.total
      ? Math.round((progress.loaded / progress.total) * 100)
      : 0;

    return (
      <div className={stageClass} ref={containerRef}>
        {mounted && (
          <canvas
            ref={canvasRef}
            className={`room-canvas ${ready ? "is-ready" : ""}`}
            aria-label="Sala de leitura 3D interativa"
          />
        )}
        {!ready && (
          <div className="room-skeleton" role="status" aria-live="polite">
            <div className="room-skeleton-card">
              <span className="room-skeleton-title">
                Preparando seu cantinho…
              </span>
              <div className="room-skeleton-bar">
                <div
                  className="room-skeleton-fill"
                  style={{ width: `${Math.max(12, pct)}%` }}
                />
              </div>
              <span className="room-skeleton-sub">
                {mounted
                  ? `Carregando móveis 3D (${progress.loaded}/${progress.total})`
                  : "Inicializando cena"}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  },
);
