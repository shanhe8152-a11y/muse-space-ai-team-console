// 3D 办公室：低多边形卡通办公室，队友们坐在各自工位前。
// 7 位队友是精细的 Q 版精灵贴图（billboard，始终朝向相机）；
// 没有专属贴图的新队友走通用几何小人。
// - 拖动旋转 / 滚轮·双指缩放（OrbitControls，视角上下限受控）
// - 点小人或头顶名牌 → onSelect 打开详情/编辑
// - 在线显示器亮屏、敲键盘；离线变灰、低头；全员加速时全员跳一下
// - WebGL 不可用时回调 onFallback，App 降级为原来的 2D 卡片布局

import { memo, useEffect, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { spriteForName } from "./sprites";

export type OfficeTeammate = {
  id: number;
  name: string;
  role: string;
  online: boolean;
  hairStyle: "short" | "long" | "bun" | "bow";
  hairColor: string;
  shirtColor: string;
  openTaskCount: number;
};

type AnimatedMate = {
  id: number;
  online: boolean;
  busy: boolean;
  index: number;
  phase: number;
  charGroup: THREE.Group;
  baseY: number;
  head: THREE.Group | null;
  armL: THREE.Group | null;
  armR: THREE.Group | null;
  spriteMat: THREE.SpriteMaterial | null;
  screenMat: THREE.MeshStandardMaterial | null;
  anchor: THREE.Object3D;
};

type SceneApi = {
  rebuild: (mates: OfficeTeammate[]) => void;
  resetView: () => void;
  setBoost: () => void;
  dispose: () => void;
};

const SKIN = "#ffd9b8";
const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function mat(color: string, roughness = 0.85, flat = false): THREE.MeshStandardMaterial {
  const key = `${color}|${roughness}|${flat ? 1 : 0}`;
  let material = materialCache.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: 0,
      flatShading: flat,
    });
    materialCache.set(key, material);
  }
  return material;
}

/** Offline teammates fade toward gray. */
function faded(hex: string, offline: boolean): string {
  if (!offline) return hex;
  const color = new THREE.Color(hex).lerp(new THREE.Color("#9aa3ad"), 0.72);
  return `#${color.getHexString()}`;
}

function shadowed<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function box(
  w: number,
  h: number,
  d: number,
  color: string,
  x = 0,
  y = 0,
  z = 0,
  rounded = 0,
): THREE.Mesh {
  const geometry =
    rounded > 0
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(rounded, Math.min(w, h, d) / 2.01))
      : new THREE.BoxGeometry(w, h, d);
  const mesh = shadowed(new THREE.Mesh(geometry, mat(color)));
  mesh.position.set(x, y, z);
  return mesh;
}

function cyl(
  rTop: number,
  rBottom: number,
  h: number,
  color: string,
  x = 0,
  y = 0,
  z = 0,
  segments = 20,
): THREE.Mesh {
  const mesh = shadowed(
    new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments), mat(color)),
  );
  mesh.position.set(x, y, z);
  return mesh;
}

function ball(r: number, color: string, x = 0, y = 0, z = 0, flat = false): THREE.Mesh {
  const mesh = shadowed(
    new THREE.Mesh(new THREE.SphereGeometry(r, flat ? 10 : 24, flat ? 8 : 18), mat(color, 0.8, flat)),
  );
  mesh.position.set(x, y, z);
  return mesh;
}

function capsule(r: number, length: number, color: string, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(r, length, 6, 14), mat(color)));
  mesh.position.set(x, y, z);
  return mesh;
}

type CharacterBuild = {
  group: THREE.Group;
  baseY: number;
  seatZ: number;
  anchorY: number;
  head?: THREE.Group;
  armL?: THREE.Group;
  armR?: THREE.Group;
  spriteMat?: THREE.SpriteMaterial;
};

function canvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function woodTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(512, 512, (ctx, w, h) => {
    const tones = ["#c99a63", "#bf8f57", "#d2a36b", "#c4935c"];
    const rows = 8;
    for (let i = 0; i < rows; i++) {
      ctx.fillStyle = tones[i % tones.length] ?? "#c99a63";
      ctx.fillRect(0, (h / rows) * i, w, h / rows);
      ctx.fillStyle = "rgba(120,72,32,0.55)";
      ctx.fillRect(0, (h / rows) * i, w, 3);
      // plank seams, staggered
      const seam = ((i * 197) % w) + 40;
      ctx.fillRect(seam % w, (h / rows) * i, 3, h / rows);
      // grain
      ctx.strokeStyle = "rgba(146,92,44,0.35)";
      ctx.lineWidth = 2;
      for (let g = 0; g < 3; g++) {
        const gy = (h / rows) * i + 12 + g * 18 + (i % 3) * 4;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(w * 0.3, gy + 5, w * 0.7, gy - 5, w, gy + 3);
        ctx.stroke();
      }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2.4);
  return texture;
}

function windowTexture(seed: number): THREE.CanvasTexture {
  return canvasTexture(384, 448, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#7ec3f5");
    sky.addColorStop(0.55, "#bfe4fb");
    sky.addColorStop(1, "#fdf3d8");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // sun
    const sunX = w * (0.25 + seed * 0.22);
    const glow = ctx.createRadialGradient(sunX, h * 0.24, 8, sunX, h * 0.24, 110);
    glow.addColorStop(0, "rgba(255,236,170,0.95)");
    glow.addColorStop(1, "rgba(255,236,170,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff3b0";
    ctx.beginPath();
    ctx.arc(sunX, h * 0.24, 34, 0, Math.PI * 2);
    ctx.fill();
    // clouds
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    const cloud = (cx: number, cy: number, s: number) => {
      for (const [dx, dy, r] of [
        [0, 0, 30],
        [34, 6, 24],
        [-34, 8, 22],
        [8, -14, 24],
      ] as const) {
        ctx.beginPath();
        ctx.arc(cx + dx * s, cy + dy * s, r * s, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    cloud(w * (0.7 - seed * 0.12), h * 0.2, 1);
    cloud(w * (0.3 + seed * 0.15), h * 0.42, 0.75);
    // distant buildings + hills
    ctx.fillStyle = "#9db8d6";
    const buildings: [number, number, number][] = [
      [0.02, 0.3, 0.16],
      [0.2, 0.42, 0.14],
      [0.62, 0.36, 0.17],
      [0.82, 0.28, 0.16],
    ];
    for (const [bx, bh, bw] of buildings) {
      ctx.fillRect(w * bx, h * (0.92 - bh), w * bw, h * bh);
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      for (let r = 0; r < 5; r++)
        for (let c = 0; c < 3; c++)
          ctx.fillRect(w * bx + 8 + c * 16, h * (0.92 - bh) + 12 + r * 26, 8, 12);
      ctx.fillStyle = "#9db8d6";
    }
    ctx.fillStyle = "#8fce9b";
    ctx.beginPath();
    ctx.ellipse(w * 0.25, h * 1.02, w * 0.55, h * 0.22, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.85, h * 1.04, w * 0.5, h * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

function screenTexture(accent: string, online: boolean): THREE.CanvasTexture {
  return canvasTexture(320, 200, (ctx, w, h) => {
    ctx.fillStyle = online ? "#14263f" : "#2b3038";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = online ? "#1d3557" : "#343a44";
    ctx.fillRect(0, 0, w, 26);
    for (const [i, color] of ["#ff5f57", "#febc2e", "#28c840"].entries()) {
      ctx.fillStyle = online ? color : "#5a626e";
      ctx.beginPath();
      ctx.arc(18 + i * 20, 13, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!online) {
      ctx.fillStyle = "#6b7482";
      ctx.font = "600 22px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Z z z", w / 2, h / 2 + 8);
      return;
    }
    const lineColors = [accent, "#7dd3fc", "#a5b4fc", "#fda4af", "#86efac", "#e2e8f0"];
    let y = 48;
    for (let row = 0; row < 7; row++) {
      let x = 18 + (row % 3) * 26;
      const segments = 2 + ((row * 7) % 3);
      for (let s = 0; s < segments; s++) {
        const len = 34 + ((row * 31 + s * 47) % 70);
        ctx.fillStyle = lineColors[(row + s) % lineColors.length] ?? "#e2e8f0";
        ctx.beginPath();
        ctx.roundRect(x, y, Math.min(len, w - x - 14), 9, 4.5);
        ctx.fill();
        x += len + 14;
        if (x > w - 50) break;
      }
      y += 21;
    }
  });
}

function whiteboardTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 340, (ctx, w, h) => {
    ctx.fillStyle = "#fbfdff";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#2456e6";
    ctx.font = "700 34px 'PingFang SC','Microsoft YaHei',sans-serif";
    ctx.fillText("本周计划", 28, 52);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(28, 68);
    ctx.lineTo(180, 68);
    ctx.stroke();
    const notes: [string, string][] = [
      ["#fde68a", "选题"],
      ["#bbf7d0", "脚本"],
      ["#bfdbfe", "拍摄"],
      ["#fbcfe8", "发布"],
    ];
    notes.forEach(([color, text], i) => {
      const x = 28 + i * 112;
      ctx.save();
      ctx.translate(x + 48, 140);
      ctx.rotate((i % 2 === 0 ? -1 : 1) * 0.04);
      ctx.fillStyle = color;
      ctx.fillRect(-48, -44, 96, 88);
      ctx.fillStyle = "#334155";
      ctx.font = "600 26px 'PingFang SC','Microsoft YaHei',sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(text, 0, 10);
      ctx.restore();
    });
    // rising chart
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(40, 300);
    ctx.lineTo(470, 300);
    ctx.stroke();
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 6;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(50, 292);
    ctx.lineTo(160, 262);
    ctx.lineTo(260, 272);
    ctx.lineTo(370, 232);
    ctx.lineTo(462, 208);
    ctx.stroke();
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.moveTo(462, 208);
    ctx.lineTo(438, 206);
    ctx.lineTo(452, 228);
    ctx.closePath();
    ctx.fill();
  });
}

function posterTexture(): THREE.CanvasTexture {
  return canvasTexture(300, 400, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#2f5fe0");
    grad.addColorStop(1, "#7c4dff");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      ctx.arc((i * 83) % w, (i * 57) % (h * 0.7), 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // rocket
    ctx.save();
    ctx.translate(w / 2, h * 0.38);
    ctx.rotate(0.5);
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e23b4e";
    ctx.beginPath();
    ctx.moveTo(-34, 30);
    ctx.lineTo(-62, 78);
    ctx.lineTo(-20, 66);
    ctx.closePath();
    ctx.moveTo(34, 30);
    ctx.lineTo(62, 78);
    ctx.lineTo(20, 66);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#7dd3fc";
    ctx.beginPath();
    ctx.arc(0, -18, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.moveTo(-16, 70);
    ctx.lineTo(0, 118);
    ctx.lineTo(16, 70);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 44px 'PingFang SC','Microsoft YaHei',sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("冲呀！", w / 2, h * 0.86);
  });
}

function rugTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const rings = ["#2e7d74", "#f3e5cf", "#57a99e", "#f3e5cf", "#2e7d74", "#e9c46a"];
    rings.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w / 2 - i * 34, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = "#f6ead2";
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 52, 0, Math.PI * 2);
    ctx.fill();
  });
}

function plant(scale = 1): THREE.Group {
  const group = new THREE.Group();
  const pot = cyl(0.3, 0.23, 0.42, "#c96f4a", 0, 0.21, 0);
  const soil = cyl(0.27, 0.27, 0.05, "#5b4030", 0, 0.43, 0);
  const trunk = cyl(0.045, 0.06, 0.55, "#7a5230", 0, 0.68, 0);
  group.add(pot, soil, trunk);
  const greens = ["#3e9e5f", "#2f8a4e", "#57b06e", "#27804a"];
  const blobs: [number, number, number, number][] = [
    [0, 1.25, 0, 0.42],
    [-0.34, 1.02, 0.1, 0.3],
    [0.34, 1.05, -0.06, 0.32],
    [0.08, 1.5, 0.14, 0.3],
    [-0.14, 1.42, -0.2, 0.27],
  ];
  blobs.forEach(([x, y, z, r], i) => {
    group.add(ball(r, greens[i % greens.length] ?? "#3e9e5f", x, y, z, true));
  });
  group.scale.setScalar(scale);
  return group;
}

function bookshelf(): THREE.Group {
  const group = new THREE.Group();
  const frame = "#8a5a36";
  group.add(box(0.1, 2.6, 0.55, frame, -0.85, 1.3, 0));
  group.add(box(0.1, 2.6, 0.55, frame, 0.85, 1.3, 0));
  group.add(box(1.8, 0.1, 0.55, frame, 0, 2.62, 0));
  group.add(box(1.8, 0.1, 0.55, frame, 0, 0.06, 0));
  group.add(box(1.7, 2.6, 0.06, "#75502f", 0, 1.3, -0.26));
  const bookColors = ["#e23b4e", "#2456e6", "#f59e0b", "#2e9e5b", "#7c4dff", "#0ea5b7", "#d94f70", "#e9c46a"];
  for (let shelf = 0; shelf < 3; shelf++) {
    const baseY = 0.11 + shelf * 0.84;
    if (shelf > 0) group.add(box(1.66, 0.08, 0.5, frame, 0, baseY - 0.04, 0));
    let x = -0.72;
    let i = shelf * 5;
    while (x < 0.62) {
      const bw = 0.11 + ((i * 37) % 5) * 0.018;
      const bh = 0.52 + ((i * 53) % 4) * 0.07;
      if (i % 9 === 7) {
        x += 0.16; // gap with a small plant / box later
      } else {
        const book = box(bw, bh, 0.36, bookColors[i % bookColors.length] ?? "#2456e6", x + bw / 2, baseY + bh / 2, 0.02, 0.015);
        if (i % 11 === 5) book.rotation.z = 0.14;
        group.add(book);
      }
      x += bw + 0.025;
      i++;
    }
  }
  const tinyPlant = plant(0.42);
  tinyPlant.position.set(0.45, 2.67, 0);
  group.add(tinyPlant);
  return group;
}

function buildRoom(scene: THREE.Scene): { clockHands: { hour: THREE.Mesh; minute: THREE.Mesh; second: THREE.Mesh }; lamps: THREE.Group[]; dust: THREE.Points } {
  const room = new THREE.Group();
  scene.add(room);

  // floor
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(17, 0.24, 13),
    new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.75 }),
  );
  floor.position.set(0, -0.12, 0);
  floor.receiveShadow = true;
  room.add(floor);
  // floor skirt so the diorama edge reads finished
  room.add(box(17.3, 0.3, 13.3, "#a9743f", 0, -0.3, 0));

  // walls: back + left
  const wallColor = "#f4ead9";
  const backWall = box(17, 6.4, 0.24, wallColor, 0, 3.2, -5.6);
  const leftWall = box(0.24, 6.4, 13, "#efe2cc", -8.4, 3.2, 0);
  backWall.castShadow = false;
  leftWall.castShadow = false;
  room.add(backWall, leftWall);
  // baseboards
  room.add(box(17, 0.28, 0.08, "#ffffff", 0, 0.14, -5.44));
  room.add(box(0.08, 0.28, 13, "#ffffff", -8.24, 0.14, 0));
  // wainscot stripe on back wall
  room.add(box(17, 0.1, 0.05, "#d9c39a", 0, 1.15, -5.46));

  // windows on the back wall
  [-5.1, 0, 5.1].forEach((wx, i) => {
    const win = new THREE.Group();
    win.position.set(wx, 3.55, -5.46);
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 3.5),
      new THREE.MeshBasicMaterial({ map: windowTexture(i) }),
    );
    win.add(pane);
    const frameColor = "#ffffff";
    win.add(box(3.34, 0.16, 0.12, frameColor, 0, 1.82, 0.03));
    win.add(box(3.34, 0.16, 0.12, frameColor, 0, -1.82, 0.03));
    win.add(box(0.16, 3.8, 0.12, frameColor, -1.63, 0, 0.03));
    win.add(box(0.16, 3.8, 0.12, frameColor, 1.63, 0, 0.03));
    win.add(box(0.09, 3.5, 0.08, frameColor, 0, 0, 0.04));
    win.add(box(3.1, 0.09, 0.08, frameColor, 0, 0.35, 0.04));
    // sill + tiny plant on the middle sill
    win.add(box(3.6, 0.1, 0.34, "#e8d9bd", 0, -1.95, 0.14));
    if (i === 1) {
      const sillPlant = plant(0.34);
      sillPlant.position.set(1.05, -1.9, 0.16);
      win.add(sillPlant);
    }
    room.add(win);
  });

  // rug
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 40),
    new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 0.95 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.015, 0.4);
  rug.scale.set(1.35, 0.85, 1);
  rug.receiveShadow = true;
  room.add(rug);

  // whiteboard on the left wall
  const board = new THREE.Group();
  board.position.set(-8.24, 3.1, -1.6);
  board.rotation.y = Math.PI / 2;
  board.add(box(3.7, 2.5, 0.09, "#c7d0da", 0, 0, -0.02, 0.04));
  const boardFace = new THREE.Mesh(
    new THREE.PlaneGeometry(3.45, 2.28),
    new THREE.MeshStandardMaterial({ map: whiteboardTexture(), roughness: 0.35 }),
  );
  boardFace.position.z = 0.035;
  board.add(boardFace);
  board.add(box(1.4, 0.07, 0.16, "#aeb9c6", 0, -1.32, 0.08));
  room.add(board);

  // poster on the left wall
  const poster = new THREE.Group();
  poster.position.set(-8.24, 3.3, 2.6);
  poster.rotation.y = Math.PI / 2;
  poster.add(box(1.5, 2.0, 0.06, "#ffffff", 0, 0, -0.01));
  const posterFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.34, 1.84),
    new THREE.MeshStandardMaterial({ map: posterTexture(), roughness: 0.6 }),
  );
  posterFace.position.z = 0.03;
  poster.add(posterFace);
  room.add(poster);

  // wall clock between windows (right side)
  const clock = new THREE.Group();
  clock.position.set(7.35, 4.6, -5.42);
  const rim = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.07, 12, 36), mat("#33526b")));
  const face = cyl(0.52, 0.52, 0.06, "#ffffff", 0, 0, -0.02);
  face.rotation.x = Math.PI / 2;
  clock.add(rim, face);
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const tick = box(0.035, i % 3 === 0 ? 0.13 : 0.08, 0.02, "#33526b", Math.sin(angle) * 0.42, Math.cos(angle) * 0.42, 0.03);
    tick.rotation.z = -angle;
    clock.add(tick);
  }
  const hand = (len: number, wdt: number, color: string) => {
    const geometry = new THREE.BoxGeometry(wdt, len, 0.02);
    geometry.translate(0, len / 2 - 0.05, 0);
    const mesh = new THREE.Mesh(geometry, mat(color));
    mesh.position.z = 0.05;
    clock.add(mesh);
    return mesh;
  };
  const clockHands = {
    hour: hand(0.28, 0.055, "#1d2b3f"),
    minute: hand(0.42, 0.04, "#1d2b3f"),
    second: hand(0.46, 0.018, "#e23b4e"),
  };
  clock.add(ball(0.045, "#e23b4e", 0, 0, 0.06));
  room.add(clock);

  // bookshelf, right-back corner
  const shelf = bookshelf();
  shelf.position.set(7.15, 0, -4.55);
  shelf.rotation.y = -0.0;
  room.add(shelf);

  // plants in corners
  const plantA = plant(1.25);
  plantA.position.set(-7.4, 0, -4.5);
  const plantB = plant(0.95);
  plantB.position.set(-7.6, 0, 4.6);
  const plantC = plant(1.05);
  plantC.position.set(7.7, 0, 3.9);
  room.add(plantA, plantB, plantC);

  // pendant lamps
  const lamps: THREE.Group[] = [];
  [-4.2, 0, 4.2].forEach((lx, i) => {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 6.4, i === 1 ? 0.6 : -1.4);
    const cord = cyl(0.02, 0.02, 1.5, "#4a4a52", 0, -0.75, 0, 8);
    const shade = shadowed(
      new THREE.Mesh(
        new THREE.ConeGeometry(0.52, 0.55, 24, 1, true),
        new THREE.MeshStandardMaterial({ color: "#2e7d74", roughness: 0.5, side: THREE.DoubleSide }),
      ),
    );
    shade.position.y = -1.72;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 18, 14),
      new THREE.MeshStandardMaterial({
        color: "#fff2c4",
        emissive: "#ffca66",
        emissiveIntensity: 1.6,
        roughness: 0.4,
      }),
    );
    bulb.position.y = -1.92;
    lamp.add(cord, shade, bulb);
    lamps.push(lamp);
    room.add(lamp);
  });

  // sofa + coffee table, front-left lounge corner
  const sofa = new THREE.Group();
  sofa.position.set(-6.1, 0, 3.1);
  sofa.rotation.y = 0.5;
  const sofaColor = "#e08a5a";
  sofa.add(box(2.5, 0.55, 1.05, sofaColor, 0, 0.48, 0, 0.14));
  sofa.add(box(2.5, 0.85, 0.32, sofaColor, 0, 0.95, -0.42, 0.14));
  sofa.add(box(0.34, 0.62, 1.05, sofaColor, -1.24, 0.72, 0, 0.14));
  sofa.add(box(0.34, 0.62, 1.05, sofaColor, 1.24, 0.72, 0, 0.14));
  sofa.add(box(1.05, 0.18, 0.85, "#f0a878", -0.56, 0.8, 0.05, 0.08));
  sofa.add(box(1.05, 0.18, 0.85, "#f0a878", 0.56, 0.8, 0.05, 0.08));
  const cushion = box(0.5, 0.5, 0.16, "#2e7d74", -0.75, 1.0, -0.22, 0.09);
  cushion.rotation.z = 0.18;
  sofa.add(cushion);
  room.add(sofa);

  const table = new THREE.Group();
  table.position.set(-4.35, 0, 4.15);
  table.rotation.y = 0.5;
  table.add(cyl(0.62, 0.62, 0.08, "#b07a45", 0, 0.52, 0, 28));
  table.add(cyl(0.06, 0.06, 0.5, "#7a5230", 0, 0.25, 0));
  table.add(cyl(0.34, 0.38, 0.06, "#7a5230", 0, 0.03, 0, 24));
  const tablePlant = plant(0.36);
  tablePlant.position.set(0.22, 0.56, 0.1);
  table.add(tablePlant);
  table.add(box(0.42, 0.06, 0.3, "#2456e6", -0.24, 0.59, -0.08, 0.02));
  room.add(table);

  // filing cabinet + printer-ish box, right side
  const cabinet = new THREE.Group();
  cabinet.position.set(7.6, 0, 0.6);
  cabinet.add(box(1.0, 1.5, 0.7, "#b9c9dd", 0, 0.75, 0, 0.04));
  for (let i = 0; i < 3; i++) {
    cabinet.add(box(0.84, 0.36, 0.04, "#cddbf0", 0, 0.32 + i * 0.44, 0.36, 0.02));
    cabinet.add(box(0.34, 0.05, 0.05, "#7d93b2", 0, 0.32 + i * 0.44, 0.4, 0.02));
  }
  cabinet.add(box(0.8, 0.32, 0.6, "#eef2f7", 0, 1.68, 0, 0.05));
  cabinet.add(box(0.6, 0.05, 0.44, "#ffffff", 0, 1.87, 0.02));
  room.add(cabinet);

  // sun dust motes drifting in the window light
  const dustCount = 130;
  const positions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    positions[i * 3] = -6.5 + Math.random() * 13;
    positions[i * 3 + 1] = 0.6 + Math.random() * 4.2;
    positions[i * 3 + 2] = -4.6 + Math.random() * 7.5;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const sprite = canvasTexture(64, 64, (ctx) => {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(255,240,200,1)");
    grad.addColorStop(1, "rgba(255,240,200,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  });
  const dust = new THREE.Points(
    dustGeometry,
    new THREE.PointsMaterial({
      size: 0.09,
      map: sprite,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  room.add(dust);

  return { clockHands, lamps, dust };
}

function buildGenericCharacter(mate: OfficeTeammate): CharacterBuild {
  const offline = !mate.online;
  const hair = faded(mate.hairColor, offline);
  const shirt = faded(mate.shirtColor, offline);
  const skin = faded(SKIN, offline);
  const group = new THREE.Group();

  // legs (mostly under the desk): thighs forward + shoes
  for (const side of [-1, 1]) {
    const thigh = capsule(0.13, 0.34, faded("#3c4a63", offline), side * 0.19, 0.66, 0.28);
    thigh.rotation.x = Math.PI / 2 - 0.12;
    const shin = capsule(0.105, 0.3, faded("#3c4a63", offline), side * 0.19, 0.34, 0.52);
    const shoe = box(0.2, 0.11, 0.34, faded("#f2f2f2", offline), side * 0.19, 0.07, 0.62, 0.05);
    group.add(thigh, shin, shoe);
  }

  // torso
  const torso = capsule(0.37, 0.42, shirt, 0, 1.14, 0);
  torso.scale.set(1.08, 1, 0.88);
  group.add(torso);
  // collar
  const collar = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.24, 4), mat(faded("#ffffff", offline))));
  collar.position.set(0, 1.42, 0.27);
  collar.rotation.set(Math.PI, Math.PI / 4, 0);
  collar.scale.set(1, 1, 0.4);
  group.add(collar);

  // arms pivoting at the shoulders, hands toward the keyboard
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.4, 1.36, 0.02);
    const sleeve = capsule(0.115, 0.3, shirt, 0, -0.2, 0);
    const hand = ball(0.105, skin, 0, -0.46, 0.02);
    arm.add(sleeve, hand);
    arm.rotation.x = offline ? -0.35 : -1.02;
    arm.rotation.z = side * 0.16;
    group.add(arm);
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // head group (nods / tilts)
  const head = new THREE.Group();
  head.position.set(0, 1.52, 0);
  const skull = ball(0.37, skin, 0, 0.3, 0);
  head.add(skull);
  head.add(ball(0.075, skin, -0.36, 0.3, 0));
  head.add(ball(0.075, skin, 0.36, 0.3, 0));
  // face
  const eyeColor = "#2b2b30";
  if (offline) {
    for (const side of [-1, 1]) {
      const closed = box(0.09, 0.022, 0.02, eyeColor, side * 0.14, 0.32, 0.355);
      head.add(closed);
    }
  } else {
    head.add(ball(0.042, eyeColor, -0.14, 0.33, 0.345));
    head.add(ball(0.042, eyeColor, 0.14, 0.33, 0.345));
    head.add(ball(0.016, "#ffffff", -0.125, 0.35, 0.38));
    head.add(ball(0.016, "#ffffff", 0.155, 0.35, 0.38));
  }
  const smile = shadowed(
    new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.02, 8, 20, Math.PI),
      mat(faded("#8a4b3a", offline)),
    ),
  );
  smile.position.set(0, offline ? 0.16 : 0.2, 0.345);
  smile.rotation.z = Math.PI;
  head.add(smile);
  for (const side of [-1, 1]) {
    const cheek = ball(0.07, faded("#ffb3a0", offline), side * 0.24, 0.2, 0.29);
    cheek.scale.set(1, 0.65, 0.45);
    head.add(cheek);
  }

  // hair by style
  const cap = shadowed(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.395, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
      mat(hair),
    ),
  );
  cap.position.set(0, 0.34, -0.02);
  cap.rotation.x = -0.32;
  head.add(cap);
  if (mate.hairStyle === "long" || mate.hairStyle === "bow") {
    const backHair = capsule(0.34, 0.62, hair, 0, -0.08, -0.24);
    backHair.scale.set(1.12, 1, 0.62);
    head.add(backHair);
    for (const side of [-1, 1]) {
      const strand = capsule(0.11, 0.5, hair, side * 0.36, -0.05, 0.08);
      head.add(strand);
    }
  }
  if (mate.hairStyle === "bun") {
    head.add(ball(0.17, hair, 0, 0.74, -0.1));
  }
  if (mate.hairStyle === "bow") {
    const bowColor = faded("#e23b4e", offline);
    for (const side of [-1, 1]) {
      const wing = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 4), mat(bowColor)));
      wing.position.set(0.24 + side * 0.14, 0.68, 0.12);
      wing.rotation.z = side * (Math.PI / 2 + 0.35);
      wing.scale.set(1, 1, 0.45);
      head.add(wing);
    }
    head.add(ball(0.07, bowColor, 0.24, 0.68, 0.14));
  }
  if (offline) head.rotation.x = 0.3;
  group.add(head);

  return { group, head, armL, armR, baseY: 0.14, seatZ: -0.58, anchorY: 2.84 };
}

