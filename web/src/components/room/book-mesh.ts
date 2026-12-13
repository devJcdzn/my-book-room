import { getProxiedBookCoverUrl } from "~/lib/book-cover";
import * as THREE from "three";
import { bookThickness } from "@/src/types/book-artwork";

export type RoomViewerBook = {
  id: string;
  title: string;
  author?: string;
  coverColor: string;
  coverUrl?: string;
  totalPages?: number;
  currentPage?: number;
  status?: string;
};

export type BookMeshHandle = {
  mesh: THREE.Group;
  setSelected: (selected: boolean) => void;
  dispose: () => void;
};

function createSpineLabelTexture(
  book: RoomViewerBook,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined" || !book.title) return null;
  const width = 72;
  const height = 480;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = book.coverColor || "#657457";
  ctx.fillRect(0, 0, width, height);

  // Determine luminance for legible contrast (cocoa ink vs warm paper)
  const hex = new THREE.Color(book.coverColor || "#657457");
  const lum = hex.r * 0.2126 + hex.g * 0.7152 + hex.b * 0.0722;
  ctx.fillStyle = lum > 0.32 ? "#32251F" : "#FAF5EE";

  ctx.save();
  ctx.translate(width, 0);
  ctx.rotate(Math.PI / 2);

  const fitText = (value: string, maxW: number) => {
    let t = value.trim();
    while (t.length > 1 && ctx.measureText(t).width > maxW) {
      t = t.slice(0, -2).trimEnd() + "…";
    }
    return t;
  };

  ctx.font = "600 26px system-ui, -apple-system, sans-serif";
  ctx.textBaseline = "alphabetic";
  const titleText = fitText(book.title, height - 32);
  ctx.fillText(titleText, 16, book.author ? 33 : 44);

  if (book.author) {
    ctx.font = "400 17px system-ui, -apple-system, sans-serif";
    ctx.globalAlpha = 0.85;
    ctx.fillText(fitText(book.author, height - 32), 16, 56);
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createPageEdgeTexture(): THREE.DataTexture {
  const pagePixels = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const shade = i % 16 === 0 ? 222 : i % 8 === 0 ? 237 : 255;
    pagePixels.set([shade, shade, shade, 255], i * 4);
  }
  const tex = new THREE.DataTexture(pagePixels, 256, 1);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createWebBookMesh(
  book: RoomViewerBook,
  onTextureUpdate: () => void,
): BookMeshHandle {
  const depth = 0.35;
  const width = 0.7 * depth;
  const height = depth * bookThickness(book.totalPages);
  const board = Math.min((depth * 0.85) / 210, height * 0.18);
  const overhang = (depth * 2.6) / 210;
  const blockHeight = height - 2 * board;

  const geometry = new THREE.BoxGeometry(
    width - overhang,
    blockHeight,
    depth - 2 * overhang,
  );
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < 8; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, i < 4 ? 1 - v : v, i < 4 ? u : 1 - u);
  }
  for (let i = 16; i < 24; i++) {
    uv.setXY(i, uv.getY(i), i < 20 ? uv.getX(i) : 1 - uv.getX(i));
  }

  const baseColor = book.coverColor || "#657457";
  const pageColor = "#FFFDF7";
  const materials = [
    pageColor,
    baseColor,
    baseColor,
    baseColor,
    pageColor,
    pageColor,
  ].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));

  const pageLines = createPageEdgeTexture();
  for (const idx of [0, 4, 5]) materials[idx].map = pageLines;

  const rim = new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseColor).multiplyScalar(0.8),
    roughness: 0.92,
  });
  const paper = new THREE.MeshStandardMaterial({
    color: pageColor,
    roughness: 1,
  });

  const mesh = new THREE.Group();
  const block = new THREE.Mesh(geometry, [
    materials[0],
    paper,
    paper,
    paper,
    materials[4],
    materials[5],
  ]);
  block.position.x = overhang / 2;
  mesh.add(block);

  const coverGeometry = new THREE.BoxGeometry(width, board, depth);
  const coverUv = coverGeometry.getAttribute("uv");
  for (let i = 12; i < 16; i++) {
    coverUv.setXY(i, 1 - coverUv.getX(i), 1 - coverUv.getY(i));
  }
  const front = new THREE.Mesh(coverGeometry, [
    rim,
    rim,
    materials[2],
    rim,
    rim,
    rim,
  ]);
  const back = new THREE.Mesh(coverGeometry, [
    rim,
    rim,
    rim,
    materials[3],
    rim,
    rim,
  ]);
  front.position.y = (height - board) / 2;
  back.position.y = -front.position.y;
  mesh.add(front, back);

  const spineGeometry = new THREE.BoxGeometry(overhang, blockHeight, depth);
  const spineUv = spineGeometry.getAttribute("uv");
  for (let i = 4; i < 8; i++) spineUv.setXY(i, uv.getX(i), uv.getY(i));
  const spine = new THREE.Mesh(spineGeometry, [
    rim,
    materials[1],
    rim,
    rim,
    rim,
    rim,
  ]);
  spine.position.x = (overhang - width) / 2;
  mesh.add(spine);
  mesh.position.y = height / 2;

  let disposed = false;
  let coverTexture: THREE.Texture | null = null;
  const label = createSpineLabelTexture(book);
  if (label) {
    materials[1].map = label;
    materials[1].color.set("#FFFFFF");
    materials[1].needsUpdate = true;
  }

  const coverUrl = getProxiedBookCoverUrl(book.coverUrl);
  if (coverUrl) {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      coverUrl,
      (tex) => {
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        coverTexture = tex;
        materials[2].map = tex;
        materials[2].color.set("#FFFFFF");
        materials[2].needsUpdate = true;
        onTextureUpdate();
      },
      undefined,
      () => {
        // Ignore CORS or network failure and keep solid coverColor fallback
      },
    );
  }

  const highlightMats = [materials[1], materials[2], materials[3], rim];
  const setSelected = (selected: boolean) => {
    for (const m of highlightMats) {
      m.emissive.set(selected ? "#D99573" : "#000000");
      m.emissiveIntensity = selected ? 0.34 : 0;
    }
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    geometry.dispose();
    coverGeometry.dispose();
    spineGeometry.dispose();
    rim.dispose();
    paper.dispose();
    pageLines.dispose();
    label?.dispose();
    coverTexture?.dispose();
    for (const m of materials) m.dispose();
  };

  return { mesh, setSelected, dispose };
}

