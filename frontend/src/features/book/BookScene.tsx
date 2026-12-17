/**
 * The three.js part of the book (lazy chunk; book-flow-research §3 option C): the closed book with real
 * thickness, the teal cover built on a canvas, the cover swinging open around the spine, under soft light.
 * It renders nothing on its own: BookSection pushes the measured geometry and each timeline frame, and
 * frames are drawn on demand (one render per change), never while off-screen, while the tab is hidden or
 * once the DOM spread has taken over.
 *
 * Coordinates: one world unit = one CSS px at the book's z = 0, the camera sits at the CSS perspective
 * distance, so CSS `rotateX(a) rotateZ(b)` = three `rotation.set(-a, 0, -b, 'XYZ')` (y is flipped).
 */
import { useEffect, useRef } from "react";
import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Euler,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from "three";

import {
  type BookFrame,
  type BookGeometry,
  HANDOFF,
  hingeZ,
} from "./bookTimeline";
import {
  BOOK_COLORS as C,
  type CoverImages,
  drawCover,
  drawInside,
  drawPageEdge,
  drawPageTop,
  drawShadow,
  loadCoverImages,
} from "./coverArt";

export interface BookSceneApi {
  setGeometry(g: BookGeometry): void;
  update(f: BookFrame): void;
}

export interface BookSceneProps {
  /**
   * Called with the API as soon as the renderer exists (`ready` false: push geometry and frames), again once
   * the cover art is drawn (`ready` true: the canvas can be shown), and with null when it is gone.
   */
  onReady: (api: BookSceneApi | null, ready: boolean) => void;
  className?: string;
}

const DEG = Math.PI / 180;

/*
 * Light, calibrated so the paper hands off to the flat DOM page without a brightness step.
 * three.js lights are physical (r155+): a Lambert surface returns albedo × irradiance / π, so intensity 1 is
 * not "full colour" — π is. The old 0.66 ambient + 0.4 key therefore drew every lit face at about a third of
 * its colour in linear light (the cream pages came out grey, ~#9c9991 instead of #fbf5ea, until the DOM took
 * over). Below, intensities are fractions of π, and the ambient is chosen so that ambient + key·cos(θ) = 1
 * exactly for the top faces (page block, open endpaper) at the handoff pose: there they show their texture
 * colours unchanged, the same pixels as the DOM pages. Earlier poses stay within ~2 % of that.
 */
const KEY_DIR = new Vector3(-0.35, 0.6, 1).normalize();
const KEY = 0.4;
const HANDOFF_NORMAL = new Vector3(0, 0, 1).applyEuler(
  new Euler(-HANDOFF.rx * DEG, 0, -HANDOFF.rz * DEG, "XYZ"),
);
const AMBIENT = 1 - KEY * Math.max(0, HANDOFF_NORMAL.dot(KEY_DIR));

interface Controller {
  dispose(): void;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(2, Math.round(w));
  c.height = Math.max(2, Math.round(h));
  return c;
}

function canvasTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

