import { resolveSceneAmbience } from "~/lib/ambience";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { bookThickness } from "@/src/types/book-artwork";
import { applyWallFinish } from "@/src/components/room/wall-finish-material";
import {
  DEFAULT_BOOKCASE_PALETTE_ID,
  DEFAULT_CAT_ID,
  DEFAULT_PICTURE_FRAME_STYLE_ID,
  DEFAULT_POSTER_FRAME_ID,
  DEFAULT_RUG_PALETTE_ID,
  DEFAULT_WINDOW_STYLE_ID,
  getBookcasePalette,
  getCatOption,
  getFloorPalette,
  getPictureFrameStyle,
  getPosterFrame,
  getRugPalette,
  getWallPalette,
  getWindowStyle,
} from "@/src/types/room-customization";
import {
  DESK_BOOK_OFFSETS,
  ROOM_DESK_SCALE,
  getRugVariant,
  pieceBounds,
  roomDeskHeight,
  roomFloorLift,
  roomFurnitureScale,
  roomPlantScale,
  roomWallHeight,
  type RoomLayout,
  type RoomPiece,
} from "@/src/types/room-layout";
import {
  freeShelfSpans,
  roomSupportSurfaces,
  supportedRect,
  worldRoomPiece,
} from "@/src/types/room-supports";
import { essentialRoomModels, roomModelUrl } from "~/lib/room-models";
import type { WebAmbience } from "~/lib/demo";
import {
  createOpenWebBookMesh,
  createWebBookMesh,
  type BookMeshHandle,
  type RoomViewerBook,
} from "./book-mesh";

const HEIGHT_UNIT = Math.sqrt(2 / 3);
const DEFAULT_AZIMUTH = Math.PI / 4;
const AZIMUTH_LIMIT = (36 * Math.PI) / 180;

export type RoomSceneHit = {
  pieceId: string;
  category: RoomPiece["category"];
  bookId?: string;
};

export type RoomSceneProps = {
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
  ambienceMode: WebAmbience;
  isLampOn: boolean;
  selectedBookId?: string | null;
  selectedPieceId?: string | null;
  onSelectHit?: (hit: RoomSceneHit | null) => void;
  onProgress?: (loaded: number, total: number) => void;
  onReady?: () => void;
  onError?: (err: unknown) => void;
};

const modelCache = new Map<string, Promise<THREE.Group>>();

function loadGlb(url: string): Promise<THREE.Group> {
  const existing = modelCache.get(url);
  if (existing) return existing;
  const promise = new GLTFLoader()
    .loadAsync(url)
    .then((gltf) => {
      if (!gltf.scene) throw new Error(`Cena GLB vazia: ${url}`);
      return gltf.scene;
    })
    .catch((err) => {
      modelCache.delete(url);
      throw err;
    });
  modelCache.set(url, promise);
  return promise;
}

function cloneModel(source: THREE.Group): THREE.Group {
  const clone = source.clone(true);
  clone.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.material) return;
    const cloneMaterial = (material: THREE.Material) => {
      if (
        material.name.split(".")[0] === "cozy_outline" &&
        material instanceof THREE.MeshStandardMaterial
      ) {
        const outline = new THREE.MeshBasicMaterial({
          color: material.color,
          side: material.side,
        });
        outline.name = material.name;
        return outline;
      }
      return material.clone();
    };
    object.material = Array.isArray(object.material)
      ? object.material.map(cloneMaterial)
      : cloneMaterial(object.material);
    const mats = Array.isArray(object.material)
      ? object.material
      : [object.material];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.userData.originalColor = mat.color.toArray();
      }
    }
  });
  return clone;
}

const contactShadowTexture = (() => {
  if (typeof THREE === "undefined") return null as unknown as THREE.DataTexture;
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(
        ((x + 0.5) * 2) / size - 1,
        ((y + 0.5) * 2) / size - 1,
      );
      pixels[(y * size + x) * 4 + 3] = Math.round(
        255 * Math.max(0, 1 - r ** 2) ** 2,
      );
    }
  }
  const tex = new THREE.DataTexture(pixels, size, size);
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
})();

function setMaterialColor(material: THREE.Material, hex: string) {
  const candidate = material as THREE.MeshStandardMaterial;
  if ("color" in candidate && candidate.color instanceof THREE.Color) {
    candidate.color.set(hex);
  }
}

function detachExternalSubtrees(root: THREE.Group) {
  const ownerId = root.userData.pieceId;
  const toDetach: THREE.Object3D[] = [];
  const scan = (node: THREE.Object3D) => {
    for (const child of node.children) {
      const isBook = typeof child.userData.bookId === "string";
      const isForeignPiece =
        typeof ownerId === "string" &&
        typeof child.userData.pieceId === "string" &&
        child.userData.pieceId !== ownerId;
      if (isBook || isForeignPiece || child instanceof THREE.Light) {
        toDetach.push(child);
      } else {
        scan(child);
      }
    }
  };
  scan(root);
  for (const child of toDetach) {
    child.parent?.remove(child);
  }
}

function disposeGroup(root: THREE.Group) {
  detachExternalSubtrees(root);
  root.parent?.remove(root);
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.ownedGeometry) obj.geometry.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      if (obj.userData.ownedTexture) {
        const map = (m as THREE.MeshStandardMaterial).map;
        if (map && map !== contactShadowTexture) map.dispose();
      }
      m.dispose();
    });
  });
}