// ---- Q 版精灵贴图 ---------------------------------------------------
// 7 位队友用精细的透明底贴图做 billboard 坐在工位上（始终朝向相机，
// 敲键盘时上下浮动）；没有专属贴图的新队友走上面的通用几何小人。

const spriteTextureCache = new Map<string, THREE.Texture>();

function spriteTexture(url: string): THREE.Texture {
  let texture = spriteTextureCache.get(url);
  if (!texture) {
    texture = new THREE.TextureLoader().load(url);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    spriteTextureCache.set(url, texture);
  }
  return texture;
}

function buildSpriteCharacter(mate: OfficeTeammate): CharacterBuild | null {
  const sprite = spriteForName(mate.name);
  if (!sprite) return null;
  const group = new THREE.Group();
  // Normalize: ~2.6 units tall, width-capped so the wide artwork
  // (DeepSeek's whale tail, ikun's basketball) still fits its workstation.
  const height = Math.min(2.6, 2.7 / sprite.aspect);
  const width = height * sprite.aspect;
  const material = new THREE.SpriteMaterial({
    map: spriteTexture(sprite.url),
    alphaTest: 0.08,
    color: mate.online ? "#ffffff" : "#8f979e",
  });
  const billboard = new THREE.Sprite(material);
  billboard.center.set(0.5, 0); // anchor at the bottom edge (the seat)
  billboard.scale.set(width, height, 1);
  group.add(billboard);
  // Bottom tucks behind the desktop/chair; head and torso rise well
  // clear of the monitor so every teammate reads at a glance.
  const baseY = 0.55;
  return { group, baseY, seatZ: -0.42, anchorY: baseY + height + 0.3, spriteMat: material };
}

