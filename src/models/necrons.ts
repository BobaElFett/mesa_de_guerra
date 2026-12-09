import * as THREE from "three";
import { box, place, limb, segment, spike, Part, V3 } from "./lowpoly";
import type { ModelKind } from "../core/state";

// Miniaturas de los Necrones (fase 54): esqueletos de metal pavonado con brillo verde en los ojos,
// las armas gauss y los cristales. Mismas convenciones que miniatures.ts: 1 = 1 pulgada, mira a +z,
// la cara de arriba de la peana en Y0. Cada modelo tiene 3 poses (cambian piernas, brazos y arma).

export const NEC = {
  metal: "#80868d", metalD: "#555a61", dark: "#2a2c31", glow: "#5cff8a", gold: "#c9a240",
  cloak: "#3d2e4c", rim: "#3fbf6a", trim: "#c9a240", skin: "#9a8a72",
};

const Y0 = 0.12;
const y = (v: number) => Y0 + v;
const glowBox = (w: number, h: number, d: number, x: number, yy: number, z: number, rx = 0, ry = 0): Part =>
  place(new THREE.BoxGeometry(w, h, d), NEC.glow, x, yy, z, rx, ry, 0, true);
const ball = (r: number, c: string, at: V3, glow = false): Part => place(new THREE.IcosahedronGeometry(r, 0), c, at[0], at[1], at[2], 0, 0, 0, glow);

interface Pose { footL: V3; footR: V3; kneeL: V3; kneeR: V3; handR: V3; handL: V3; lean: number; turn: number }
const POSES: Pose[] = [
  // 0 · Avanzando despacio, arma al frente
  { footL: [-0.13, y(0), 0.12], footR: [0.13, y(0), -0.1], kneeL: [-0.13, y(0.27), 0.12], kneeR: [0.13, y(0.27), -0.01],
    handR: [0.12, y(0.74), 0.22], handL: [0.0, y(0.8), 0.46], lean: 0.05, turn: 0 },
  // 1 · Quieto, disparando desde la cadera
  { footL: [-0.14, y(0), 0.02], footR: [0.14, y(0), -0.02], kneeL: [-0.14, y(0.28), 0.04], kneeR: [0.14, y(0.28), 0.02],
    handR: [0.16, y(0.62), 0.2], handL: [0.04, y(0.66), 0.44], lean: 0, turn: 0.3 },
  // 2 · Zancada larga
  { footL: [-0.12, y(0), 0.3], footR: [0.13, y(0.03), -0.24], kneeL: [-0.12, y(0.28), 0.24], kneeR: [0.13, y(0.24), -0.06],
    handR: [0.15, y(0.68), 0.16], handL: [0.02, y(0.7), 0.42], lean: 0.1, turn: -0.25 },
];

type Gun = "flayer" | "blaster" | "staff" | "scythe" | "sword" | "claws" | "sniper" | "lance" | "none";
interface HumanOpts { bulk?: number; gun?: Gun; noble?: boolean; hunched?: boolean; crest?: boolean; hover?: boolean; legs?: boolean }