function addContactShadow(root: THREE.Group, piece: RoomPiece) {
  const { min, max } = pieceBounds(piece);
  const scale = roomFurnitureScale(piece);
  const material = new THREE.MeshBasicMaterial({
    map: contactShadowTexture,
    transparent: true,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(
      (max[0] - min[0] + 0.22) / scale,
      (max[2] - min[2] + 0.22) / scale,
    ),
    material,
  );
  shadow.position.set(
    (min[0] + max[0]) / (2 * scale),
    0.006 / scale,
    (min[2] + max[2]) / (2 * scale),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.userData.ownedGeometry = true;
  shadow.raycast = () => {};
  root.add(shadow);
  root.userData.contactShadow = shadow;
}

function createProceduralWindow(): THREE.Group {
  const root = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: "#E7AE69",
    roughness: 0.78,
  });
  frameMat.name = "window_frame";
  const mullionMat = new THREE.MeshStandardMaterial({
    color: "#E7AE69",
    roughness: 0.8,
  });
  mullionMat.name = "window_mullion";
  const sillMat = new THREE.MeshStandardMaterial({
    color: "#E7AE69",
    roughness: 0.78,
  });
  sillMat.name = "window_sill";
  const glassMat = new THREE.MeshStandardMaterial({
    color: "#A8C7C3",
    roughness: 0.28,
    metalness: 0.04,
  });
  glassMat.name = "window_glass";
  const addBox = (
    size: [number, number, number],
    pos: [number, number, number],
    mat: THREE.Material,
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat.clone());
    mesh.position.set(...pos);
    mesh.userData.ownedGeometry = true;
    root.add(mesh);
  };
  addBox([0.88, 1.72, 0.045], [-0.47, 1, 0], glassMat);
  addBox([0.88, 1.72, 0.045], [0.47, 1, 0], glassMat);
  addBox([2.0, 0.14, 0.14], [0, 1.93, 0], frameMat);
  addBox([2.12, 0.1, 0.22], [0, 0.015, 0.07], sillMat);
  addBox([0.12, 1.8, 0.14], [-0.94, 1, 0], frameMat);
  addBox([0.12, 1.8, 0.14], [0.94, 1, 0], frameMat);
  addBox([0.07, 1.72, 0.15], [0, 1, 0.06], mullionMat);
  frameMat.dispose();
  mullionMat.dispose();
  sillMat.dispose();
  glassMat.dispose();
  return root;
}

function createProceduralCat(): THREE.Group {
  const root = new THREE.Group();
  const bedMat = new THREE.MeshStandardMaterial({
    color: "#D7D2C6",
    roughness: 0.92,
    metalness: 0.02,
  });
  bedMat.name = "cat_bed";
  const furMat = new THREE.MeshStandardMaterial({
    color: "#E39B62",
    roughness: 0.84,
    metalness: 0.02,
  });
  furMat.name = "cat_fur";
  const accentMat = new THREE.MeshStandardMaterial({
    color: "#E4A8A0",
    roughness: 0.72,
    metalness: 0.02,
  });
  accentMat.name = "cat_accent";
  const eyeMat = new THREE.MeshStandardMaterial({
    color: "#2B211E",
    roughness: 0.85,
  });
  eyeMat.name = "cat_eye";

  const addPart = (
    geometry: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
  ) => {
    const mesh = new THREE.Mesh(geometry, mat.clone());
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.scale.set(...scale);
    mesh.userData.ownedGeometry = true;
    root.add(mesh);
  };

  // Plush round bed
  addPart(new THREE.CylinderGeometry(0.3, 0.32, 0.055, 24), bedMat, [0, 0.0275, 0]);
  addPart(
    new THREE.TorusGeometry(0.28, 0.052, 10, 28),
    bedMat,
    [0, 0.048, 0],
    [Math.PI / 2, 0, 0],
    [1, 1, 0.68],
  );

  // Curled sleeping body
  addPart(
    new THREE.SphereGeometry(0.155, 18, 12),
    furMat,
    [-0.03, 0.11, 0.01],
    [0, 0.2, 0],
    [1.16, 0.68, 0.92],
  );

  // Tucked head
  addPart(
    new THREE.SphereGeometry(0.102, 16, 12),
    furMat,
    [0.115, 0.145, 0.055],
    [0, 0, 0],
    [1.04, 0.92, 0.96],
  );

  // Ears + soft inner ears
  addPart(
    new THREE.ConeGeometry(0.034, 0.072, 4),
    furMat,
    [0.09, 0.228, 0.01],
    [-0.22, 0.2, 0.24],
  );
  addPart(
    new THREE.ConeGeometry(0.034, 0.072, 4),
    furMat,
    [0.148, 0.228, 0.088],
    [0.2, -0.15, -0.22],
  );
  addPart(
    new THREE.ConeGeometry(0.017, 0.04, 4),
    accentMat,
    [0.102, 0.222, 0.018],
    [-0.22, 0.2, 0.24],
  );
  addPart(
    new THREE.ConeGeometry(0.017, 0.04, 4),
    accentMat,
    [0.156, 0.222, 0.084],
    [0.2, -0.15, -0.22],
  );

  // Tiny nose + closed sleeping eyes
  addPart(new THREE.SphereGeometry(0.013, 8, 6), accentMat, [0.214, 0.14, 0.085]);
  addPart(
    new THREE.BoxGeometry(0.026, 0.007, 0.012),
    eyeMat,
    [0.188, 0.162, 0.028],
    [0.12, -0.35, 0],
  );
  addPart(
    new THREE.BoxGeometry(0.026, 0.007, 0.012),
    eyeMat,
    [0.204, 0.162, 0.092],
    [-0.12, 0.35, 0],
  );

  // Curled tail + paw
  addPart(
    new THREE.TorusGeometry(0.14, 0.03, 10, 20, Math.PI * 1.15),
    furMat,
    [0.01, 0.085, 0.01],
    [-Math.PI / 2, 0, -0.35],
  );
  addPart(
    new THREE.SphereGeometry(0.036, 10, 8),
    furMat,
    [0.095, 0.078, 0.125],
    [0, 0, 0],
    [1.1, 0.65, 0.9],
  );

  bedMat.dispose();
  furMat.dispose();
  accentMat.dispose();
  eyeMat.dispose();
  return root;
}