function buildCharacter(mate: OfficeTeammate): CharacterBuild {
  return buildSpriteCharacter(mate) ?? buildGenericCharacter(mate);
}

const MUG_COLORS = ["#e23b4e", "#2456e6", "#f59e0b", "#2e9e5b", "#7c4dff", "#0ea5b7"];
const CHAIR_COLORS = ["#5b7ba5", "#8a6bb5", "#4f9e8f", "#c2703d", "#b5537a", "#5b7ba5"];

function buildWorkstation(
  mate: OfficeTeammate,
  index: number,
  spriteScale = 1,
): { group: THREE.Group; animated: AnimatedMate } {
  const group = new THREE.Group();
  group.userData.teammateId = mate.id;
  const offline = !mate.online;

  // status ring on the floor
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.28, 1.42, 40),
    new THREE.MeshBasicMaterial({
      color: mate.online ? "#34c759" : "#b6bfca",
      transparent: true,
      opacity: mate.online ? 0.5 : 0.35,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.03, -0.35);
  group.add(ring);

  // desk
  const deskTopColor = "#e8c491";
  group.add(box(2.75, 0.13, 1.2, deskTopColor, 0, 1.02, 0.35, 0.05));
  group.add(box(2.75, 0.05, 1.2, "#f6ddba", 0, 1.1, 0.35, 0.02));
  for (const side of [-1, 1]) {
    group.add(box(0.12, 0.98, 1.0, "#c9a173", side * 1.24, 0.5, 0.35, 0.03));
  }
  group.add(box(2.4, 0.5, 0.08, "#d9b47f", 0, 0.72, -0.16));

  // monitor (screen angled toward the viewer so the glow reads)
  const monitor = new THREE.Group();
  monitor.position.set(-0.72, 1.12, 0.18);
  monitor.rotation.y = 0.34;
  monitor.add(box(0.62, 0.05, 0.42, "#39424f", 0, 0.03, 0.05, 0.02));
  monitor.add(box(0.12, 0.42, 0.08, "#39424f", 0, 0.26, -0.04));
  monitor.add(box(1.28, 0.82, 0.07, "#232a35", 0, 0.72, 0, 0.03));
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTexture(mate.shirtColor, mate.online),
    emissive: "#ffffff",
    emissiveMap: screenTexture(mate.shirtColor, mate.online),
    emissiveIntensity: mate.online ? 0.85 : 0.12,
    roughness: 0.4,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.7), screenMat);
  screen.position.set(0, 0.72, 0.045);
  monitor.add(screen);
  group.add(monitor);

  // keyboard + mouse in front of the character
  const keyboard = box(0.95, 0.05, 0.34, "#eef2f7", 0.42, 1.15, 0.62, 0.02);
  keyboard.rotation.y = -0.06;
  group.add(keyboard);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 8; c++) {
      group.add(
        box(0.085, 0.025, 0.07, (r + c) % 7 === 0 ? mate.shirtColor : "#c7d0da", 0.06 + c * 0.105, 1.185, 0.53 + r * 0.095, 0.01),
      );
    }
  }
  const mouse = ball(0.085, "#39424f", 1.08, 1.16, 0.62);
  mouse.scale.set(0.85, 0.55, 1.25);
  group.add(mouse);

  // mug with coffee
  const mugColor = MUG_COLORS[index % MUG_COLORS.length] ?? "#e23b4e";
  const mug = new THREE.Group();
  mug.position.set(1.12, 1.12, 0.12);
  mug.add(cyl(0.11, 0.095, 0.2, mugColor, 0, 0.1, 0));
  mug.add(cyl(0.095, 0.095, 0.02, "#5b3421", 0, 0.2, 0));
  const handle = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 18, Math.PI), mat(mugColor)));
  handle.position.set(0.12, 0.1, 0);
  handle.rotation.z = -Math.PI / 2;
  mug.add(handle);
  group.add(mug);

  // notebook + pencil, and a small desk plant or book stack alternating
  const notebook = box(0.44, 0.035, 0.58, "#ffffff", -1.08, 1.14, 0.55, 0.015);
  notebook.rotation.y = 0.28;
  group.add(notebook);
  const pencil = cyl(0.018, 0.018, 0.34, "#f59e0b", -1.02, 1.18, 0.5, 8);
  pencil.rotation.set(Math.PI / 2, 0, 0.7);
  group.add(pencil);
  if (index % 2 === 0) {
    const deskPlant = plant(0.3);
    deskPlant.position.set(1.18, 1.12, -0.12);
    group.add(deskPlant);
  } else {
    group.add(box(0.4, 0.09, 0.3, "#2456e6", 1.14, 1.17, -0.1, 0.02));
    const topBook = box(0.36, 0.08, 0.27, "#e23b4e", 1.14, 1.26, -0.1, 0.02);
    topBook.rotation.y = 0.3;
    group.add(topBook);
  }

  // chair
  const chairColor = faded(CHAIR_COLORS[index % CHAIR_COLORS.length] ?? "#5b7ba5", offline);
  const chair = new THREE.Group();
  chair.position.set(0.42, 0, -0.62);
  chair.add(box(0.92, 0.14, 0.85, chairColor, 0, 0.62, 0, 0.06));
  const chairBack = box(0.9, 1.15, 0.14, chairColor, 0, 1.32, -0.44, 0.07);
  chairBack.rotation.x = -0.09;
  chair.add(chairBack);
  chair.add(cyl(0.06, 0.06, 0.52, "#8d99a8", 0, 0.32, 0));
  chair.add(cyl(0.42, 0.46, 0.07, "#6b7889", 0, 0.05, 0, 24));
  group.add(chair);

  // character sitting at the desk, offset right of the monitor
  const built = buildCharacter(mate);
  const charGroup = built.group;
  if (built.spriteMat) charGroup.scale.setScalar(spriteScale);
  charGroup.position.set(0.42, built.baseY, built.seatZ);
  group.add(charGroup);

  const anchor = new THREE.Object3D();
  anchor.position.set(0.42, built.baseY + (built.anchorY - built.baseY) * spriteScale, -0.55);
  group.add(anchor);

  return {
    group,
    animated: {
      id: mate.id,
      online: mate.online,
      busy: mate.openTaskCount > 0,
      index,
      phase: index * 1.37,
      charGroup,
      baseY: built.baseY,
      head: built.head ?? null,
      armL: built.armL ?? null,
      armR: built.armR ?? null,
      spriteMat: built.spriteMat ?? null,
      screenMat,
      anchor,
    },
  };
}