/** Necrón humanoide: piernas de varilla, pelvis, costillar, columna, cráneo con ojos verdes y brazos finos. */
function humanoid(pose: number, o: HumanOpts = {}): Part[] {
  const P = POSES[pose % POSES.length], C = NEC, p: Part[] = [];
  const k = o.bulk ?? 1, hipY = y(0.5), lean = P.lean + (o.hunched ? 0.16 : 0);
  if (o.legs !== false) {
    for (const [s, foot, knee] of [[-1, P.footL, P.kneeL], [1, P.footR, P.kneeR]] as [number, V3, V3][]) {
      const hip: V3 = [s * 0.11, hipY, 0];
      p.push(limb(hip, knee, 0.05 * k, 0.04 * k, C.metal, 5));
      p.push(limb(knee, [foot[0], foot[1] + 0.06, foot[2]], 0.04 * k, 0.035 * k, C.metalD, 5));
      p.push(ball(0.05 * k, C.dark, knee));
      p.push(box(0.12 * k, 0.05, 0.24, C.metalD, foot[0], foot[1], foot[2] + 0.04));                  // pie de garras
      for (const t of [-1, 0, 1]) p.push(spike([foot[0] + t * 0.04, foot[1] + 0.02, foot[2] + 0.12], [foot[0] + t * 0.05, foot[1] + 0.01, foot[2] + 0.22], 0.015, C.metal, 3));
    }
  }
  // Pelvis y columna
  p.push(box(0.3 * k, 0.1, 0.18, C.metalD, 0, hipY - 0.05, 0));
  p.push(segment([0, hipY, -0.02], [0, hipY + 0.24, lean * 0.6 - 0.04], 0.06, 0.06, C.dark));
  // Costillar: tres costillas a cada lado y el esternón
  const chestY = hipY + 0.28, cz = lean;
  p.push(box(0.36 * k, 0.24, 0.2 * k, C.dark, 0, chestY - 0.12, cz - 0.02));
  for (let i = 0; i < 3; i++) for (const s of [-1, 1])
    p.push(segment([s * 0.04, chestY + 0.06 - i * 0.07, cz + 0.11 * k], [s * 0.2 * k, chestY + 0.02 - i * 0.07, cz + 0.02], 0.03, 0.025, C.metal));
  p.push(box(0.06, 0.2, 0.04, C.metal, 0, chestY - 0.12, cz + 0.11 * k));
  if (k > 1.05) p.push(box(0.4 * k, 0.2, 0.06, C.metal, 0, chestY - 0.1, cz + 0.12 * k));                // placa del inmortal
  // Hombros y cabeza
  const shY = chestY + 0.1;
  for (const s of [-1, 1]) {
    const sh: V3 = [s * 0.23 * k, shY, cz];
    p.push(place(new THREE.SphereGeometry(0.1 * k, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), o.noble ? C.gold : C.metal, sh[0], sh[1] - 0.02, sh[2]));
  }
  const head: V3 = [0, shY + 0.16, cz + 0.04];
  const hg = new THREE.BoxGeometry(0.17, 0.2, 0.19);
  p.push(place(hg, C.metal, head[0], head[1], head[2], 0, P.turn, 0));
  p.push(place(new THREE.BoxGeometry(0.12, 0.06, 0.08), C.metalD, head[0], head[1] - 0.1, head[2] + 0.05, 0, P.turn, 0));    // mandíbula
  for (const s of [-1, 1]) p.push(glowBox(0.045, 0.03, 0.02, head[0] + s * 0.045 * Math.cos(P.turn) + 0.1 * Math.sin(P.turn), head[1] + 0.02, head[2] + 0.1 * Math.cos(P.turn) - s * 0.045 * Math.sin(P.turn), 0, P.turn));
  if (o.crest || o.noble) p.push(segment([head[0], head[1] + 0.08, head[2] - 0.08], [head[0], head[1] + 0.2, head[2] - 0.16], 0.03, 0.12, o.noble ? C.gold : C.metalD));
  if (o.noble) {
    // Tocado de faraón y capa
    for (const s of [-1, 1]) p.push(segment([head[0] + s * 0.09, head[1] + 0.08, head[2]], [head[0] + s * 0.13, head[1] - 0.18, head[2] - 0.04], 0.03, 0.1, C.gold));
    p.push(place(new THREE.ConeGeometry(0.32 * k, 0.75, 6, 1, true), C.cloak, 0, hipY + 0.05, cz - 0.16, -0.15, 0, 0));
  }
  // Brazos
  const sR: V3 = [0.24 * k, shY - 0.04, cz], sL: V3 = [-0.24 * k, shY - 0.04, cz];
  const elbow = (a: V3, b: V3, s: number): V3 => [(a[0] + b[0]) / 2 + s * 0.1, (a[1] + b[1]) / 2 - 0.08, (a[2] + b[2]) / 2 - 0.04];
  const hR = P.handR, hL: V3 = o.gun === "claws" ? [-P.handR[0], P.handR[1], P.handR[2]] : P.handL;
  for (const [sh, h, s] of [[sR, hR, 1], [sL, hL, -1]] as [V3, V3, number][]) {
    const e = elbow(sh, h, s);
    p.push(limb(sh, e, 0.04 * k, 0.035 * k, C.metal, 5));
    p.push(limb(e, h, 0.035 * k, 0.03 * k, C.metalD, 5));
    if (o.gun === "claws") for (const t of [-1, 0, 1]) p.push(spike(h, [h[0] + t * 0.05, h[1] - 0.05, h[2] + 0.2], 0.02, C.metal, 3));
  }
  // Arma
  const g = o.gun ?? "flayer", back = hR, front = hL;
  const dir = new THREE.Vector3(...front).sub(new THREE.Vector3(...back)).normalize();
  const at = (t: number): V3 => [back[0] + dir.x * t, back[1] + dir.y * t, back[2] + dir.z * t];
  if (g === "flayer" || g === "blaster" || g === "sniper") {
    const len = g === "sniper" ? 0.95 : g === "blaster" ? 0.62 : 0.72, w = g === "blaster" ? 0.09 : 0.06;
    p.push(segment(at(-0.12), at(len), w, w * 1.3, C.dark));
    p.push(segment(at(0.05), at(len * 0.75), w * 0.45, w * 0.45, C.glow, true));                         // tubo de energía
    if (g === "flayer") for (const t of [0.6, 0.66, 0.72]) p.push(segment(at(t), [at(t)[0], at(t)[1] + 0.08, at(t)[2]], 0.02, 0.06, C.metal));   // hoja-bayoneta
    if (g === "sniper") p.push(segment([at(0.2)[0], at(0.2)[1] + 0.06, at(0.2)[2]], [at(0.42)[0], at(0.42)[1] + 0.06, at(0.42)[2]], 0.04, 0.04, C.metal));  // mira
  } else if (g === "staff" || g === "lance") {
    const top: V3 = [hR[0] + 0.02, hR[1] + 0.62, hR[2] + 0.04], bot: V3 = [hR[0] - 0.02, y(0.02), hR[2] - 0.02];
    p.push(segment(bot, top, 0.035, 0.035, g === "staff" ? C.gold : C.dark));
    p.push(ball(0.07, C.glow, top, true));
    if (g === "staff") for (const s of [-1, 1]) p.push(spike([top[0], top[1] - 0.04, top[2]], [top[0] + s * 0.12, top[1] + 0.12, top[2]], 0.02, C.gold, 3));
  } else if (g === "scythe") {
    const top: V3 = [hR[0] + 0.04, hR[1] + 0.58, hR[2] + 0.08], bot: V3 = [hR[0] - 0.04, hR[1] - 0.45, hR[2] - 0.08];
    p.push(segment(bot, top, 0.035, 0.035, C.dark));
    p.push(segment([top[0], top[1] - 0.04, top[2]], [top[0] - 0.08, top[1] - 0.2, top[2] + 0.42], 0.02, 0.11, C.glow, true));
  } else if (g === "sword") {
    p.push(segment(hR, [hR[0] + 0.05, hR[1] + 0.12, hR[2] + 0.5], 0.03, 0.08, C.glow, true));
    p.push(place(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 6), C.metal, hL[0] - 0.06, hL[1], hL[2] - 0.02, Math.PI / 2, 0, 0.3));   // escudo
    p.push(place(new THREE.CylinderGeometry(0.08, 0.08, 0.035, 6), C.glow, hL[0] - 0.06, hL[1], hL[2] + 0.0, Math.PI / 2, 0, 0.3, true));
  }
  if (o.hover) {
    // Cola de columna y anillo antigravitatorio (cryptek)
    p.push(limb([0, hipY - 0.05, 0], [0, y(0.14), -0.1], 0.06, 0.02, C.metalD, 5));
    p.push(place(new THREE.TorusGeometry(0.16, 0.025, 4, 10), C.glow, 0, y(0.22), -0.06, Math.PI / 2, 0, 0, true));
  }
  return p;
}