function createController(
  host: HTMLDivElement,
  onReady: (api: BookSceneApi | null, ready: boolean) => void,
): Controller & { api: BookSceneApi } {
  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "default",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 1, 10000);
  // Soft light: mostly ambient, a gentle key from the upper left (see AMBIENT / KEY above), so the top faces
  // match the flat DOM colours they hand off to, and the edges fall into a light shade.
  scene.add(new AmbientLight(0xffffff, AMBIENT * Math.PI));
  const key = new DirectionalLight(0xffffff, KEY * Math.PI);
  key.position.copy(KEY_DIR);
  scene.add(key);

  const outer = new Group();
  const inner = new Group();
  const coverPivot = new Group();
  outer.add(inner);
  inner.add(coverPivot);
  scene.add(outer);

  // Static textures (the top page is drawn with the cover, once its picture is loaded).
  const edgeCanvas = makeCanvas(16, 48);
  drawPageEdge(edgeCanvas);
  const shadowCanvas = makeCanvas(256, 256);
  drawShadow(shadowCanvas);
  const texEdge = canvasTexture(edgeCanvas, aniso);
  const texShadow = canvasTexture(shadowCanvas, 1);
  let texCover: CanvasTexture | null = null;
  let texInside: CanvasTexture | null = null;
  let texTop: CanvasTexture | null = null;

  const white = new Color(0xffffff);
  const mat = {
    board: new MeshLambertMaterial({ color: C.board }),
    boardEdge: new MeshLambertMaterial({ color: C.boardEdge }),
    cover: new MeshLambertMaterial({ color: C.board }),
    inside: new MeshLambertMaterial({ color: C.board }),
    pageTop: new MeshLambertMaterial({ color: C.cream }),
    pageEdge: new MeshLambertMaterial({ color: white, map: texEdge }),
    pageSide: new MeshLambertMaterial({ color: C.sandLight }),
    shadowR: new MeshBasicMaterial({
      map: texShadow,
      transparent: true,
      depthWrite: false,
    }),
    shadowL: new MeshBasicMaterial({
      map: texShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    }),
  };

  let geometries: BufferGeometry[] = [];
  let meshes: Mesh[] = [];
  let spine: Mesh | null = null;
  let geo: BookGeometry | null = null;
  let frame: BookFrame | null = null;
  let images: CoverImages | null = null;
  let disposed = false;
  let ready = false;

  /* ------------------------------------------------------------------ textures that depend on layout */

  async function drawCoverTextures(): Promise<void> {
    if (!geo) return;
    const g = geo;
    images ??= await loadCoverImages();
    if (disposed || geo !== g) return;
    const boardW = g.pageW + g.overhang;
    const boardH = g.pageH + g.overhang * 2;
    // The printed cover carries fine type (the ministry and embassy lines): a large texture keeps it crisp on
    // high-density screens.
    const cw = 2048;
    const ch = Math.round((cw * boardH) / boardW);
    const coverCanvas = makeCanvas(cw, ch);
    drawCover(coverCanvas, images);
    const insideCanvas = makeCanvas(512, Math.round((512 * boardH) / boardW));
    drawInside(
      insideCanvas,
      (512 * g.overhang) / boardW,
      (insideCanvas.height * g.overhang) / boardH,
    );
    // The title page, printed: it shows as the cover opens and hands off to the same picture in the DOM.
    const topCanvas = makeCanvas(cw, Math.round((cw * g.pageH) / g.pageW));
    drawPageTop(topCanvas, images);

    texCover?.dispose();
    texInside?.dispose();
    texTop?.dispose();
    texCover = canvasTexture(coverCanvas, aniso);
    texInside = canvasTexture(insideCanvas, aniso);
    texTop = canvasTexture(topCanvas, aniso);
    for (const [m, tex] of [
      [mat.cover, texCover],
      [mat.inside, texInside],
      [mat.pageTop, texTop],
    ] as const) {
      m.map = tex;
      m.color.copy(white);
      m.needsUpdate = true;
    }
    invalidate();
    if (!ready) {
      ready = true;
      onReady(api, true);
    }
  }

  /* ------------------------------------------------------------------ meshes */

  function build(g: BookGeometry): void {
    for (const m of meshes) m.removeFromParent();
    for (const gg of geometries) gg.dispose();
    meshes = [];
    geometries = [];

    const { pageW: W, pageH: H, thickness: T, board: B, overhang: O } = g;
    const boardW = W + O;
    const boardH = H + O * 2;
    const add = (
      geometry: BufferGeometry,
      material: Material | Material[],
      parent: Group,
    ) => {
      const mesh = new Mesh(geometry, material);
      geometries.push(geometry);
      meshes.push(mesh);
      parent.add(mesh);
      return mesh;
    };
    // BoxGeometry material order: +x, -x, +y (far edge), -y (near edge, visible), +z (top), -z (bottom).
    const e = mat.boardEdge;
    add(
      new BoxGeometry(boardW, boardH, B),
      [e, e, e, e, mat.board, mat.board],
      inner,
    ).position.set(boardW / 2, 0, -B / 2);
    add(
      new BoxGeometry(W, H, T),
      [
        mat.pageSide,
        mat.pageSide,
        mat.pageSide,
        mat.pageEdge,
        mat.pageTop,
        mat.pageSide,
      ],
      inner,
    ).position.set(W / 2, 0, T / 2);
    spine = add(new BoxGeometry(B, boardH, 1), e, inner);
    add(
      new BoxGeometry(boardW, boardH, B),
      [e, e, e, e, mat.cover, mat.inside],
      coverPivot,
    ).position.set(boardW / 2, 0, B / 2);
    // Contact shadows, the same boxes as book.css `.pho-book-shadow` (1.18 W × 1.2 H, centred ±0.53 W).
    const sr = add(new PlaneGeometry(W * 1.18, H * 1.2), mat.shadowR, inner);
    sr.position.set(W * 0.53, 0, -B - 1);
    sr.renderOrder = -1;
    const sl = add(new PlaneGeometry(W * 1.18, H * 1.2), mat.shadowL, inner);
    sl.position.set(-W * 0.53, 0, -B - 1);
    sl.renderOrder = -1;
  }

  function applyFrame(g: BookGeometry, f: BookFrame): void {
    outer.position.set(g.offsetX, -(g.offsetY + f.y), 0);
    outer.rotation.set(-f.rx * DEG, 0, -f.rz * DEG, "XYZ");
    outer.scale.setScalar(f.s);
    inner.position.set(f.fx, 0, 0);
    const hz = hingeZ(f.cover, g.thickness);
    coverPivot.position.set(0, 0, hz);
    coverPivot.rotation.set(0, -Math.PI * f.cover, 0);
    if (spine) {
      // The spine spans the back board to the hinge, and shrinks as the hinge drops.
      spine.scale.z = hz + g.board * 2;
      spine.position.set(-g.board / 2, 0, hz / 2);
    }
    mat.shadowL.opacity = f.cover * f.cover; // same ramp as BookSection's DOM shadow
  }

  /* ------------------------------------------------------------------ on-demand rendering */

  let raf = 0;
  let dirty = true;
  let inView = true;

  function canRender(): boolean {
    return (
      !disposed &&
      inView &&
      !document.hidden &&
      geo !== null &&
      frame !== null &&
      frame.skin > 0
    );
  }

  function tick(): void {
    raf = 0;
    if (!dirty || !canRender() || !geo || !frame) return;
    dirty = false;
    applyFrame(geo, frame);
    renderer.render(scene, camera);
  }

  function invalidate(): void {
    dirty = true;
    if (!raf && canRender()) raf = requestAnimationFrame(tick);
  }

  const io = new IntersectionObserver(
    ([entry]) => {
      inView = entry?.isIntersecting ?? true;
      if (inView) invalidate();
    },
    { rootMargin: "10% 0px" },
  );
  io.observe(host);
  const onVisibility = () => invalidate();
  document.addEventListener("visibilitychange", onVisibility);
  const onLost = (e: Event) => {
    e.preventDefault();
    ready = false;
    onReady(null, false);
  };
  canvas.addEventListener("webglcontextlost", onLost);

  const api: BookSceneApi = {
    setGeometry(g) {
      const prev = geo;
      geo = g;
      renderer.setSize(g.stageW, g.stageH, true);
      camera.aspect = g.stageW / g.stageH;
      camera.fov =
        2 * Math.atan(g.stageH / 2 / g.perspective) * (180 / Math.PI);
      camera.position.set(0, 0, g.perspective);
      camera.near = g.perspective * 0.05;
      camera.far = g.perspective * 4;
      camera.updateProjectionMatrix();
      const shapeChanged =
        !prev ||
        prev.pageW !== g.pageW ||
        prev.pageH !== g.pageH ||
        prev.thickness !== g.thickness ||
        prev.board !== g.board ||
        prev.overhang !== g.overhang;
      if (shapeChanged) {
        build(g);
        void drawCoverTextures();
      }
      invalidate();
    },
    update(f) {
      frame = f;
      invalidate();
    },
  };

  return {
    api,
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      for (const m of meshes) m.removeFromParent();
      for (const g of geometries) g.dispose();
      for (const m of Object.values(mat)) m.dispose();
      for (const t of [texTop, texEdge, texShadow, texCover, texInside])
        t?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

/** Lazy default export: `React.lazy(() => import('./BookScene'))`. */
export default function BookScene({ onReady, className }: BookSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let ctl: Controller & { api: BookSceneApi };
    try {
      ctl = createController(host, onReady);
    } catch {
      onReady(null, false);
      return;
    }
    onReady(ctl.api, false);
    return () => {
      ctl.dispose();
      onReady(null, false);
    };
  }, [onReady]);

  return <div ref={hostRef} className={className} aria-hidden="true" />;
}