function layoutPositions(count: number): { x: number; z: number; rotY: number }[] {
  if (count === 7) {
    // Lead front-center, four on the raised back platform, two flanking
    // up front: everyone stays in frame, front desks clear the sofa
    // (left) and cabinet (right).
    return [
      { x: 0, z: 2.2, rotY: 0 },
      { x: -5.15, z: -3.35, rotY: 0.12 },
      { x: -1.72, z: -3.55, rotY: 0.04 },
      { x: 1.72, z: -3.55, rotY: -0.04 },
      { x: 5.15, z: -3.35, rotY: -0.12 },
      { x: -3.55, z: 2.0, rotY: 0.08 },
      { x: 3.55, z: 2.0, rotY: -0.08 },
    ];
  }
  if (count === 5) {
    return [
      { x: -4.7, z: -2.55, rotY: 0.1 },
      { x: 0, z: -2.85, rotY: 0 },
      { x: 4.7, z: -2.55, rotY: -0.1 },
      { x: -2.45, z: 1.55, rotY: 0.07 },
      { x: 2.45, z: 1.55, rotY: -0.07 },
    ];
  }
  const cols = count <= 3 ? Math.max(count, 1) : count <= 9 ? 3 : 4;
  const rows = Math.ceil(count / cols);
  const spacingX = cols === 4 ? 3.7 : 4.55;
  const positions: { x: number; z: number; rotY: number }[] = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, count - row * cols);
    const col = i % cols;
    positions.push({
      x: (col - (inRow - 1) / 2) * spacingX,
      z: -2.7 + row * 3.9 + (rows === 1 ? 1.1 : 0),
      rotY: (col - (inRow - 1) / 2) * -0.06,
    });
  }
  return positions;
}