function attachPosterFrameBars(root: THREE.Group) {
  const frameMat = new THREE.MeshStandardMaterial({
    color: "#1E1F24",
    roughness: 0.65,
  });
  frameMat.name = "poster_frame";
  const height = 1.2 * HEIGHT_UNIT;
  const width = 0.6;
  const bar = 0.032;
  const depth = 0.022;
  const addBar = (
    size: [number, number, number],
    pos: [number, number, number],
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(...size),
      frameMat.clone(),
    );
    mesh.position.set(...pos);
    mesh.userData.ownedGeometry = true;
    mesh.raycast = () => {};
    root.add(mesh);
  };
  addBar([width + bar * 2, bar, depth], [0, height + bar / 2, 0.002]);
  addBar([width + bar * 2, bar, depth], [0, -bar / 2, 0.002]);
  addBar([bar, height, depth], [-width / 2 - bar / 2, height / 2, 0.002]);
  addBar([bar, height, depth], [width / 2 + bar / 2, height / 2, 0.002]);
  frameMat.dispose();
}

const MODEL_BY_CATEGORY: Partial<Record<RoomPiece["category"], string>> = {
  desk: "desk",
  seat: "seat",
  bookcase: "bookcase",
  lamp: "lamp",
  frame: "frame",
  poster: "poster",
  rug: "rug",
  plant: "plant",
  pillow: "pillow",
};

function resolvePieceModelKey(piece: RoomPiece): string | undefined {
  const rug =
    piece.category === "rug" ? getRugVariant(piece.modelId) : undefined;
  if (rug && ["observatory", "teahouse"].includes(rug.theme.id)) {
    return piece.modelId;
  }
  if (rug) {
    return rug.shape === "rectangle"
      ? rug.theme.id === "isometric"
        ? "rug"
        : "botanic-rug"
      : `library-${rug.shape}-rug`;
  }
  if (roomModelUrl(piece.modelId)) return piece.modelId;
  return MODEL_BY_CATEGORY[piece.category];
}

export class RoomSceneController {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private controls: OrbitControls;
  private shell = new THREE.Group();
  private piecesGroup = new THREE.Group();
  private fillLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private lampLight?: THREE.PointLight;
  private modelSources = new Map<string, THREE.Group>();
  private loadingModels = new Set<string>();
  private pieceRoots = new Map<string, THREE.Group>();
  private bookHandles = new Map<string, BookMeshHandle>();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private resizeObserver: ResizeObserver;
  private rafId: number | null = null;
  private resizeRafId: number | null = null;
  private disposed = false;
  private props: RoomSceneProps;
  private width = 1;
  private height = 1;
  private downPoint: { x: number; y: number } | null = null;