/** Skorpekh: patas de trípode, cuerpo alto y tres brazos-cuchilla verdes. */
function skorpekh(pose: number): Part[] {
  const C = NEC, p: Part[] = [], s0 = pose * 0.4;
  const hub: V3 = [0, y(0.8), 0];
  for (let i = 0; i < 3; i++) {
    const a = s0 + (i / 3) * Math.PI * 2 + Math.PI / 2, foot: V3 = [Math.cos(a) * 0.55, y(0), Math.sin(a) * 0.55], knee: V3 = [Math.cos(a) * 0.45, y(0.95), Math.sin(a) * 0.45];
    p.push(limb(hub, knee, 0.06, 0.05, C.metal, 5), limb(knee, foot, 0.05, 0.02, C.metalD, 5), ball(0.06, C.dark, knee));
  }
  p.push(ball(0.16, C.dark, hub));
  p.push(...humanoid(pose, { legs: false, gun: "none", bulk: 1.15 }).map((q) => { q.geo.translate(0, 0.45, 0); return q; }));
  for (const [sx, sy, sz] of [[0.42, 1.55, 0.3], [-0.42, 1.5, 0.35], [0.3, 1.25, 0.55]] as V3[]) {
    const sh: V3 = [Math.sign(sx) * 0.25, y(1.35), 0.05];
    p.push(limb(sh, [sx, y(sy - 0.1), sz - 0.2], 0.04, 0.035, C.metalD, 5));
    p.push(segment([sx, y(sy - 0.1), sz - 0.2], [sx * 1.1, y(sy - 0.4), sz + 0.25], 0.03, 0.1, C.glow, true));
  }
  return p;
}

