import { useEffect, useRef } from "react";

import {
  DEFAULT_CAMERA,
  DEFAULT_PARAMS,
  HEIGHTMAP_BBOX,
  lonLatToWorld,
  type ScreenPoint,
  type TerrainCameraState,
  type TerrainParams,
  type TerrainSceneApi,
  type TerrainSceneProps,
  TERRAIN_PALETTE,
  TERRAIN_STOPS,
} from "../contract";

/*
 * Stand-in for TerrainScene.tsx (dev only, `/dev/terrain?mock=1`, or automatically while the real scene file
 * does not exist). Implements TerrainSceneApi with a plain pinhole camera that follows the contract's camera
 * conventions (orbit around lon/lat, pitch from straight down, compass heading) and draws a graticule, the
 * heightmap bbox and the stops on a 2D canvas, so the HUD can be laid out and tested without three.js.
 */

/** Same vertical FOV as TerrainScene.tsx, so the mock frames shots like the real scene. */
const FOV_DEG = 32;
const NEAR_KM = 1;

type Vec3 = [number, number, number];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

interface Basis {
  eye: Vec3;
  right: Vec3;
  up: Vec3;
  fwd: Vec3;
}

/** Camera basis in world km (+x east, +y up, -z north), as the contract describes the orbit. */
function cameraBasis(c: TerrainCameraState): Basis {
  const [tx, tz] = lonLatToWorld(c.lon, c.lat);
  const p = (c.pitch * Math.PI) / 180;
  const h = (c.heading * Math.PI) / 180;
  // Horizontal look direction for the heading (0 = north = -z, 90 = east = +x).
  const hx = Math.sin(h);
  const hz = -Math.cos(h);
  const eye: Vec3 = [
    tx - hx * c.distance * Math.sin(p),
    c.distance * Math.cos(p),
    tz - hz * c.distance * Math.sin(p),
  ];
  const fwd: Vec3 = [hx * Math.sin(p), -Math.cos(p), hz * Math.sin(p)];
  const right: Vec3 = [Math.cos(h), 0, Math.sin(h)];
  // up = right × fwd
  const up: Vec3 = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];
  return { eye, right, up, fwd };
}

function projectWith(
  b: Basis,
  w: number,
  hgt: number,
  lon: number,
  lat: number,
  elevM: number,
): ScreenPoint {
  const [x, z] = lonLatToWorld(lon, lat);
  const v: Vec3 = [x - b.eye[0], elevM / 1000 - b.eye[1], z - b.eye[2]];
  const depth = dot(v, b.fwd);
  if (depth < NEAR_KM) return { x: -1, y: -1, visible: false };
  const f = hgt / 2 / Math.tan((FOV_DEG * Math.PI) / 360);
  const sx = w / 2 + (dot(v, b.right) / depth) * f;
  const sy = hgt / 2 - (dot(v, b.up) / depth) * f;
  return { x: sx, y: sy, visible: sx >= 0 && sx <= w && sy >= 0 && sy <= hgt };
}

export default function MockTerrainScene({
  onReady,
  initialCamera,
  initialParams,
  className,
}: TerrainSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Read once: like the real scene, the initial props only seed the state.
  const seed = useRef({
    camera: initialCamera ?? DEFAULT_CAMERA,
    params: initialParams,
  });
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let camera: TerrainCameraState = { ...seed.current.camera };
    let params: TerrainParams = { ...DEFAULT_PARAMS, ...seed.current.params };
    let activeId: string | null = null;
    let highlighted: readonly string[] = [];
    const frameListeners = new Set<() => void>();
    const size = () => ({ w: canvas.clientWidth, h: canvas.clientHeight });

    const api: TerrainSceneApi = {
      setCamera: (s) => {
        camera = { ...s };
      },
      getCamera: () => ({ ...camera }),
      setParams: (p) => {
        params = { ...params, ...p };
      },
      setActiveStop: (id) => {
        activeId = id;
      },
      // The mock has no province shapes: it rings the highlighted provinces' stops instead.
      setHighlightProvinces: (codes) => {
        highlighted = [...codes];
      },
      onFrame: (cb) => {
        frameListeners.add(cb);
        return () => void frameListeners.delete(cb);
      },
      project: (lon, lat, elevationM = 0) => {
        const { w, h } = size();
        return projectWith(cameraBasis(camera), w, h, lon, lat, elevationM);
      },
    };

    let raf = 0;
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const { w, h } = size();
      if (
        canvas.width !== Math.round(w * dpr) ||
        canvas.height !== Math.round(h * dpr)
      ) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const b = cameraBasis(camera);
      const P = (lon: number, lat: number, e = 0) =>
        projectWith(b, w, h, lon, lat, e);

      const line = (pts: [number, number][], stroke: string, width: number) => {
        ctx.beginPath();
        let pen = false;
        for (const [lon, lat] of pts) {
          const p = P(lon, lat);
          const behind = !p.visible && p.x === -1 && p.y === -1;
          const ok =
            !behind && p.x > -w && p.x < 2 * w && p.y > -h && p.y < 2 * h;
          if (!ok) {
            pen = false;
            continue;
          }
          if (pen) ctx.lineTo(p.x, p.y);
          else ctx.moveTo(p.x, p.y);
          pen = true;
        }
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.stroke();
      };

      // Graticule every degree, contour colour at the contour opacity.
      const a = params.contourOpacity * 0.35;
      for (let lat = 4; lat <= 26; lat++) {
        const pts: [number, number][] = [];
        for (let lon = 98; lon <= 122; lon += 0.5) pts.push([lon, lat]);
        line(
          pts,
          `rgb(241 230 192 / ${lat % 2 === 0 ? a * 1.6 : a})`,
          lat % 2 === 0 ? 1 : 0.6,
        );
      }
      for (let lon = 98; lon <= 122; lon++) {
        const pts: [number, number][] = [];
        for (let lat = 4; lat <= 26; lat += 0.5) pts.push([lon, lat]);
        line(pts, `rgb(241 230 192 / ${a})`, 0.6);
      }
      const { west, east, south, north } = HEIGHTMAP_BBOX;
      line(
        [
          [west, north],
          [east, north],
          [east, south],
          [west, south],
          [west, north],
        ],
        "rgb(207 229 226 / 0.35)",
        1,
      );

      // Stops: ring on the ground, a short beam up.
      for (const s of TERRAIN_STOPS) {
        const active = s.id === activeId;
        const g = P(s.lon, s.lat);
        if (!g.visible) continue;
        const top = P(s.lon, s.lat, active ? 60000 : 30000);
        ctx.strokeStyle = active
          ? TERRAIN_PALETTE.markerCore
          : TERRAIN_PALETTE.marker;
        ctx.lineWidth = active ? 2 : 1.5;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y);
        ctx.lineTo(top.x, top.y);
        ctx.stroke();
        ctx.strokeStyle = TERRAIN_PALETTE.marker;
        ctx.beginPath();
        ctx.ellipse(
          g.x,
          g.y,
          active ? 14 : 8,
          active ? 7 : 4,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
        if (highlighted.includes(s.provinceCode)) {
          ctx.strokeStyle = "rgb(207 229 226 / 0.45)";
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.ellipse(g.x, g.y, 46, 23, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      for (const cb of frameListeners) cb();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(() => {
      draw();
      onReadyRef.current(api);
    });
    return () => {
      cancelAnimationFrame(raf);
      onReadyRef.current(null);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ display: "block", width: "100%", height: "100%" }}
    />
  );
}