// Memoized: group-chat polling/invalidation must never re-render the
// 3D scene or reset its camera. App passes stable callbacks and the
// teammates array only changes identity when team data really changes;
// inside, the scene rebuilds workstations only on signature change.
export const Office3D = memo(function Office3D({
  teammates,
  boostCount,
  onSelect,
  onFallback,
  resetRef,
}: {
  teammates: OfficeTeammate[];
  boostCount: number;
  onSelect: (id: number) => void;
  onFallback: () => void;
  resetRef: MutableRefObject<(() => void) | null>;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef(new Map<number, HTMLButtonElement>());
  const apiRef = useRef<SceneApi | null>(null);
  const matesRef = useRef(teammates);
  matesRef.current = teammates;
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const fallbackRef = useRef(onFallback);
  fallbackRef.current = onFallback;

  const signature = teammates
    .map(
      (m) =>
        `${m.id}:${m.name}:${m.online ? 1 : 0}:${m.hairStyle}:${m.hairColor}:${m.shirtColor}:${m.openTaskCount > 0 ? 1 : 0}`,
    )
    .join("|");

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      if (!renderer.getContext()) throw new Error("no webgl");
    } catch {
      fallbackRef.current();
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#bfe0f7");
    scene.fog = new THREE.Fog("#cfe7f8", 30, 55);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 7;
    controls.maxDistance = 30;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = 1.42;
    controls.minAzimuthAngle = -1.05;
    controls.maxAzimuthAngle = 1.05;
    controls.target.set(0, 1.15, -0.5);
    // No auto-rotate: the opening frame must show every teammate, and the
    // idle animations already keep the scene alive.
    controls.autoRotate = false;

    const homeView = () => {
      const aspect = container.clientWidth / Math.max(container.clientHeight, 1);
      if (aspect < 0.9) {
        // Phone portrait: wide fov, close enough that all seven
        // teammates themselves (not just their nameplates) fill the frame.
        camera.fov = 54;
        camera.position.set(0, 8.8, 15.4);
      } else if (aspect < 1.15) {
        camera.fov = 50;
        camera.position.set(0, 8.6, 15.0);
      } else {
        camera.fov = 45;
        camera.position.set(0, 8.0, 14.8);
      }
      camera.updateProjectionMatrix();
      controls.target.set(0, 1.35, -0.5);
      controls.update();
    };

    // lights: warm sun through the windows + soft fill
    scene.add(new THREE.HemisphereLight("#dff1ff", "#e8d3ae", 0.95));
    const sun = new THREE.DirectionalLight("#ffe3b3", 2.5);
    sun.position.set(5, 9, -7);
    sun.target.position.set(-1, 0, 3);
    sun.castShadow = true;
    const shadowSize = container.clientWidth < 640 ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.camera.left = -11;
    sun.shadow.camera.right = 11;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -8;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 32;
    sun.shadow.bias = -0.0004;
    scene.add(sun, sun.target);
    const fill = new THREE.DirectionalLight("#ffffff", 0.55);
    fill.position.set(-6, 8, 10);
    scene.add(fill);
    const lampGlow = new THREE.PointLight("#ffd9a0", 14, 13, 1.8);
    lampGlow.position.set(0, 4.3, 0.4);
    scene.add(lampGlow);

    const { clockHands, lamps, dust } = buildRoom(scene);
    const workstations = new THREE.Group();
    scene.add(workstations);

    let animated: AnimatedMate[] = [];
    let boostStart = -Infinity;

    const rebuild = (mates: OfficeTeammate[]) => {
      for (const child of [...workstations.children]) {
        workstations.remove(child);
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh) obj.geometry.dispose();
        });
      }
      animated = [];
      if (mates.length === 7) {
        const platform = box(13.0, 0.88, 3.9, "#c9a173", 0, 0.44, -3.45, 0.04);
        const platformTop = box(13.2, 0.09, 4.1, "#e3c08d", 0, 0.92, -3.45, 0.03);
        workstations.add(platform, platformTop);
      }
      const positions = layoutPositions(mates.length);
      mates.forEach((mate, i) => {
        const pos = positions[i] ?? { x: 0, z: 0, rotY: 0 };
        const backRow = mates.length === 7 && i >= 1 && i <= 4;
        const { group, animated: entry } = buildWorkstation(mate, i, backRow ? 1.18 : 1);
        group.position.set(pos.x, backRow ? 0.97 : 0, pos.z);
        group.rotation.y = pos.rotY;
        workstations.add(group);
        animated.push(entry);
      });
    };
    rebuild(matesRef.current);

    const resize = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width === 0 || height === 0) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    homeView();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    // click (not drag) a teammate to select
    const raycaster = new THREE.Raycaster();
    let downX = 0;
    let downY = 0;
    const onPointerDown = (event: PointerEvent) => {
      downX = event.clientX;
      downY = event.clientY;
      controls.autoRotate = false;
    };
    const onPointerUp = (event: PointerEvent) => {
      if (Math.hypot(event.clientX - downX, event.clientY - downY) > 7) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(workstations.children, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj && obj.userData.teammateId == null) obj = obj.parent;
        if (obj && typeof obj.userData.teammateId === "number") {
          selectRef.current(obj.userData.teammateId);
          return;
        }
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const worldPos = new THREE.Vector3();
    const clock = new THREE.Clock();
    let frame = 0;
    let disposed = false;

    const animate = () => {
      if (disposed) return;
      frame = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const now = performance.now();
      controls.update();

      // wall clock follows real time
      const date = new Date();
      const seconds = date.getSeconds() + date.getMilliseconds() / 1000;
      const minutes = date.getMinutes() + seconds / 60;
      const hours = (date.getHours() % 12) + minutes / 60;
      clockHands.second.rotation.z = -(seconds / 60) * Math.PI * 2;
      clockHands.minute.rotation.z = -(minutes / 60) * Math.PI * 2;
      clockHands.hour.rotation.z = -(hours / 12) * Math.PI * 2;

      if (!reducedMotion) {
        lamps.forEach((lamp, i) => {
          lamp.rotation.z = Math.sin(t * 0.7 + i * 2.1) * 0.022;
          lamp.rotation.x = Math.cos(t * 0.55 + i * 1.7) * 0.016;
        });
        dust.rotation.y = t * 0.008;
        dust.position.y = Math.sin(t * 0.24) * 0.12;
      }

      for (const mate of animated) {
        const speed = mate.busy ? 11 : 6.5;
        let jump = 0;
        const boostElapsed = now - boostStart - mate.index * 90;
        if (boostElapsed > 0 && boostElapsed < 1300 && mate.online) {
          jump = Math.abs(Math.sin((boostElapsed / 1300) * Math.PI * 2)) * 0.34;
        }
        if (mate.online && !reducedMotion) {
          // Sprites bob like they're typing (faster with work in hand);
          // geometric teammates also nod and work their arms.
          const typing = mate.spriteMat
            ? Math.abs(Math.sin(t * speed * 0.5 + mate.phase)) * (mate.busy ? 0.045 : 0.028)
            : Math.sin(t * 2 + mate.phase) * 0.022;
          mate.charGroup.position.y = mate.baseY + typing + jump;
          if (mate.spriteMat) {
            mate.spriteMat.rotation = Math.sin(t * 1.8 + mate.phase) * 0.02;
          }
          if (mate.head) {
            mate.head.rotation.x = Math.sin(t * 1.6 + mate.phase) * 0.07;
            mate.head.rotation.y = Math.sin(t * 0.5 + mate.phase) * 0.14;
          }
          if (mate.armL) mate.armL.rotation.x = -1.02 + Math.sin(t * speed + mate.phase) * 0.13;
          if (mate.armR)
            mate.armR.rotation.x = -1.02 + Math.sin(t * speed + mate.phase + Math.PI) * 0.13;
        } else {
          mate.charGroup.position.y = mate.baseY + jump;
          if (mate.spriteMat) mate.spriteMat.rotation = 0;
          if (!mate.online && !reducedMotion && mate.head) {
            mate.head.rotation.x = 0.3 + Math.sin(t * 0.9 + mate.phase) * 0.035;
          }
        }
        if (mate.screenMat && mate.online && !reducedMotion) {
          mate.screenMat.emissiveIntensity = 0.85 + Math.sin(t * 7 + mate.phase) * 0.05;
        }

        // project the nameplate anchor to screen space
        const label = labelRefs.current.get(mate.id);
        if (label) {
          mate.anchor.getWorldPosition(worldPos);
          const distance = camera.position.distanceTo(worldPos);
          worldPos.project(camera);
          const visible = worldPos.z < 1 && worldPos.x > -1.15 && worldPos.x < 1.15;
          const x = (worldPos.x * 0.5 + 0.5) * container.clientWidth;
          const y = (-worldPos.y * 0.5 + 0.5) * container.clientHeight;
          const narrow = container.clientWidth < 480 ? 0.66 : 1;
          const scale = THREE.MathUtils.clamp(15 / distance, 0.72, 1.05) * narrow;
          label.style.opacity = visible ? "1" : "0";
          label.style.pointerEvents = visible ? "auto" : "none";
          label.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
        }
      }

      if (!document.hidden) renderer.render(scene, camera);
    };
    animate();

    const api: SceneApi = {
      rebuild,
      resetView: () => {
        controls.autoRotate = false;
        homeView();
      },
      setBoost: () => {
        boostStart = performance.now();
      },
      dispose: () => {
        disposed = true;
        cancelAnimationFrame(frame);
        observer.disconnect();
        renderer.domElement.removeEventListener("pointerdown", onPointerDown);
        renderer.domElement.removeEventListener("pointerup", onPointerUp);
        controls.dispose();
        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
            obj.geometry.dispose();
          }
        });
        renderer.dispose();
        renderer.domElement.remove();
      },
    };
    apiRef.current = api;
    resetRef.current = api.resetView;

    return () => {
      api.dispose();
      apiRef.current = null;
      resetRef.current = null;
    };
    // Scene is built once; teammate changes rebuild workstations below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    apiRef.current?.rebuild(matesRef.current);
  }, [signature]);

  const firstBoost = useRef(true);
  useEffect(() => {
    if (firstBoost.current) {
      firstBoost.current = false;
      return;
    }
    apiRef.current?.setBoost();
  }, [boostCount]);

  return (
    <div className="absolute inset-0 overflow-hidden">
      <div ref={containerRef} className="absolute inset-0" aria-label="3D 办公室场景" role="img" />
      {/* floating nameplates */}
      <div className="pointer-events-none absolute inset-0">
        {teammates.map((mate) => (
          <button
            key={mate.id}
            type="button"
            ref={(el) => {
              if (el) labelRefs.current.set(mate.id, el);
              else labelRefs.current.delete(mate.id);
            }}
            aria-label={`查看队友 ${mate.name}`}
            onClick={() => onSelect(mate.id)}
            className="absolute top-0 left-0 flex flex-col items-center gap-1 will-change-transform"
            style={{ opacity: 0 }}
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/92 px-3 py-1 text-[13px] whitespace-nowrap text-[#1d2b3f] shadow-md backdrop-blur-sm">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: mate.online ? "#22c55e" : "#a8b4c4" }}
              />
              <span className="font-bold">{mate.name}</span>
              {mate.role && <span className="text-[#64748f]">· {mate.role}</span>}
            </span>
            {mate.openTaskCount > 0 && (
              <span className="rounded-full bg-[#2456e6] px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white shadow">
                手头 {mate.openTaskCount} 个活
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
});