/** Destructor ofidio: cola de serpiente que sale del suelo y torso con cuchillas. */
function ofidio(pose: number): Part[] {
  const C = NEC, p: Part[] = [];
  const pts: V3[] = [[0, y(0.02), -0.65], [0.2 * (pose - 1), y(0.12), -0.35], [-0.1, y(0.3), -0.05], [0.05, y(0.55), 0.1], [0, y(0.8), 0.08]];
  for (let i = 0; i < pts.length - 1; i++) p.push(limb(pts[i], pts[i + 1], 0.07 + i * 0.03, 0.08 + i * 0.03, i % 2 ? C.metal : C.metalD, 6), ball(0.09 + i * 0.02, C.dark, pts[i + 1]));
  p.push(...humanoid(pose, { legs: false, gun: "claws", hunched: true }).map((q) => { q.geo.translate(0, 0.35, 0.08); return q; }));
  return p;
}

/** Lokhust pesado: trineo antigravitatorio, torso y un cañón enorme. */
function lokhust(pose: number): Part[] {
  const C = NEC, p: Part[] = [];
  p.push(place(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 5), C.dark, 0, y(0.28), -0.1));             // poste de vuelo
  p.push(box(0.6, 0.22, 1.1, C.metal, 0, y(0.5), -0.1), box(0.5, 0.06, 1.0, C.metalD, 0, y(0.44), -0.1));
  p.push(glowBox(0.4, 0.04, 0.6, 0, y(0.47), -0.1));
  p.push(...humanoid(pose, { legs: false, gun: "none", bulk: 1.2 }).map((q) => { q.geo.translate(0, 0.2, 0.15); return q; }));
  const gy = y(1.18), gz = 0.4;
  p.push(box(0.26, 0.24, 1.2, C.dark, 0.32, gy - 0.12, gz - 0.25));
  p.push(segment([0.32, gy, gz - 0.7], [0.32, gy, gz + 0.5], 0.1, 0.1, C.glow, true));
  for (const s of [-1, 1]) p.push(segment([0.32 + s * 0.1, gy + 0.1, gz - 0.5], [0.32 + s * 0.1, gy + 0.1, gz + 0.45], 0.03, 0.03, C.metal));
  return p;
}