export function createOpenWebBookMesh(book: RoomViewerBook): BookMeshHandle {
  const mesh = new THREE.Group();
  const depth = 0.35;
  const width = depth * 0.7;
  const thickness = Math.min(depth * bookThickness(book.totalPages), 0.12);
  const progress = book.totalPages
    ? THREE.MathUtils.clamp((book.currentPage ?? 0) / book.totalPages, 0, 1)
    : 0.5;
  const cover = new THREE.MeshStandardMaterial({
    color: book.coverColor || "#657457",
    roughness: 0.9,
  });
  const paper = new THREE.MeshStandardMaterial({
    color: "#F1E5D0",
    roughness: 1,
  });
  const ribbon = new THREE.MeshStandardMaterial({
    color: "#A45842",
    roughness: 1,
  });
  const edges = new THREE.LineBasicMaterial({
    color: "#BEB3A2",
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const addLeaf = (
    side: number,
    span: number,
    base: number,
    height: number,
    length: number,
    material: THREE.Material,
  ) => {
    const shape = new THREE.Shape();
    const fold = Math.min(0.022, height * 0.65 + 0.005);
    shape.moveTo(0, base + height + fold);
    shape.quadraticCurveTo(
      span * 0.24,
      base + height + fold * 1.7,
      span,
      base + height,
    );
    shape.lineTo(span, base);
    shape.quadraticCurveTo(span * 0.42, base, 0, base + fold * 0.4);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: length - 0.004,
      steps: 1,
      curveSegments: 6,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 1,
    });
    geometry.translate(0, 0, -(length - 0.004) / 2);
    const leaf = new THREE.Mesh(geometry, material);
    leaf.scale.x = side;
    mesh.add(leaf);
  };

  for (const side of [-1, 1]) {
    const pages = Math.max(
      0.003,
      thickness * (side < 0 ? progress : 1 - progress),
    );
    addLeaf(side, width, 0.002, 0.003, depth, cover);
    addLeaf(side, width - 0.007, 0.008, pages, depth - 0.012, paper);
    const lines: number[] = [];
    const edgeX = (width - 0.0065) * side;
    const edgeZ = (depth - 0.011) / 2;
    const count = Math.min(4, Math.floor(pages / 0.006));
    for (let line = 1; line <= count; line++) {
      const y = 0.008 + (pages * line) / (count + 1);
      lines.push(edgeX, y, -edgeZ, edgeX, y, edgeZ);
      lines.push(side * 0.013, y + 0.002, edgeZ, edgeX, y, edgeZ);
    }
    if (lines.length) {
      mesh.add(
        new THREE.LineSegments(
          new THREE.BufferGeometry().setAttribute(
            "position",
            new THREE.Float32BufferAttribute(lines, 3),
          ),
          edges,
        ),
      );
    }
  }

  if (book.totalPages) {
    const pages = Math.max(
      0.003,
      thickness * (progress < 0.5 ? 1 - progress : progress),
    );
    const fold = Math.min(0.022, pages * 0.65 + 0.005);
    const x = (progress * 2 - 1) * 0.016;
    const y = 0.012 + pages + fold;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [
          x - 0.004,
          y,
          depth * 0.29,
          x + 0.004,
          y,
          depth * 0.29,
          x - 0.004,
          y - 0.003,
          depth * 0.49,
          x + 0.004,
          y - 0.003,
          depth * 0.49,
          x - 0.004,
          y - 0.016,
          depth * 0.58,
          x + 0.004,
          y - 0.016,
          depth * 0.58,
        ],
        3,
      ),
    );
    geometry.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
    geometry.computeVertexNormals();
    mesh.add(new THREE.Mesh(geometry, ribbon));
  }

  const setSelected = (selected: boolean) => {
    cover.emissive.set(selected ? "#D99573" : "#000000");
    cover.emissiveIntensity = selected ? 0.34 : 0;
    paper.emissive.set(selected ? "#D99573" : "#000000");
    paper.emissiveIntensity = selected ? 0.14 : 0;
  };

  const dispose = () => {
    mesh.traverse((part) => {
      if (part instanceof THREE.Mesh || part instanceof THREE.LineSegments) {
        part.geometry.dispose();
      }
    });
    cover.dispose();
    paper.dispose();
    ribbon.dispose();
    edges.dispose();
  };

  return { mesh, setSelected, dispose };
}