  constructor(
    private container: HTMLElement,
    private canvas: HTMLCanvasElement,
    initialProps: RoomSceneProps,
  ) {
    this.props = initialProps;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this.fillLight = new THREE.HemisphereLight(
      "#FFF9EC",
      "#6B5846",
      0.74 * Math.PI,
    );
    this.keyLight = new THREE.DirectionalLight("#FFF2D7", 0.57 * Math.PI);
    this.keyLight.position.set(-3, 8, 5);
    this.scene.add(this.fillLight, this.keyLight, this.shell, this.piecesGroup);

    this.camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minAzimuthAngle = DEFAULT_AZIMUTH - AZIMUTH_LIMIT;
    this.controls.maxAzimuthAngle = DEFAULT_AZIMUTH + AZIMUTH_LIMIT;
    this.controls.minPolarAngle = 0.68;
    this.controls.maxPolarAngle = 1.24;
    this.controls.minZoom = 0.72;
    this.controls.maxZoom = 1.9;
    this.controls.addEventListener("start", () => {
      this.scheduleRender();
    });
    this.controls.addEventListener("change", () => {
      this.scheduleRender();
    });
    this.controls.addEventListener("end", () => {
      this.scheduleRender();
    });

    this.updateSize();
    this.resetCamera(false);

    this.resizeObserver = new ResizeObserver(() => {
      if (this.disposed || this.resizeRafId !== null) return;
      this.resizeRafId = window.requestAnimationFrame(() => {
        this.resizeRafId = null;
        if (this.disposed) return;
        this.updateSize();
        this.updateCameraFrustum();
        this.scheduleRender();
      });
    });
    this.resizeObserver.observe(container);

    canvas.addEventListener("pointerdown", this.handlePointerDown);
    canvas.addEventListener("pointerup", this.handlePointerUp);

    void this.initEssentialModels();
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.downPoint = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.downPoint || this.disposed) return;
    const dist = Math.hypot(
      e.clientX - this.downPoint.x,
      e.clientY - this.downPoint.y,
    );
    this.downPoint = null;
    if (dist >= 5) return;

    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.piecesGroup.children,
      true,
    );
    const hitObj = hits.find(
      (h) => typeof h.object.userData.pieceId === "string",
    )?.object;
    if (!hitObj) {
      this.props.onSelectHit?.(null);
      return;
    }
    this.props.onSelectHit?.({
      pieceId: hitObj.userData.pieceId as string,
      category: hitObj.userData.category as RoomPiece["category"],
      bookId:
        typeof hitObj.userData.bookId === "string"
          ? hitObj.userData.bookId
          : undefined,
    });
  };

  private updateSize() {
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(this.width, this.height, false);
  }

  private updateCameraFrustum() {
    const roomSize = this.props.layout.roomSize || 6;
    const aspect = this.width / this.height;
    const wallH = roomWallHeight(roomSize);
    const projectedWidth = roomSize * Math.SQRT2 + 0.45;
    const projectedHeight =
      roomSize * Math.SQRT2 * 0.5 + wallH * Math.cos(Math.PI / 6) + 0.45;
    const fill = aspect < 1 ? 0.86 : 0.86;
    const viewHeight = Math.max(
      projectedHeight / fill,
      projectedWidth / (fill * Math.max(aspect, 0.55)),
    );
    const viewWidth = viewHeight * aspect;
    this.camera.left = -viewWidth / 2;
    this.camera.right = viewWidth / 2;
    this.camera.top = viewHeight / 2;
    this.camera.bottom = -viewHeight / 2;
    this.controls.target.y = wallH * 0.46;
    this.camera.updateProjectionMatrix();
  }

  resetCamera(render = true) {
    const roomSize = this.props.layout.roomSize || 6;
    const wallH = roomWallHeight(roomSize);
    const targetY = wallH * 0.46;
    this.controls.target.set(0, targetY, 0);
    this.updateCameraFrustum();
    const distance = 24;
    this.camera.position.set(
      distance * Math.cos(Math.PI / 6) * Math.cos(DEFAULT_AZIMUTH),
      targetY + distance * 0.5,
      distance * Math.cos(Math.PI / 6) * Math.sin(DEFAULT_AZIMUTH),
    );
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    if (render) this.scheduleRender();
  }

  private async initEssentialModels() {
    try {
      const entries = Object.entries(essentialRoomModels).filter(
        ([k]) => k !== "book" && k !== "openBook",
      );
      let done = 0;
      const total = entries.length;
      this.props.onProgress?.(0, total);
      await Promise.all(
        entries.map(async ([key, url]) => {
          const group = await loadGlb(url);
          if (this.disposed) return;
          this.modelSources.set(key, group);
          done++;
          this.props.onProgress?.(done, total);
        }),
      );
      if (this.disposed) return;
      await this.ensureOnDemandModels();
      if (this.disposed) return;
      this.syncScene();
      this.props.onReady?.();
    } catch (err) {
      if (!this.disposed) this.props.onError?.(err);
    }
  }

  private async ensureOnDemandModels() {
    const needed = new Set(
      this.props.layout.pieces
        .map(resolvePieceModelKey)
        .filter((k): k is string => Boolean(k)),
    );
    const pending: Promise<void>[] = [];
    for (const key of needed) {
      if (this.modelSources.has(key) || this.loadingModels.has(key)) continue;
      const url = roomModelUrl(key);
      if (!url) continue;
      this.loadingModels.add(key);
      pending.push(
        loadGlb(url)
          .then((group) => {
            if (!this.disposed) this.modelSources.set(key, group);
          })
          .catch((err) => {
            console.warn(`Modelo opcional indisponível (${key}):`, err);
          })
          .finally(() => {
            this.loadingModels.delete(key);
          }),
      );
    }
    if (pending.length) {
      await Promise.all(pending);
      if (!this.disposed) this.syncScene();
    }
  }

  update(nextProps: RoomSceneProps) {
    this.props = nextProps;
    if (this.modelSources.size === 0) return;
    void this.ensureOnDemandModels();
    this.syncScene();
  }

  private scheduleRender = () => {
    if (this.disposed || this.rafId !== null) return;
    this.rafId = window.requestAnimationFrame(this.renderFrame);
  };

  private renderFrame = () => {
    this.rafId = null;
    if (this.disposed) return;
    const changed = this.controls.update();
    this.renderer.render(this.scene, this.camera);
    if (changed) {
      this.rafId = window.requestAnimationFrame(this.renderFrame);
    }
  };

  private syncShell() {
    const { layout, wallPaletteId, floorPaletteId, ambienceMode } = this.props;
    const isNight = resolveSceneAmbience(ambienceMode) === "night";
    if (this.shell.userData.roomSize !== layout.roomSize) {
      for (const child of [...this.shell.children]) {
        if (child instanceof THREE.Group) disposeGroup(child);
        else this.shell.remove(child);
      }
      const floorSrc = this.modelSources.get("floor");
      const leftSrc = this.modelSources.get("leftWall");
      const backSrc = this.modelSources.get("backWall");
      if (floorSrc && leftSrc && backSrc) {
        const floor = cloneModel(floorSrc);
        const leftWall = cloneModel(leftSrc);
        const backWall = cloneModel(backSrc);
        const scale = layout.roomSize / 6;
        floor.scale.set(scale, 1, scale);
        leftWall.position.set(-layout.roomSize / 2, 0, 0);
        leftWall.rotation.y = Math.PI / 2;
        leftWall.scale.set(
          scale,
          roomWallHeight(layout.roomSize) / (3.2 * HEIGHT_UNIT),
          1,
        );
        backWall.position.set(0, 0, -layout.roomSize / 2);
        backWall.scale.set(
          scale,
          roomWallHeight(layout.roomSize) / (3.2 * HEIGHT_UNIT),
          1,
        );
        this.shell.add(floor, leftWall, backWall);
        this.shell.userData.roomSize = layout.roomSize;
      }
    }

    const wall = getWallPalette(wallPaletteId);
    const floor = getFloorPalette(floorPaletteId);
    this.shell.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        const color =
          mat.name === "cozy_wall_left"
            ? wall.leftWallColor
            : mat.name === "cozy_wall_right"
              ? wall.backWallColor
              : mat.name === "cozy_floor"
                ? floor.plankColor
                : mat.name === "cozy_border"
                  ? floor.baseColor
                  : undefined;
        if (color) setMaterialColor(mat, color);
        if (
          mat instanceof THREE.MeshStandardMaterial &&
          ["cozy_wall_left", "cozy_wall_right"].includes(mat.name)
        ) {
          applyWallFinish(
            mat,
            layout.wallFinish,
            layout.roomSize,
            roomWallHeight(layout.roomSize),
            isNight,
          );
        }
      }
    });
  }

  private syncPieces() {
    const {
      layout,
      ambienceMode,
      isLampOn,
      selectedPieceId,
      rugPaletteId,
      bookcasePaletteId,
      windowStyleId,
      posterFrameId,
      pictureFrameStyleId,
      catId,
    } = this.props;
    const isNight = resolveSceneAmbience(ambienceMode) === "night";
    const isSunset = resolveSceneAmbience(ambienceMode) === "sunset";
    const rugPalette = getRugPalette(rugPaletteId);
    const bookcasePalette = getBookcasePalette(bookcasePaletteId);
    const windowStyle = getWindowStyle(windowStyleId);
    const posterFrame = getPosterFrame(posterFrameId);
    const frameStyle = getPictureFrameStyle(pictureFrameStyleId);
    const catOption = getCatOption(catId ?? DEFAULT_CAT_ID);

    const visible = new Set(layout.pieces.map((p) => p.id));
    for (const [id, root] of this.pieceRoots) {
      if (visible.has(id)) continue;
      disposeGroup(root);
      this.pieceRoots.delete(id);
    }

    const pieces = [...layout.pieces];
    pieces.sort(
      (a, b) =>
        Number(a.surface === "desk" || a.surface === "support") -
        Number(b.surface === "desk" || b.surface === "support"),
    );

    for (const piece of pieces) {
      const isCat = piece.category === "cat";
      const desiredKey = isCat ? undefined : resolvePieceModelKey(piece);
      const modelKey =
        desiredKey && this.modelSources.has(desiredKey)
          ? desiredKey
          : !isCat &&
              MODEL_BY_CATEGORY[piece.category] &&
              this.modelSources.has(MODEL_BY_CATEGORY[piece.category]!)
            ? MODEL_BY_CATEGORY[piece.category]
            : undefined;
      if (!modelKey && piece.category !== "window" && !isCat) continue;

      const expectedModel = isCat
        ? "procedural-cat"
        : (modelKey ?? "procedural-window");
      let root = this.pieceRoots.get(piece.id);
      if (root && root.userData.modelKey !== expectedModel) {
        disposeGroup(root);
        this.pieceRoots.delete(piece.id);
        root = undefined;
      }

      if (!root) {
        root = modelKey
          ? cloneModel(this.modelSources.get(modelKey)!)
          : isCat
            ? createProceduralCat()
            : createProceduralWindow();
        if (piece.category === "poster") {
          attachPosterFrameBars(root);
        }
        root.userData.modelKey = expectedModel;
        this.pieceRoots.set(piece.id, root);
        if (
          piece.surface === "floor" &&
          [
            "desk",
            "seat",
            "bookcase",
            "lamp",
            "plant",
            "pillow",
            "cat",
            "support",
            "decoration",
          ].includes(piece.category)
        ) {
          addContactShadow(root, piece);
        }
      }

      root.userData.pieceId = piece.id;
      root.userData.category = piece.category;
      root.traverse((child) => {
        if (typeof child.userData.bookId === "string") return;
        child.userData.pieceId = piece.id;
        child.userData.category = piece.category;
      });

      const deskPiece = layout.pieces.find((i) => i.category === "desk");
      const parent =
        piece.surface === "desk" && deskPiece
          ? (this.pieceRoots.get(deskPiece.id) ?? this.piecesGroup)
          : this.piecesGroup;
      if (root.parent !== parent) parent.add(root);

      if (piece.surface === "desk") {
        const isDeskPlant = piece.category === "plant";
        root.position.set(
          piece.position[0] / ROOM_DESK_SCALE,
          isDeskPlant
            ? roomDeskHeight(deskPiece?.modelId ?? "") * HEIGHT_UNIT
            : piece.position[1],
          piece.position[2] / ROOM_DESK_SCALE,
        );
      } else {
        const world = worldRoomPiece(piece, layout.pieces);
        root.position.set(...world.position);
        if (!piece.supportId) {
          root.position.y += roomFloorLift(layout.pieces, piece);
        }
      }

      if (piece.category === "poster") {
        if (piece.surface === "back-wall") root.position.z -= 0.055;
        else root.position.x -= 0.055;
      }

      root.rotation.set(0, worldRoomPiece(piece, layout.pieces).rotation, 0);

      if (piece.category === "window") {
        const isProc = expectedModel === "procedural-window";
        root.scale.set(isProc ? 0.7 : 1, isProc ? 0.6 * HEIGHT_UNIT : 1, 1);
      }
      if (
        ["desk", "seat", "pillow", "bookcase", "lamp", "rug"].includes(
          piece.category,
        )
      ) {
        root.scale.setScalar(roomFurnitureScale(piece));
      }
      if (piece.category === "plant") {
        root.scale.setScalar(
          roomPlantScale(piece) /
            (piece.surface === "desk" ? ROOM_DESK_SCALE : 1),
        );
      }

      const shadow = root.userData.contactShadow as
        THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | undefined;
      if (shadow) {
        shadow.material.opacity =
          piece.category === "lamp" && isLampOn ? 0.25 : isNight ? 0.19 : 0.15;
        if (piece.category === "plant") {
          shadow.scale.setScalar(1 / roomPlantScale(piece));
        }
      }

      // Apply rug, bookcase, window, frame, poster & highlight colors
      if (piece.category === "rug") {
        const variant = getRugVariant(piece.modelId);
        const applyCustomRug =
          !piece.color &&
          (piece.modelId === "rug" ||
            piece.modelId === "isometric-rug" ||
            Boolean(rugPaletteId && rugPaletteId !== DEFAULT_RUG_PALETTE_ID));
        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          for (const mat of mats) {
            const role = mat.name.split(".")[0];
            if (
              [
                "cozy_rug",
                "botanic_sage",
                "library_wine",
                "observatory_clay",
                "teahouse_fabric",
                "observatory_fabric",
              ].includes(role)
            ) {
              const targetColor =
                piece.color ??
                (applyCustomRug ? rugPalette.mainColor : variant?.theme.color);
              if (targetColor) setMaterialColor(mat, targetColor);
            }
            if (
              [
                "cozy_border",
                "botanic_cream",
                "library_parchment",
                "teahouse_wood",
                "observatory_wood",
              ].includes(role)
            ) {
              const targetBorder = applyCustomRug
                ? rugPalette.innerColor
                : variant?.theme.border;
              if (targetBorder) setMaterialColor(mat, targetBorder);
            }
          }
        });
      }

      if (piece.category === "bookcase") {
        const applyCustomBookcase =
          piece.modelId === "bookcase" ||
          piece.modelId === "isometric-bookcase" ||
          Boolean(
            bookcasePaletteId &&
              bookcasePaletteId !== DEFAULT_BOOKCASE_PALETTE_ID,
          );
        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          for (const mat of mats) {
            if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
            const role = mat.name.split(".")[0];
            if (
              [
                "cozy_wood",
                "botanic_wood",
                "atelier_wood",
                "library_wood",
                "observatory_wood",
                "teahouse_wood",
              ].includes(role)
            ) {
              if (applyCustomBookcase)
                setMaterialColor(mat, bookcasePalette.frameColor);
              else if (Array.isArray(mat.userData.originalColor))
                mat.color.fromArray(mat.userData.originalColor);
            } else if (["botanic_back", "teahouse_recess"].includes(role)) {
              if (applyCustomBookcase)
                setMaterialColor(mat, bookcasePalette.backColor);
              else if (Array.isArray(mat.userData.originalColor))
                mat.color.fromArray(mat.userData.originalColor);
            } else if (["observatory_clay", "teahouse_clay"].includes(role)) {
              if (applyCustomBookcase)
                setMaterialColor(mat, bookcasePalette.trimColor);
              else if (Array.isArray(mat.userData.originalColor))
                mat.color.fromArray(mat.userData.originalColor);
            }
          }
        });
      }

      if (piece.category === "window") {
        const applyCustomWindow =
          expectedModel === "procedural-window" ||
          Boolean(windowStyleId && windowStyleId !== DEFAULT_WINDOW_STYLE_ID);
        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          for (const mat of mats) {
            if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
            const role = mat.name.split(".")[0];
            if (
              [
                "window_frame",
                "atelier_wood",
                "library_wood",
                "observatory_wood",
                "teahouse_wood",
                "cozy_wood",
              ].includes(role)
            ) {
              if (applyCustomWindow)
                setMaterialColor(mat, piece.color ?? windowStyle.frameColor);
              else if (Array.isArray(mat.userData.originalColor))
                mat.color.fromArray(mat.userData.originalColor);
            } else if (role === "window_mullion") {
              setMaterialColor(mat, windowStyle.mullionColor);
            } else if (role === "window_sill") {
              setMaterialColor(mat, windowStyle.sillColor);
            }
          }
        });
      }

      if (piece.category === "frame") {
        const applyCustomFrame =
          piece.modelId === "frame" ||
          piece.modelId === "isometric-frame" ||
          Boolean(
            pictureFrameStyleId &&
              pictureFrameStyleId !== DEFAULT_PICTURE_FRAME_STYLE_ID,
          );
        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          for (const mat of mats) {
            if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
            const role = mat.name.split(".")[0];
            if (
              [
                "cozy_wood",
                "atelier_wood",
                "observatory_wood",
                "teahouse_wood",
              ].includes(role)
            ) {
              if (applyCustomFrame) setMaterialColor(mat, frameStyle.frameColor);
              else if (Array.isArray(mat.userData.originalColor))
                mat.color.fromArray(mat.userData.originalColor);
            } else if (
              ["book_pages", "atelier_fabric", "teahouse_fabric"].includes(role)
            ) {
              if (applyCustomFrame) setMaterialColor(mat, frameStyle.matColor);
              else if (Array.isArray(mat.userData.originalColor))
                mat.color.fromArray(mat.userData.originalColor);
            } else if (role === "observatory_clay") {
              if (applyCustomFrame) setMaterialColor(mat, frameStyle.trimColor);
              else if (Array.isArray(mat.userData.originalColor))
                mat.color.fromArray(mat.userData.originalColor);
            }
          }
        });
      }

      if (piece.category === "poster") {
        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          for (const mat of mats) {
            if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
            const role = mat.name.split(".")[0];
            if (role === "poster_frame") {
              setMaterialColor(mat, posterFrame.frameColor);
            } else if (role === "poster_paper") {
              setMaterialColor(mat, posterFrame.matColor);
            } else if (role === "poster_tape") {
              setMaterialColor(mat, posterFrame.trimColor);
            }
          }
        });
      }

      if (piece.category === "cat") {
        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          for (const mat of mats) {
            if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
            if (mat.name === "cat_bed") {
              setMaterialColor(mat, catOption.bedColor);
            } else if (mat.name === "cat_fur") {
              setMaterialColor(mat, catOption.furColor);
            }
          }
        });
      }

      const isSelected = Boolean(
        selectedPieceId && selectedPieceId === piece.id,
      );
      root.traverse((obj) => {
        if (
          !(obj instanceof THREE.Mesh) ||
          typeof obj.userData.bookId === "string"
        )
          return;
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        for (const mat of mats) {
          if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
          const isLampShade =
            piece.category === "lamp" &&
            [
              "cozy_fabric",
              "botanic_fabric",
              "library_fabric",
              "atelier_fabric",
              "observatory_fabric",
              "teahouse_fabric",
            ].some((prefix) => mat.name.startsWith(prefix));
          if (isLampShade) {
            mat.emissive.set("#FFE1B8");
            mat.emissiveIntensity = isLampOn
              ? isNight
                ? 0.37
                : isSunset
                  ? 0.25
                  : 0.19
              : isSelected
                ? 0.22
                : 0;
          } else if (mat.name.split(".")[0] !== "cozy_outline") {
            mat.emissive.set(isSelected ? "#D99573" : "#000000");
            mat.emissiveIntensity = isSelected ? 0.24 : 0;
          }
        }
      });
    }
  }

  private syncBooks() {
    const { layout, books, deskBookIds, selectedBookId } = this.props;
    const placements = new Map<
      string,
      {
        book: RoomViewerBook;
        parent: THREE.Group;
        position: [number, number, number];
        standing: boolean;
        scale: number;
        open: boolean;
      }
    >();

    const desk = layout.pieces.find((p) => p.category === "desk");
    if (desk) {
      const deskRoot = this.pieceRoots.get(desk.id);
      if (deskRoot) {
        const top = roomDeskHeight(desk.modelId) * HEIGHT_UNIT;
        let stackHeight = 0;
        const ids = [...new Set(deskBookIds)].slice(0, 3);
        ids.forEach((id, index) => {
          const book = books.find((b) => b.id === id);
          if (!book) return;
          const open =
            index === 0 && (book.status === "reading" || ids.length > 0);
          const [x, z] = DESK_BOOK_OFFSETS[index] ?? [0, 0];
          const width = 0.35 * 0.7;
          const thickness = 0.35 * bookThickness(book.totalPages);
          const tabletopWidth = 1.8;
          const scale = Math.min(
            1.6 / ROOM_DESK_SCALE,
            tabletopWidth / 5 / width,
            0.1 / thickness,
          );
          const blockedByDeskProp = layout.pieces.some((p) => {
            if (p.supportId !== desk.id || p.supportSurfaceId !== "top")
              return false;
            const r = supportedRect(p);
            return (
              x + (width * scale) / 2 > r.x0 &&
              x - (width * scale) / 2 < r.x1 &&
              z + 0.175 * scale > r.z0 &&
              z - 0.175 * scale < r.z1
            );
          });
          if (blockedByDeskProp) return;
          placements.set(book.id, {
            book,
            parent: deskRoot,
            position: [x, top + stackHeight, z],
            standing: false,
            scale,
            open,
          });
          if (index === 1) stackHeight = thickness * scale;
        });
      }
    }

    const shelved = books.filter((b) => !placements.has(b.id));
    const shelves = layout.pieces.filter(
      (p) => p.category === "bookcase" || p.modelId === "low-shelf-support",
    );
    let offset = 0;
    shelves.forEach((shelf) => {
      const parent = this.pieceRoots.get(shelf.id);
      if (!parent) return;
      const levelOrder =
        shelf.modelId === "low-shelf-support"
          ? [0, 1]
          : shelf.modelId === "teahouse-bookcase"
            ? [1, 0]
            : [2, 1, 3, 0];
      const areas = roomSupportSurfaces(shelf)
        .filter((area) => area.books)
        .sort(
          (a, b) =>
            levelOrder.indexOf(Number(a.id.split("-")[1])) -
              levelOrder.indexOf(Number(b.id.split("-")[1])) ||
            b.x1 - b.x0 - (a.x1 - a.x0),
        );
      for (const area of areas) {
        const base = area.height;
        const level = Number(area.id.split("-")[1]);
        const oldScale =
          shelf.modelId === "teahouse-bookcase"
            ? level === 1
              ? 0.68
              : 0.8
            : shelf.modelId === "observatory-bookcase" && level === 3
              ? 0.63
              : 1.16;
        const maxScale = Math.min(oldScale, area.clearance / 0.35);
        for (const [left, right] of freeShelfSpans(
          area,
          shelf.id,
          layout.pieces,
        )) {
          const row: {
            book: RoomViewerBook;
            scale: number;
            width: number;
            depth: number;
          }[] = [];
          const gap = 0.022;
          let span = 0;
          while (offset < shelved.length) {
            const book = shelved[offset];
            const depth = 0.35 * 0.7;
            const thickness = 0.35 * bookThickness(book.totalPages);
            const scale = Math.min(maxScale, 0.38 / depth);
            const width = thickness * scale;
            const nextSpan = span + (row.length ? gap : 0) + width;
            if (nextSpan > right - left) break;
            row.push({ book, scale, width, depth: depth * scale });
            span = nextSpan;
            offset++;
          }
          let cursor = (left + right - span) / 2;
          for (const { book, scale, width, depth } of row) {
            placements.set(book.id, {
              book,
              parent,
              standing: true,
              scale,
              open: false,
              position: [
                cursor + width / 2,
                base + 0.175 * scale,
                area.z1 - depth / 2,
              ],
            });
            cursor += width + gap;
          }
        }
        if (offset >= shelved.length) break;
      }
    });

    for (const [id, handle] of this.bookHandles) {
      if (placements.has(id)) continue;
      handle.mesh.parent?.remove(handle.mesh);
      handle.dispose();
      this.bookHandles.delete(id);
    }

    for (const [id, placement] of placements) {
      const key = JSON.stringify([
        placement.open,
        placement.book.title,
        placement.book.coverColor,
        placement.book.coverUrl,
        placement.book.totalPages,
        placement.open ? placement.book.currentPage : 0,
      ]);
      let handle = this.bookHandles.get(id);
      if (handle && handle.mesh.userData.bookKey !== key) {
        handle.mesh.parent?.remove(handle.mesh);
        handle.dispose();
        this.bookHandles.delete(id);
        handle = undefined;
      }
      if (!handle) {
        handle = placement.open
          ? createOpenWebBookMesh(placement.book)
          : createWebBookMesh(placement.book, this.scheduleRender);
        handle.mesh.userData.bookKey = key;
        this.bookHandles.set(id, handle);
        placement.parent.add(handle.mesh);
      } else if (handle.mesh.parent !== placement.parent) {
        placement.parent.add(handle.mesh);
      }

      handle.setSelected(Boolean(selectedBookId && selectedBookId === id));
      handle.mesh.position.set(...placement.position);
      handle.mesh.scale.setScalar(placement.scale);
      if (placement.standing) {
        handle.mesh.rotation.set(Math.PI / 2, Math.PI / 2, 0, "YXZ");
      } else {
        handle.mesh.rotation.set(0, 0, 0);
      }
      handle.mesh.traverse((obj) => {
        obj.userData.bookId = id;
        obj.userData.pieceId = placement.parent.userData.pieceId;
        obj.userData.category = placement.parent.userData.category;
      });
    }
  }

  private syncLights() {
    const { ambienceMode, isLampOn, layout } = this.props;
    const resolved = resolveSceneAmbience(ambienceMode);
    const isNight = resolved === "night";
    const isSunset = resolved === "sunset";

    this.fillLight.intensity = (isNight ? 0.25 : isSunset ? 0.39 : 0.74) * Math.PI;
    this.keyLight.intensity = (isNight ? 0.09 : isSunset ? 0.64 : 0.57) * Math.PI;
    this.fillLight.color.set(
      isNight ? "#BBC5D6" : isSunset ? "#E1B5CE" : "#FFF9EC",
    );
    this.fillLight.groundColor.set(
      isNight ? "#484351" : isSunset ? "#55436A" : "#6B5846",
    );
    this.keyLight.color.set(
      isNight ? "#B8C0D0" : isSunset ? "#FF9B59" : "#FFF2D7",
    );
    this.keyLight.position.set(-3, isSunset ? 3 : 8, 5);

    const lamp = layout.pieces.find((p) => p.category === "lamp");
    const lampRoot = lamp ? this.pieceRoots.get(lamp.id) : undefined;
    if (!lampRoot && this.lampLight) {
      this.lampLight.parent?.remove(this.lampLight);
      this.lampLight.dispose();
      this.lampLight = undefined;
    } else if (lampRoot && this.lampLight?.parent !== lampRoot) {
      if (this.lampLight) {
        this.lampLight.parent?.remove(this.lampLight);
        this.lampLight.dispose();
      }
      const light = new THREE.PointLight("#FFD6AA", 0, 5.5, 2);
      light.position.set(0, 2.23 * HEIGHT_UNIT, 0);
      lampRoot.add(light);
      this.lampLight = light;
    }
    if (lampRoot && this.lampLight) {
      this.lampLight.position.set(
        lamp?.modelId === "observatory-lamp" ? 0.19 : 0,
        (lamp?.modelId === "teahouse-lamp" ? 1.96 : 2.23) * HEIGHT_UNIT,
        0,
      );
      this.lampLight.distance = isNight ? 5.0 : 4.2;
      this.lampLight.decay = isNight ? 2 : 1.5;
      this.lampLight.intensity = isLampOn
        ? (isNight ? 1.2 : isSunset ? 0.51 : 0.3) * Math.PI
        : 0;
    }
  }

  refreshAmbience() {
    if (this.disposed || this.modelSources.size === 0) return;
    this.syncShell();
    this.syncPieces();
    this.syncLights();
    this.scheduleRender();
  }

  private syncScene() {
    this.updateCameraFrustum();
    this.syncShell();
    this.syncPieces();
    this.syncBooks();
    this.syncLights();
    this.scheduleRender();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeRafId !== null) {
      window.cancelAnimationFrame(this.resizeRafId);
      this.resizeRafId = null;
    }
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener("pointerdown", this.handlePointerDown);
    this.canvas.removeEventListener("pointerup", this.handlePointerUp);
    this.controls.dispose();

    for (const handle of this.bookHandles.values()) {
      handle.mesh.parent?.remove(handle.mesh);
      handle.dispose();
    }
    this.bookHandles.clear();

    for (const root of [...this.pieceRoots.values()]) {
      disposeGroup(root);
    }
    this.pieceRoots.clear();

    for (const child of [...this.shell.children]) {
      if (child instanceof THREE.Group) disposeGroup(child);
    }

    this.fillLight.dispose();
    this.keyLight.dispose();
    this.lampLight?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