/** Espectro canóptico: espinazo ondulado, cabeza de cráneo y garras largas. */
function espectro(pose: number): Part[] {
  const C = NEC, p: Part[] = [];
  const pts: V3[] = [[0, y(0.05), -0.75], [0.15, y(0.25), -0.45], [-0.12, y(0.5), -0.15], [0.08, y(0.85), 0.05], [0, y(1.1), 0.25]];
  for (let i = 0; i < pts.length - 1; i++) p.push(limb(pts[i], pts[i + 1], 0.05 + i * 0.02, 0.06 + i * 0.02, C.metalD, 5), ball(0.08 + i * 0.015, C.metal, pts[i + 1]));
  const head: V3 = [0, y(1.22), 0.38];
  p.push(box(0.26, 0.2, 0.34, C.metal, head[0], head[1] - 0.1, head[2]));
  for (const s of [-1, 1]) p.push(glowBox(0.06, 0.04, 0.03, s * 0.07, head[1] + 0.02, head[2] + 0.17));
  for (const s of [-1, 1]) {
    const sh: V3 = [s * 0.22, y(1.0), 0.15], el: V3 = [s * 0.55, y(1.15 + 0.1 * (pose - 1)), 0.25], hand: V3 = [s * 0.45, y(0.65), 0.75];
    p.push(limb(sh, el, 0.05, 0.04, C.metal, 5), limb(el, hand, 0.04, 0.03, C.metalD, 5), ball(0.06, C.glow, el, true));
    for (const t of [-1, 0, 1]) p.push(spike(hand, [hand[0] + t * 0.08, hand[1] - 0.15, hand[2] + 0.25], 0.025, C.metal, 3));
  }
  return p;
}

/** Enjambre de escarabajos: varios escarabajos pequeños sobre la peana. */
function escarabajos(pose: number): Part[] {
  const C = NEC, p: Part[] = [];
  const spots: [number, number, number][] = [[0, 0.15, 0], [-0.32, -0.15, 0.8], [0.3, -0.2, -0.6], [-0.1, -0.45, 2.2], [0.25, 0.35, 1.4]];
  for (const [x, z, r] of spots.slice(0, 4 + (pose % 2))) {
    const sh = new THREE.SphereGeometry(0.15, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2);
    sh.scale(1, 0.7, 1.3);
    p.push(place(sh, C.metal, x, y(0.03), z, 0, r, 0));
    p.push(place(new THREE.BoxGeometry(0.03, 0.02, 0.3), C.glow, x, y(0.13), z, 0, r, 0, true));
    for (const s of [-1, 1]) p.push(spike([x + s * 0.06 * Math.cos(r) + 0.15 * Math.sin(r), y(0.06), z + 0.15 * Math.cos(r) - s * 0.06 * Math.sin(r)], [x + s * 0.1 * Math.cos(r) + 0.24 * Math.sin(r), y(0.04), z + 0.24 * Math.cos(r) - s * 0.1 * Math.sin(r)], 0.02, C.dark, 3));
  }
  return p;
}

/** Arcas: casco largo de costillas con quilla flotante; el Juicio Final lleva el cañón en el lomo. */
function arca(pose: number, ghost: boolean): Part[] {
  const C = NEC, p: Part[] = [];
  const L = 2.3, H = y(0.5);
  p.push(place(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 5), C.dark, 0, y(0.24), 0));                // poste de vuelo
  p.push(box(0.5, 0.18, L, C.metalD, 0, H, 0), box(0.28, 0.12, L * 0.92, C.dark, 0, H - 0.1, 0));
  for (const s of [-1, 1]) p.push(spike([0, H + 0.06, s * L / 2], [0, H + 0.2, s * (L / 2 + 0.4)], 0.12, C.metal, 4));   // proa y popa
  // Costillas laterales
  for (let i = 0; i < 6; i++) {
    const z = -L / 2 + 0.3 + i * (L - 0.6) / 5;
    for (const s of [-1, 1]) p.push(segment([s * 0.2, H + 0.15, z], [s * 0.6, H + 0.55 + (i % 2) * 0.05, z], 0.05, 0.06, C.metal));
    if (ghost) p.push(segment([-0.6, H + 0.55 + (i % 2) * 0.05, z], [0.6, H + 0.55 + (i % 2) * 0.05, z], 0.04, 0.05, C.metalD));
  }
  for (const s of [-1, 1]) p.push(glowBox(0.05, 0.05, L * 0.8, s * 0.42, H + 0.32, 0));
  if (ghost) {
    // Guerreros esperando en la bodega
    for (const z of [-0.5, 0, 0.5]) p.push(box(0.16, 0.3, 0.12, C.metal, 0, H + 0.18, z), glowBox(0.08, 0.02, 0.02, 0, H + 0.42, z + 0.07));
  } else {
    // Cañón del Juicio Final a lo largo del lomo
    p.push(segment([0, H + 0.38, -L / 2 + 0.1], [0, H + 0.38, L / 2 + 0.3 + 0.05 * pose], 0.22, 0.22, C.dark));
    p.push(segment([0, H + 0.5, -L / 2 + 0.3], [0, H + 0.5, L / 2 + 0.2], 0.08, 0.08, C.glow, true));
    for (const z of [-0.6, 0, 0.6]) p.push(place(new THREE.TorusGeometry(0.15, 0.04, 4, 8), C.gold, 0, H + 0.38, z, 0, 0, 0));
  }
  return p;
}

/** Cuerpo y escala de una miniatura necrona, o null si el tipo no es necrón. */
export function necronBody(kind: ModelKind, pose: number, leader: boolean): [Part[], number] | null {
  switch (kind) {
    case "necron": return [humanoid(pose, { gun: "flayer", crest: leader }), 1];
    case "inmortal": return [humanoid(pose, { gun: "blaster", bulk: 1.2, crest: leader }), 1.05];
    case "lychguard": return [humanoid(pose, { gun: pose === 1 ? "sword" : "scythe", bulk: 1.2, crest: true }), 1.08];
    case "desollado": return [humanoid(pose, { gun: "claws", hunched: true }), 0.98];
    case "marcamuerte": return [humanoid(pose, { gun: "sniper", bulk: 1.1, crest: true }), 1.05];
    case "overlord": return [humanoid(pose, { gun: pose === 2 ? "scythe" : "staff", bulk: 1.2, noble: true }), 1.2];
    case "cripteko": return [humanoid(pose, { gun: pose === 1 ? "lance" : "staff", legs: false, hover: true, crest: true }).map((q) => { q.geo.translate(0, 0.25, 0); return q; }), 1.1];
    case "skorpekh": return [skorpekh(pose), 0.85];
    case "ofidio": return [ofidio(pose), 0.95];
    case "lokhust": return [lokhust(pose), 1];
    case "espectro": return [espectro(pose), 1];
    case "escarabajo": return [escarabajos(pose), 1];
    case "arca": return [arca(pose, false), 1];
    case "arcaFantasma": return [arca(pose, true), 1];
    default: return null;
  }
}

export const NECRON_KINDS: ModelKind[] = ["necron", "inmortal", "lychguard", "desollado", "marcamuerte", "overlord", "cripteko", "skorpekh", "ofidio", "lokhust", "espectro", "escarabajo", "arca", "arcaFantasma"];
