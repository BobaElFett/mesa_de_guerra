import * as THREE from "three";
import { box, place, build, limb, segment, spike, Part, V3 } from "./lowpoly";
import { ModelKind, BASE_RADIUS, Piece } from "../core/state";
import { NEC, NECRON_KINDS, necronBody } from "./necrons";

// Miniaturas definitivas de la fase 1 (issue #11): legionario de la Intercessor Squad
// y Garra Menor del Enjambre, cada una con 3 poses y una versión de líder (sargento / alfa).
// Se modelan por articulaciones: cada pose es otro juego de puntos y `segment` pone los huesos.
// Escala: 1 = 1 pulgada; la miniatura mira hacia +z. Peanas de 32 mm y 25 mm.

export { BASE_RADIUS };

const LEG = {
  armor: "#2f56a8", armorD: "#26468a", trim: "#d6a83c", dark: "#25282e", metal: "#5d636b",
  visor: "#8fe4ff", red: "#b3332b", rim: "#3d6fd8", blade: "#c9ced6",
};
const SW = {
  flesh: "#c99a7e", fleshD: "#a87b62", shell: "#5d2a73", shellD: "#45205a", bone: "#ece0c8",
  eye: "#ff6a3d", glow: "#d56bff", rim: "#a24fc4",
};
/**
 * Colores para daltónicos (#74): el Enjambre pasa de morado a naranja (azul contra naranja se
 * distingue con cualquier tipo de daltonismo común). Llamar antes de crear ninguna miniatura.
 */
export function useColorblindPalette() {
  Object.assign(SW, { shell: "#9a4f16", shellD: "#733a10", glow: "#ffb347", rim: "#f08a24" });
}
/** Pinta tu ejército (#77): esquemas de color por bando. `rim` es también el color del bando en la interfaz. */
export const LEGION_SCHEMES = {
  azul: { name: "Azul y oro", armor: "#2f56a8", armorD: "#26468a", trim: "#d6a83c", rim: "#3d6fd8" },
  carmesi: { name: "Rojo y negro", armor: "#9a2626", armorD: "#781d1d", trim: "#2a2b30", rim: "#d8483a" },
  verde: { name: "Verde y hueso", armor: "#2f6b3a", armorD: "#24552e", trim: "#e3d8b8", rim: "#4aa860" },
  gris: { name: "Gris y blanco", armor: "#868d97", armorD: "#6a7079", trim: "#eef0f2", rim: "#aab4c2" },
} as const;
export const SWARM_SCHEMES = {
  morado: { name: "Morado", shell: "#5d2a73", shellD: "#45205a", glow: "#d56bff", rim: "#a24fc4" },
  carmesi: { name: "Rojo carmesí", shell: "#7a1f2b", shellD: "#5c1620", glow: "#ff6a6a", rim: "#c8394a" },
  pantano: { name: "Verde pantano", shell: "#3e5a2a", shellD: "#2e4520", glow: "#b6ff6a", rim: "#7fae3a" },
  ocre: { name: "Ocre", shell: "#8a6a2a", shellD: "#6c521f", glow: "#ffd36b", rim: "#c89a3a" },
} as const;
export type LegionScheme = keyof typeof LEGION_SCHEMES;
export type SwarmScheme = keyof typeof SWARM_SCHEMES;
/** Aplica los esquemas (antes de crear ninguna miniatura). Devuelve el color de cada bando. */
export function useSchemes(l: LegionScheme, s: SwarmScheme): { legion: string; swarm: string } {
  const L = LEGION_SCHEMES[l] ?? LEGION_SCHEMES.azul, S = SWARM_SCHEMES[s] ?? SWARM_SCHEMES.morado;
  Object.assign(LEG, { armor: L.armor, armorD: L.armorD, trim: L.trim, rim: L.rim });
  Object.assign(SW, { shell: S.shell, shellD: S.shellD, glow: S.glow, rim: S.rim });
  return { legion: L.rim, swarm: S.rim };
}
const BASE_TOP = "#5a5648", BASE_SIDE = "#2b2d31", PEBBLE = "#6f6a5a";
const FLOCK = ["#5d6b3a", "#6e7444", "#4f5a33"], TUFT = "#8a9a4a", EDGE = "#3a3c42";
const Y0 = 0.12;   // altura de la cara superior de la peana

// --- Peana ----------------------------------------------------------------
function peana(r: number, rim: string, seed: number): Part[] {
  const seg = r > 1.2 ? 28 : 20;
  const p: Part[] = [
    place(new THREE.CylinderGeometry(r * 0.94, r, 0.11, seg), BASE_SIDE, 0, 0.055, 0),
    // Bisel: un anillo fino más claro que marca el borde de la cara de arriba (#130)
    place(new THREE.CylinderGeometry(r * 0.94, r * 0.95, 0.012, seg), EDGE, 0, 0.114, 0),
    place(new THREE.CylinderGeometry(r * 0.91, r * 0.91, 0.01, seg), BASE_TOP, 0, 0.122, 0),
    place(new THREE.CylinderGeometry(r * 1.0, r * 1.0, 0.03, seg), rim, 0, 0.015, 0),
  ];
  let s = seed;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  // Manchas de hierba (planas e irregulares), piedrecitas y unas matas
  for (let i = 0; i < 3; i++) {
    const a = rnd() * Math.PI * 2, d = r * (0.25 + 0.45 * rnd()), sz = r * (0.22 + 0.16 * rnd());
    const g = new THREE.DodecahedronGeometry(1, 0);
    g.scale(sz, 0.02, sz * (0.6 + 0.4 * rnd()));
    p.push(place(g, FLOCK[i % FLOCK.length], Math.cos(a) * d, Y0 + 0.006, Math.sin(a) * d, 0, a, 0));
  }
  for (let i = 0; i < 3; i++) {
    const a = rnd() * Math.PI * 2, d = r * (0.45 + 0.35 * rnd());
    p.push(place(new THREE.DodecahedronGeometry(0.045 + i * 0.015, 0), PEBBLE, Math.cos(a) * d, Y0 + 0.02, Math.sin(a) * d, a, a * 2, 0));
  }
  for (let i = 0; i < 2; i++) {
    const a = rnd() * Math.PI * 2, d = r * (0.6 + 0.25 * rnd());
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    for (let k = 0; k < 3; k++) p.push(spike([x + (k - 1) * 0.03, Y0, z], [x + (k - 1) * 0.06, Y0 + 0.12 + 0.03 * k, z + (k % 2 ? 0.03 : -0.02)], 0.018, TUFT, 3));
  }
  return p;
}

const y = (v: number) => Y0 + v;
const mirror = (p: V3): V3 => [-p[0], p[1], p[2]];

// --- Legionario -------------------------------------------------------------

interface LegPose {
  footL: V3; footR: V3; kneeL: V3; kneeR: V3;
  handL: V3; handR: V3;
  torsoLean: number;     // inclinación hacia delante del torso (z de los hombros)
  headTurn: number;
}

const LEG_POSES: LegPose[] = [
  // 0 · Apuntando: rifle al hombro, piernas abiertas y firmes
  { footL: [-0.17, y(0), 0.08], footR: [0.15, y(0), -0.1], kneeL: [-0.16, y(0.26), 0.1], kneeR: [0.15, y(0.26), -0.02],
    handR: [0.13, y(0.88), 0.18], handL: [0.04, y(0.93), 0.46], torsoLean: 0.04, headTurn: 0 },
  // 1 · En guardia: rifle cruzado sobre el pecho
  { footL: [-0.15, y(0), 0.02], footR: [0.15, y(0), -0.02], kneeL: [-0.15, y(0.27), 0.05], kneeR: [0.15, y(0.27), 0.03],
    handR: [0.2, y(0.6), 0.2], handL: [-0.12, y(0.86), 0.3], torsoLean: 0, headTurn: 0.35 },
  // 2 · Avanzando: zancada, rifle bajo
  { footL: [-0.15, y(0), 0.28], footR: [0.15, y(0.04), -0.24], kneeL: [-0.15, y(0.28), 0.22], kneeR: [0.15, y(0.24), -0.06],
    handR: [0.18, y(0.64), 0.14], handL: [0.06, y(0.66), 0.42], torsoLean: 0.08, headTurn: -0.2 },
];

export type LegionVariant = "tactico" | "pesado" | "capitan" | "exterminador";

function legionario(pose: number, leader: boolean, variant: LegionVariant = "tactico"): Part[] {
  const P = LEG_POSES[pose % LEG_POSES.length];
  const A = LEG, p: Part[] = [];
  const hipY = y(0.5), lean = P.torsoLean;

  // Piernas: muslo, espinillera, rodillera y bota
  for (const [side, foot, knee] of [[-1, P.footL, P.kneeL], [1, P.footR, P.kneeR]] as [number, V3, V3][]) {
    const hip: V3 = [side * 0.13, hipY, 0];
    p.push(limb(hip, knee, 0.12, 0.1, A.armor, 7));
    p.push(limb(knee, [foot[0], foot[1] + 0.1, foot[2] - 0.02], 0.1, 0.11, A.armorD, 7));
    p.push(plate(0.09, 1, 0.75, A.trim, [knee[0], knee[1] - 0.01, knee[2] + 0.1], Math.PI / 2 - 0.2));     // rodillera
    p.push(box(0.22, 0.12, 0.32, A.dark, foot[0], foot[1], foot[2] + 0.04));
  }
  // Cadera, abdomen y cinturón
  p.push(box(0.42, 0.14, 0.27, A.dark, 0, hipY - 0.05, 0));
  p.push(box(0.44, 0.05, 0.29, A.trim, 0, hipY + 0.06, 0));
  p.push(box(0.36, 0.16, 0.25, A.dark, 0, hipY + 0.1, lean * 0.5));
  for (const s of [-1, 1]) p.push(box(0.08, 0.08, 0.06, A.armorD, s * 0.17, hipY - 0.02, 0.13));          // cartucheras
  if (leader || variant === "capitan") {
    // Sello de pureza: lacre rojo y tira de pergamino sobre la hombrera
    p.push(place(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 7), A.red, -0.5, hipY + 0.42, lean + 0.17, Math.PI / 2));
    p.push(box(0.05, 0.14, 0.01, "#e9dcb6", -0.5, hipY + 0.27, lean + 0.18));
  }
  // Pecho con águila
  const chestZ = lean;
  p.push(box(0.56, 0.32, 0.36, A.armor, 0, hipY + 0.24, chestZ));
  p.push(box(0.46, 0.1, 0.38, A.armorD, 0, hipY + 0.24, chestZ));
  for (const s of [-1, 1]) p.push(box(0.16, 0.06, 0.04, A.trim, s * 0.09, hipY + 0.42, chestZ + 0.18, 0, 0, s * -0.35));
  p.push(box(0.06, 0.1, 0.05, A.trim, 0, hipY + 0.38, chestZ + 0.18));
  // Gorjal
  p.push(box(0.3, 0.08, 0.3, A.dark, 0, hipY + 0.55, chestZ - 0.02));
  // Mochila de energía con toberas
  p.push(box(0.46, 0.42, 0.2, A.armor, 0, hipY + 0.16, chestZ - 0.27));
  p.push(box(0.34, 0.06, 0.04, A.dark, 0, hipY + 0.26, chestZ - 0.38), box(0.34, 0.06, 0.04, A.dark, 0, hipY + 0.38, chestZ - 0.38));
  for (const s of [-1, 1]) p.push(place(new THREE.CylinderGeometry(0.06, 0.05, 0.22, 6), A.metal, s * 0.14, hipY + 0.66, chestZ - 0.3));

  // Hombreras: semicilindros grandes (eje de delante a atrás) con ribete en el borde exterior
  const shY = hipY + 0.5;
  for (const s of [-1, 1]) {
    p.push(place(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 7, 1, false, Math.PI / 2, Math.PI), A.armor, s * 0.41, shY - 0.1, chestZ, Math.PI / 2));
    p.push(place(new THREE.CylinderGeometry(0.235, 0.235, 0.06, 7, 1, false, Math.PI / 2, Math.PI), A.trim, s * 0.41, shY - 0.1, chestZ + 0.2, Math.PI / 2));
    p.push(place(new THREE.CylinderGeometry(0.235, 0.235, 0.06, 7, 1, false, Math.PI / 2, Math.PI), A.trim, s * 0.41, shY - 0.1, chestZ - 0.2, Math.PI / 2));
  }
  // Emblema del capítulo en la hombrera izquierda
  p.push(box(0.05, 0.1, 0.12, A.trim, -0.6, shY - 0.04, chestZ));

  // Brazos: hombro → codo → mano (el codo se abre hacia fuera y abajo)
  const arm = (side: number, hand: V3) => {
    const sh: V3 = [side * 0.36, shY - 0.06, chestZ];
    const elbow: V3 = [(sh[0] + hand[0]) / 2 + side * 0.13, (sh[1] + hand[1]) / 2 - 0.1, (sh[2] + hand[2]) / 2 - 0.06];
    p.push(limb(sh, elbow, 0.085, 0.075, A.armor, 7));
    p.push(place(new THREE.SphereGeometry(0.075, 6, 4), A.armorD, elbow[0], elbow[1], elbow[2]));       // codo
    p.push(limb(elbow, hand, 0.08, 0.085, A.armorD, 7));
    p.push(box(0.13, 0.12, 0.13, A.dark, hand[0], hand[1] - 0.06, hand[2]));
  };

  if (variant === "pesado") {
    // Fuego Pesado: cañón pesado a la cadera, tambor de munición y cinta desde la mochila
    const r: V3 = [0.2, y(0.66), 0.14], l: V3 = [0.02, y(0.72), 0.42];
    arm(1, r);
    arm(-1, l);
    const d: V3 = [l[0] - r[0], l[1] - r[1], l[2] - r[2]];
    const n = Math.hypot(...d);
    const u: V3 = [d[0] / n, d[1] / n, d[2] / n];
    const at = (t: number): V3 => [r[0] + u[0] * t, r[1] + u[1] * t + 0.03, r[2] + u[2] * t];
    p.push(segment(at(-0.3), at(n + 0.15), 0.17, 0.2, A.dark));
    p.push(segment(at(n + 0.15), at(n + 0.55), 0.09, 0.09, A.metal));
    p.push(segment(at(n + 0.5), at(n + 0.6), 0.13, 0.13, A.dark));            // bocacha
    const drum = at(n * 0.35);
    p.push(place(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 8), A.metal, drum[0] + 0.17, drum[1] - 0.04, drum[2], 0, 0, Math.PI / 2));
    p.push(segment([0.2, hipY + 0.2, chestZ - 0.3], [drum[0] + 0.2, drum[1], drum[2] - 0.05], 0.06, 0.04, A.trim));   // cinta
    p.push(box(0.5, 0.12, 0.22, A.trim, 0, hipY + 0.06, chestZ - 0.27));      // cinturón de cargadores
  } else if (variant === "exterminador") {
    // Exterminador: bólter de asalto al frente y puño de combate enorme
    const gun: V3 = [0.3, y(0.86), 0.44];
    const fist: V3 = [-0.38, y(0.6), 0.3];
    arm(1, gun);
    arm(-1, fist);
    // Bólter de asalto: dos cañones cortos sobre la mano
    for (const dx of [-0.04, 0.04]) p.push(segment([gun[0] + dx, gun[1] + 0.05, gun[2] - 0.12], [gun[0] + dx, gun[1] + 0.05, gun[2] + 0.26], 0.06, 0.06, A.dark));
    p.push(box(0.16, 0.14, 0.2, A.metal, gun[0], gun[1] - 0.04, gun[2] - 0.04));
    // Puño: guantelete grande con nudillos y cables de energía
    p.push(box(0.26, 0.26, 0.28, A.armorD, fist[0], fist[1] - 0.14, fist[2]));
    for (let i = 0; i < 4; i++) p.push(box(0.05, 0.06, 0.06, A.trim, fist[0] - 0.09 + i * 0.06, fist[1] - 0.02, fist[2] + 0.15));
    p.push(place(new THREE.BoxGeometry(0.2, 0.03, 0.03), "#7fd8ff", fist[0], fist[1] - 0.22, fist[2] + 0.15, 0, 0, 0, true));
    // Blindaje extra: placa pectoral y hombreras dobles
    p.push(box(0.6, 0.18, 0.06, A.trim, 0, hipY + 0.3, chestZ + 0.2));
    for (const s of [-1, 1]) p.push(place(new THREE.CylinderGeometry(0.26, 0.26, 0.46, 7, 1, false, Math.PI / 2, Math.PI), A.armorD, s * 0.44, shY - 0.02, chestZ, Math.PI / 2));
  } else if (variant === "capitan") {
    // Captain: espada de energía en alto y pistola de plasma
    const pistol: V3 = [0.28, y(0.98), 0.46];
    const sword: V3 = [-0.32, y(0.92), 0.2];
    arm(1, pistol);
    arm(-1, sword);
    p.push(segment([pistol[0], pistol[1] + 0.03, pistol[2] - 0.08], [pistol[0], pistol[1] + 0.03, pistol[2] + 0.2], 0.09, 0.12, A.dark));
    p.push(place(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 6), "#5fd0ff", pistol[0], pistol[1] + 0.1, pistol[2] + 0.02, Math.PI / 2, 0, 0, true));
    const tip: V3 = [-0.42, y(1.75), 0.55];
    p.push(segment([sword[0], sword[1] - 0.1, sword[2] - 0.04], [sword[0], sword[1] + 0.04, sword[2]], 0.06, 0.06, A.trim));
    p.push(box(0.24, 0.05, 0.09, A.trim, sword[0], sword[1] + 0.04, sword[2]));
    p.push(segment([sword[0], sword[1] + 0.08, sword[2]], tip, 0.05, 0.13, "#7fd8ff", true));
    // Capa: tres paneles desde los hombros hasta las rodillas, un poco abiertos
    for (const [sx, spread] of [[-0.2, -0.08], [0, 0], [0.2, 0.08]] as const) {
      p.push(segment([sx, hipY + 0.52, chestZ - 0.36], [sx + spread, y(0.12), chestZ - 0.55 - Math.abs(spread)], 0.2, 0.04, "#7a1f1f"));
    }
  } else if (!leader) {
    arm(1, P.handR);
    arm(-1, P.handL);
    // Rifle bólter: de la culata (detrás de la mano derecha) a la boca (más allá de la izquierda)
    const r = P.handR, l = P.handL;
    const d: V3 = [l[0] - r[0], l[1] - r[1], l[2] - r[2]];
    const n = Math.hypot(...d);
    const u: V3 = [d[0] / n, d[1] / n, d[2] / n];
    const at = (t: number): V3 => [r[0] + u[0] * t, r[1] + u[1] * t + 0.02, r[2] + u[2] * t];
    p.push(segment(at(-0.22), at(n + 0.12), 0.1, 0.14, A.dark));
    p.push(segment(at(n + 0.12), at(n + 0.32), 0.06, 0.06, A.metal));
    const mag = at(n * 0.45);
    p.push(segment(mag, [mag[0], mag[1] - 0.17, mag[2] - 0.03], 0.07, 0.09, A.metal));
    p.push(segment(at(0.05), at(0.25), 0.05, 0.05, A.trim));    // mira
  } else {
    // Sargento: pistola al frente y espada sierra en alto
    const pistol: V3 = [0.26, y(1.0), 0.48];
    const sword: V3 = [-0.3, y(0.86), 0.24];
    arm(1, pistol);
    arm(-1, sword);
    p.push(segment([pistol[0], pistol[1] + 0.03, pistol[2] - 0.08], [pistol[0], pistol[1] + 0.03, pistol[2] + 0.18], 0.08, 0.11, A.dark));
    p.push(segment([pistol[0], pistol[1] - 0.02, pistol[2] - 0.02], [pistol[0], pistol[1] - 0.14, pistol[2] - 0.05], 0.06, 0.07, A.metal));
    const tip: V3 = [-0.36, y(1.55), 0.52];
    p.push(segment([sword[0], sword[1] - 0.1, sword[2] - 0.04], [sword[0], sword[1] + 0.04, sword[2]], 0.06, 0.06, A.dark));
    p.push(box(0.2, 0.05, 0.08, A.trim, sword[0], sword[1] + 0.04, sword[2]));
    p.push(segment([sword[0], sword[1] + 0.08, sword[2]], tip, 0.05, 0.12, A.blade));
    p.push(segment([sword[0], sword[1] + 0.1, sword[2] - 0.05], [tip[0], tip[1] - 0.04, tip[2] - 0.07], 0.04, 0.04, A.red));
  }

  const hx = Math.sin(P.headTurn) * 0.02, hz = chestZ + 0.04;
  if (variant === "capitan") {
    // Cabeza descubierta con laurel dorado
    p.push(box(0.2, 0.22, 0.21, "#d8a888", hx, hipY + 0.6, hz, 0, P.headTurn));
    p.push(box(0.21, 0.07, 0.22, "#3a2a20", hx, hipY + 0.8, hz - 0.01, 0, P.headTurn));
    p.push(box(0.23, 0.035, 0.23, A.trim, hx, hipY + 0.74, hz, 0, P.headTurn));
    p.push(box(0.14, 0.03, 0.02, "#3a2a20", hx + Math.sin(P.headTurn) * 0.105, hipY + 0.72, hz + Math.cos(P.headTurn) * 0.105, 0, P.headTurn));
    return p;
  }
  // Casco con rejilla y visor; el sargento lo lleva rojo con cresta y laurel
  // Casco (#131): cuenco redondeado, frontal con rejilla, dos lentes y tomas de aire a los lados
  const helm = leader ? A.red : variant === "pesado" || variant === "exterminador" ? A.armorD : A.armor;
  const ht = P.headTurn, fx = (d: number) => hx + Math.sin(ht) * d, fz = (d: number) => hz + Math.cos(ht) * d;
  p.push(box(0.2, 0.13, 0.21, helm, hx, hipY + 0.6, hz, 0, ht));
  const dome = new THREE.SphereGeometry(0.115, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.scale(0.9, 0.85, 1.0);
  p.push(place(dome, helm, hx, hipY + 0.72, hz, 0, ht, 0));
  p.push(box(0.15, 0.1, 0.05, helm, fx(0.1), hipY + 0.6, fz(0.1), -0.25, ht));                // morro
  for (let i = 0; i < 3; i++) p.push(box(0.1, 0.012, 0.012, A.dark, fx(0.13), hipY + 0.62 + i * 0.025, fz(0.13), -0.25, ht));   // rejilla
  for (const sd of [-1, 1]) {
    const ex = hx + Math.cos(ht) * sd * 0.05 + Math.sin(ht) * 0.11, ez = hz - Math.sin(ht) * sd * 0.05 + Math.cos(ht) * 0.11;
    p.push(place(new THREE.BoxGeometry(0.055, 0.035, 0.02), A.visor, ex, hipY + 0.75, ez, 0, ht, 0, true));                      // lentes
    p.push(place(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 6), A.dark, hx + Math.cos(ht) * sd * 0.105, hipY + 0.66, hz - Math.sin(ht) * sd * 0.105, 0, ht, Math.PI / 2));
  }
  if (leader) {
    for (let i = 0; i < 5; i++) p.push(box(0.05, 0.08 + (i === 2 ? 0.04 : i % 2 ? 0.02 : 0), 0.07, A.red, hx, hipY + 0.82, hz - 0.12 + i * 0.06));
    p.push(box(0.23, 0.035, 0.25, A.trim, hx, hipY + 0.78, hz, 0, P.headTurn));
    // Estandarte pequeño en la mochila
    p.push(segment([0.18, hipY + 0.5, chestZ - 0.34], [0.18, hipY + 1.3, chestZ - 0.34], 0.03, 0.03, A.metal));
    p.push(box(0.02, 0.32, 0.24, A.red, 0.18, hipY + 0.94, chestZ - 0.22));
    p.push(box(0.025, 0.08, 0.1, A.trim, 0.18, hipY + 1.08, chestZ - 0.22));
  }
  return p;
}

// --- Formas orgánicas (#132) -----------------------------------------------------
/** Huevo: icosaedro redondeado y estirado (cuerpos, cráneos, sacos). */
function egg(r: number, sx: number, sy: number, sz: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 1);
  g.scale(sx, sy, sz);
  return g;
}
/** Placa de quitina: media esfera aplastada, inclinada `rx` (y girada `ry`). */
function plate(r: number, sx: number, sz: number, c: string, at: V3, rx = 0, ry = 0): Part {
  const g = new THREE.SphereGeometry(r, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(sx, 0.55, sz);
  return place(g, c, at[0], at[1], at[2], rx, ry, 0);
}

// --- Garra Menor --------------------------------------------------------------

interface ClawPose {
  thorax: V3;        // pecho (los hombros salen de aquí)
  head: V3;
  elbow: V3;         // codo del brazo-guadaña derecho (el izquierdo es su espejo)
  tip: V3;           // punta de la guadaña
  crouch: number;    // cuánto bajan las caderas
}

const CLAW_POSES: ClawPose[] = [
  // 0 · Acechando: guadañas en alto
  { thorax: [0, y(0.66), 0.16], head: [0, y(0.74), 0.4], elbow: [0.3, y(0.98), 0.18], tip: [0.3, y(0.62), 0.62], crouch: 0 },
  // 1 · Lanzándose: cuerpo bajo y estirado, guadañas al frente
  { thorax: [0, y(0.56), 0.24], head: [0, y(0.6), 0.5], elbow: [0.28, y(0.8), 0.42], tip: [0.24, y(0.72), 0.86], crouch: 0.08 },
  // 2 · Erguida: chillando, guadañas muy arriba
  { thorax: [0, y(0.8), 0.1], head: [0, y(0.98), 0.28], elbow: [0.32, y(1.14), 0.12], tip: [0.36, y(1.26), 0.5], crouch: -0.04 },
];

export interface SwarmOpts {
  /** Brazos-guadaña (por defecto sí). */
  scythes?: boolean;
  /** Arma de disparo: escupidor (tubo en los dos bracitos) o cañón bio (en el brazo derecho). */
  gun?: "none" | "escupidor" | "bio";
  /** Corona sináptica luminosa. */
  crown?: boolean;
  /** Cola y espinas extra (monstruos). */
  monster?: boolean;
}

function garra(pose: number, leader: boolean, o: SwarmOpts = {}): Part[] {
  const scythes = o.scythes ?? true;
  const P = CLAW_POSES[pose % CLAW_POSES.length];
  const C = SW, p: Part[] = [];
  const shell = leader ? C.shellD : C.shell;
  const hip: V3 = [0, y(0.48 - P.crouch), -0.14];

  // Grosor: los monstruos tienen miembros más recios (#132)
  const k = o.monster ? 1.45 : 1;

  // Patas traseras digitígradas: muslo acorazado, tarso fino y dedos con garra
  for (const s of [-1, 1]) {
    const h: V3 = [s * 0.11, hip[1], hip[2]];
    const knee: V3 = [s * 0.19, y(0.3 - P.crouch * 0.6), 0.06];
    const ankle: V3 = [s * 0.17, y(0.1), -0.2];
    const toe: V3 = [s * 0.18, y(0.01), 0.04];
    p.push(limb(h, knee, 0.095 * k, 0.065 * k, C.flesh));
    p.push(plate(0.12 * k, 0.8, 1.3, shell, [h[0] + s * 0.02, (h[1] + knee[1]) / 2 + 0.02, (h[2] + knee[2]) / 2], -0.9, s * 0.4));   // muslo
    p.push(limb(knee, ankle, 0.055 * k, 0.04 * k, C.fleshD, 5));
    p.push(limb(ankle, toe, 0.04 * k, 0.03 * k, C.fleshD, 5));
    for (const d of [-1, 0, 1]) p.push(spike(toe, [toe[0] + s * 0.02 + d * 0.05, y(0.0), toe[2] + 0.12], 0.022 * k, C.bone, 3));
    p.push(spike([ankle[0], ankle[1], ankle[2]], [ankle[0], ankle[1] + 0.02, ankle[2] - 0.12], 0.025 * k, C.bone, 3));   // espolón
    p.push(plate(0.07 * k, 1, 1.2, shell, [knee[0], knee[1] - 0.02, knee[2] + 0.02], 1.2));                                  // rodilla
  }

  // Tronco: abdomen y tórax de carne, cubiertos por placas de quitina que se solapan
  const mid = (t: number): V3 => [hip[0] + (P.thorax[0] - hip[0]) * t, hip[1] + (P.thorax[1] - hip[1]) * t, hip[2] + (P.thorax[2] - hip[2]) * t];
  const ab = mid(0.15), th = mid(0.78);
  const pitch = Math.atan2(P.thorax[1] - hip[1], P.thorax[2] - hip[2]);
  p.push(place(egg(0.17 * k, 1, 0.85, 1.25), C.fleshD, ab[0], ab[1], ab[2] - 0.04, -pitch * 0.5));
  p.push(place(egg(0.17 * k, 1.15, 0.95, 1.1), C.flesh, th[0], th[1], th[2], -pitch));
  for (const [i, t] of [0.05, 0.38, 0.7, 0.98].entries()) {
    const m = mid(t);
    p.push(plate((0.16 + i * 0.015) * k, 1.15, 0.9, i % 2 ? C.shellD : shell, [m[0], m[1] + 0.08 * k, m[2]], -pitch - 0.25));
  }
  // Costillas en el vientre
  for (const t of [0.35, 0.55]) { const m = mid(t); p.push(box(0.2 * k, 0.025, 0.05, C.bone, m[0], m[1] - 0.14 * k, m[2], -pitch)); }
  // Cola segmentada que se estrecha
  const t1: V3 = [0, hip[1] - 0.04, hip[2] - 0.26], t2: V3 = [0.04, hip[1] - 0.14, hip[2] - 0.48], t3: V3 = [0.09, hip[1] - 0.25, hip[2] - 0.66];
  p.push(limb([hip[0], hip[1], hip[2] - 0.08], t1, 0.1 * k, 0.075 * k, C.fleshD));
  p.push(plate(0.08 * k, 1, 1.4, shell, [t1[0], t1[1] + 0.04, t1[2]], -0.4));
  p.push(limb(t1, t2, 0.075 * k, 0.05 * k, C.fleshD));
  p.push(spike(t2, t3, 0.05 * k, C.bone, 4));

  // Cuello y cabeza: cráneo acorazado alargado, cresta hacia atrás, mandíbulas y ojos
  p.push(limb(P.thorax, P.head, 0.085 * k, 0.07 * k, C.fleshD));
  const hd = P.head;
  p.push(place(egg(0.075 * k, 1, 0.7, 1.7), shell, hd[0], hd[1] + 0.03, hd[2] - 0.01, -0.35));
  p.push(place(egg(0.06 * k, 0.85, 0.5, 1.4), C.fleshD, hd[0], hd[1] - 0.04 * k, hd[2] + 0.07 * k, 0.15));                   // morro
  p.push(spike([hd[0], hd[1] + 0.06, hd[2] - 0.06], [hd[0], hd[1] + (leader ? 0.34 : 0.2) * k, hd[2] - 0.32 * k], (leader ? 0.08 : 0.06) * k, shell, 4));
  for (const s of [-1, 1]) {
    p.push(spike([hd[0] + s * 0.04, hd[1] + 0.05, hd[2] - 0.05], [hd[0] + s * 0.14 * k, hd[1] + 0.12 * k, hd[2] - 0.24 * k], 0.03 * k, C.bone, 3));   // cuernos
    p.push(spike([hd[0] + s * 0.05, hd[1] - 0.08 * k, hd[2] + 0.08], [hd[0] + s * 0.03, hd[1] - 0.16 * k, hd[2] + 0.26 * k], 0.025 * k, C.bone, 3)); // colmillos
    p.push(place(new THREE.OctahedronGeometry(0.028 * k, 0), leader ? C.glow : C.eye, hd[0] + s * 0.07 * k, hd[1] + 0.03, hd[2] + 0.1 * k, 0, 0, 0, true));
  }

  // Brazos-guadaña: hombro → codo (con placa) → hoja curva
  for (const s of [-1, 1]) {
    const sh: V3 = [s * 0.17, P.thorax[1] + 0.06, P.thorax[2] - 0.02];
    const el: V3 = [s * P.elbow[0], P.elbow[1], P.elbow[2]];
    const tip: V3 = [s * P.tip[0], P.tip[1], P.tip[2]];
    const bend: V3 = [(el[0] + tip[0]) / 2 + s * 0.03, Math.max(el[1], tip[1]) + 0.06, (el[2] + tip[2]) / 2];
    if (scythes) {
      p.push(limb(sh, el, 0.065 * k, 0.05 * k, C.flesh));
      p.push(plate(0.08 * k, 1, 1.3, shell, [sh[0] + s * 0.04, sh[1] + 0.02, sh[2]], -0.2, s * 0.5));       // hombro
      p.push(place(egg(0.06 * k, 1, 0.9, 1.3), shell, el[0], el[1], el[2]));
      p.push(segment(el, bend, 0.035 * k, 0.14 * k, C.bone));
      p.push(spike(bend, tip, 0.06 * k, C.bone, 3));
    }
    // Bracitos con garras bajo el pecho
    const fa: V3 = [s * 0.1, P.thorax[1] - 0.1, P.thorax[2] + 0.04];
    const fh: V3 = [s * 0.13, P.thorax[1] - 0.2, P.thorax[2] + 0.18];
    p.push(limb(fa, fh, 0.035 * k, 0.025 * k, C.fleshD, 5));
    p.push(spike(fh, [fh[0], fh[1] - 0.04, fh[2] + 0.1], 0.025 * k, C.bone, 3));
  }

  // Armas de disparo biológicas
  if (o.gun === "escupidor") {
    // Tubo carnoso sujeto con los dos bracitos, apuntando al frente
    const a0: V3 = [0.02, P.thorax[1] - 0.14, P.thorax[2] + 0.12], a1: V3 = [0.02, P.thorax[1] - 0.06, P.thorax[2] + 0.62];
    p.push(limb(a0, a1, 0.07, 0.055, C.fleshD));
    for (const t of [0.3, 0.6]) p.push(limb([a0[0], a0[1] + (a1[1] - a0[1]) * t, a0[2] + (a1[2] - a0[2]) * t - 0.03], [a0[0], a0[1] + (a1[1] - a0[1]) * t, a0[2] + (a1[2] - a0[2]) * t + 0.03], 0.085, 0.085, shell));
    p.push(limb([a1[0], a1[1], a1[2] - 0.04], [a1[0], a1[1] + 0.01, a1[2] + 0.06], 0.07, 0.095, shell));                       // boca
    p.push(place(egg(0.05, 1.2, 0.8, 1.6), C.glow, 0.02, P.thorax[1] + 0.03, P.thorax[2] + 0.28, 0, 0, 0, true));
  }
  if (o.gun === "bio") {
    const a0: V3 = [0.24, P.thorax[1] - 0.06, P.thorax[2] + 0.02], a1: V3 = [0.3, P.thorax[1] + 0.02, P.thorax[2] + 0.62];
    p.push(limb(a0, a1, 0.1, 0.075, C.fleshD));
    p.push(plate(0.1, 1.1, 2.2, shell, [a0[0] + (a1[0] - a0[0]) * 0.45, a0[1] + (a1[1] - a0[1]) * 0.45 + 0.04, a0[2] + (a1[2] - a0[2]) * 0.45], -0.1));
    p.push(limb([a1[0], a1[1], a1[2] - 0.08], [a1[0], a1[1] + 0.01, a1[2] + 0.06], 0.09, 0.12, shell));                       // boca
    for (const t of [0.3, 0.55]) p.push(place(new THREE.DodecahedronGeometry(0.05, 0), C.glow, a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t + 0.08, a0[2] + (a1[2] - a0[2]) * t, 0, 0, 0, true));
  }
  // Corona sináptica: púas que brillan sobre la cabeza
  if (o.crown) {
    const hd = P.head;
    for (const [dx, dz, h] of [[0, -0.08, 0.32], [-0.1, -0.04, 0.24], [0.1, -0.04, 0.24]] as const) {
      p.push(spike([hd[0] + dx, hd[1] + 0.08, hd[2] + dz], [hd[0] + dx * 1.6, hd[1] + h, hd[2] + dz - 0.12], 0.04, C.glow, 4));
    }
    p.push(place(new THREE.DodecahedronGeometry(0.07, 0), C.glow, hd[0], hd[1] + 0.12, hd[2] - 0.1, 0, 0, 0, true));
  }
  // Monstruo: espinas de hueso en el lomo y una cola más larga
  if (o.monster) {
    for (const t of [0.15, 0.4, 0.65, 0.9]) {
      const m = mid(t);
      p.push(spike([m[0], m[1] + 0.2, m[2]], [m[0], m[1] + 0.48, m[2] - 0.14], 0.06, C.bone, 4));
    }
    p.push(spike([0.04, hip[1] - 0.14, hip[2] - 0.44], [0.12, hip[1] - 0.3, hip[2] - 0.9], 0.08, shell, 5));
  }
  // Alfa: espinas de hueso en el lomo y sacos que brillan
  if (leader) {
    for (const t of [0.2, 0.5, 0.8]) {
      const m = mid(t);
      p.push(spike([m[0], m[1] + 0.2, m[2]], [m[0], m[1] + 0.42, m[2] - 0.1], 0.05, C.bone, 4));
    }
    for (const s of [-1, 1]) {
      const m = mid(0.35);
      p.push(place(new THREE.DodecahedronGeometry(0.06, 0), C.glow, m[0] + s * 0.17, m[1] + 0.04, m[2], 0, 0, 0, true));
    }
  }
  return p;
}

// --- Dreadnought ------------------------------------------------------------

const WALK_POSES = [
  { footL: 0.35, footR: -0.3, fistY: 2.0, cannonPitch: 0 },
  { footL: -0.1, footR: 0.15, fistY: 2.5, cannonPitch: 0.15 },
  { footL: 0.5, footR: -0.45, fistY: 1.7, cannonPitch: -0.1 },
];

function andador(pose: number): Part[] {
  const P = WALK_POSES[pose % WALK_POSES.length], A = LEG, p: Part[] = [];
  const Y = (v: number) => Y0 + v;
  // Piernas de pistón: pie, espinilla, rodilla, muslo
  for (const [s, fz] of [[-1, P.footL], [1, P.footR]] as const) {
    const foot: V3 = [s * 0.55, Y(0.12), fz], knee: V3 = [s * 0.62, Y(1.1), fz * 0.5 + 0.28], hip: V3 = [s * 0.5, Y(1.85), 0];
    p.push(box(0.7, 0.24, 1.05, A.dark, foot[0], Y(0), fz + 0.1));
    p.push(box(0.22, 0.1, 0.4, A.metal, foot[0], Y(0.24), fz + 0.5));
    p.push(segment(foot, knee, 0.34, 0.36, A.armorD));
    p.push(box(0.42, 0.34, 0.3, A.trim, knee[0], knee[1] - 0.17, knee[2] + 0.14));
    p.push(segment(knee, hip, 0.42, 0.44, A.armor));
    p.push(segment([knee[0] + s * 0.18, knee[1], knee[2] - 0.1], [hip[0] + s * 0.2, hip[1] - 0.2, hip[2] - 0.15], 0.08, 0.08, A.metal));   // pistón
  }
  p.push(box(1.2, 0.42, 0.85, A.dark, 0, Y(1.62), 0));                       // pelvis
  // Sarcófago con placa frontal y águila
  p.push(box(1.45, 1.25, 1.15, A.armor, 0, Y(1.95), -0.02));
  p.push(box(1.05, 0.85, 0.07, A.trim, 0, Y(2.1), 0.58));
  p.push(box(0.9, 0.7, 0.05, A.armorD, 0, Y(2.17), 0.6));
  for (const sx of [-1, 1]) p.push(box(0.32, 0.08, 0.04, A.trim, sx * 0.17, Y(2.62), 0.63, 0, 0, sx * -0.35));
  // Cabeza blindada con visor
  p.push(box(0.46, 0.3, 0.42, A.armorD, 0, Y(3.2), 0.28));
  p.push(place(new THREE.BoxGeometry(0.3, 0.06, 0.03), A.visor, 0, Y(3.38), 0.5, 0, 0, 0, true));
  // Hombreras y chimeneas
  for (const sx of [-1, 1]) p.push(box(0.5, 0.45, 0.85, A.armor, sx * 0.9, Y(2.8), 0));
  for (const sx of [-1, 1]) p.push(place(new THREE.CylinderGeometry(0.09, 0.11, 0.6, 6), A.metal, sx * 0.35, Y(3.45), -0.45));
  // Brazo izquierdo: cañón de asalto rotativo
  const ca: V3 = [-1.05, Y(2.45), 0.45];
  p.push(segment([-0.9, Y(2.75), 0], ca, 0.34, 0.36, A.armorD));
  p.push(box(0.55, 0.5, 0.7, A.dark, ca[0], ca[1] - 0.25, ca[2] + 0.25, P.cannonPitch));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const ox = Math.cos(a) * 0.12, oy = Math.sin(a) * 0.12;
    p.push(segment([ca[0] + ox, ca[1] + oy, ca[2] + 0.55], [ca[0] + ox, ca[1] + oy + P.cannonPitch * -1.2, ca[2] + 1.55], 0.08, 0.08, A.metal));
  }
  // Brazo derecho: puño de combate
  const fist: V3 = [1.05, Y(P.fistY), 0.75];
  p.push(segment([0.9, Y(2.75), 0], fist, 0.34, 0.36, A.armorD));
  p.push(box(0.6, 0.55, 0.6, A.armor, fist[0], fist[1] - 0.28, fist[2] + 0.15));
  for (let i = 0; i < 3; i++) p.push(box(0.13, 0.12, 0.28, A.dark, fist[0] - 0.18 + i * 0.18, fist[1] - 0.1, fist[2] + 0.55));
  p.push(place(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 6), "#7fd8ff", fist[0], fist[1] + 0.05, fist[2] + 0.15, Math.PI / 2, 0, 0, true));
  return p;
}

// --- Motorista de Asalto (#62) ------------------------------------------------
function moto(pose: number): Part[] {
  const A = LEG, p: Part[] = [];
  const lean = [0, 0.06, -0.06][pose % 3], turn = [0, 0.18, -0.14][pose % 3];
  const wheel = (z: number, ry: number) => {
    p.push(place(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 10).rotateZ(Math.PI / 2), A.dark, 0, y(0.34), z, 0, ry, 0));
    p.push(place(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 6).rotateZ(Math.PI / 2), A.metal, 0, y(0.34), z, 0, ry, 0));
  };
  wheel(0.95, turn);
  wheel(-0.85, 0);
  // Chasis, depósito y carenado delantero
  p.push(box(0.36, 0.3, 1.5, A.dark, 0, y(0.4), 0.02, 0, 0, lean));
  p.push(box(0.5, 0.32, 0.9, A.armor, 0, y(0.6), 0.25, -0.08, 0, lean));
  p.push(box(0.62, 0.42, 0.34, A.armorD, 0, y(0.62), 0.85, -0.25, turn, lean));
  p.push(box(0.46, 0.08, 0.2, A.trim, 0, y(1.02), 0.82, -0.25, turn, lean));
  p.push(place(new THREE.BoxGeometry(0.14, 0.08, 0.04), "#ffe9a8", 0, y(0.78), 1.03, 0, turn, 0, true));   // faro
  // Bólter gemelo a los lados del carenado
  for (const s of [-1, 1]) p.push(segment([s * 0.24, y(0.66), 0.8], [s * 0.24, y(0.68), 1.32], 0.08, 0.08, A.metal));
  // Asiento, colín y tubos de escape
  p.push(box(0.4, 0.12, 0.55, A.dark, 0, y(0.82), -0.38, 0, 0, lean));
  p.push(box(0.52, 0.22, 0.5, A.armor, 0, y(0.6), -0.72, 0.15, 0, lean));
  for (const s of [-1, 1]) p.push(segment([s * 0.3, y(0.38), -0.3], [s * 0.34, y(0.46), -1.05], 0.09, 0.09, A.metal));
  // Piloto: piernas, torso inclinado, hombreras, casco y brazos al manillar
  const hip: V3 = [lean * -1.2, y(1.0), -0.3];
  for (const s of [-1, 1]) {
    const knee: V3 = [s * 0.3, y(0.95), 0.18], foot: V3 = [s * 0.32, y(0.5), 0.05];
    p.push(segment([hip[0] + s * 0.13, hip[1], hip[2]], knee, 0.19, 0.2, A.armorD));
    p.push(segment(knee, foot, 0.16, 0.17, A.armor));
  }
  const chest: V3 = [hip[0] - lean * 0.8, y(1.55), -0.08];
  p.push(segment(hip, chest, 0.5, 0.36, A.armor));
  p.push(box(0.34, 0.08, 0.05, A.trim, chest[0], chest[1] - 0.22, chest[2] + 0.19, 0.35));
  for (const s of [-1, 1]) {
    p.push(box(0.3, 0.26, 0.36, A.armor, chest[0] + s * 0.34, chest[1] - 0.12, chest[2] - 0.02, 0, 0, s * -0.25));
    p.push(box(0.32, 0.05, 0.38, A.trim, chest[0] + s * 0.35, chest[1] + 0.14, chest[2] - 0.02, 0, 0, s * -0.25));
    const hand: V3 = [s * 0.3, y(1.08), 0.7];
    p.push(segment([chest[0] + s * 0.3, chest[1] - 0.05, chest[2] + 0.05], hand, 0.13, 0.14, A.armorD));
  }
  p.push(segment([-0.32, y(1.08), 0.72], [0.32, y(1.08), 0.72], 0.05, 0.05, A.metal));      // manillar
  p.push(box(0.24, 0.24, 0.27, A.armorD, chest[0], chest[1] + 0.12, chest[2] + 0.1));
  p.push(place(new THREE.BoxGeometry(0.18, 0.05, 0.03), A.visor, chest[0], chest[1] + 0.26, chest[2] + 0.24, 0, 0, 0, true));
  return p;
}

// --- Carnifexes (#62): bestia de guerra con guadañas y lanzapinchos ---------------
function carnifice(pose: number): Part[] {
  const p = garra(pose, true, { gun: "bio", monster: true });
  const C = SW;
  // Caparazón dorsal en placas y hileras de púas
  for (let i = 0; i < 4; i++) {
    const zz = 0.05 - i * 0.16, yy = 0.92 - i * 0.07;
    p.push(plate(0.24 - i * 0.025, 1.1, 0.9, i % 2 ? C.shell : C.shellD, [0, y(yy), zz], -0.35));
    for (const s of [-1, 1]) p.push(spike([s * 0.12, y(yy + 0.05), zz], [s * 0.3, y(yy + 0.32), zz - 0.12], 0.045, C.bone));
  }
  p.push(spike([0, y(0.9), 0.12], [0, y(1.22), 0.04], 0.05, C.bone));
  return p;
}

// --- Psíquicos (#78) -------------------------------------------------------
/** Librarian: armadura de capitán, capucha y báculo con cristal encendido. */
function psiquico(pose: number): Part[] {
  const p = legionario(pose, false, "capitan");
  const A = LEG;
  p.push(box(0.3, 0.12, 0.32, A.dark, 0, y(1.24), -0.02));                       // capucha
  p.push(box(0.3, 0.26, 0.08, A.dark, 0, y(1.1), -0.16));
  p.push(segment([0.34, y(0.12), 0.12], [0.34, y(1.55), 0.12], 0.05, 0.05, "#c9b27a"));   // báculo
  p.push(place(new THREE.OctahedronGeometry(0.11), "#7fd8ff", 0.34, y(1.66), 0.12, 0, 0, 0, true));
  for (const a of [0, 2.1, 4.2]) p.push(place(new THREE.TetrahedronGeometry(0.04), "#7fd8ff", 0.34 + Math.cos(a) * 0.16, y(1.62), 0.12 + Math.sin(a) * 0.16, a, a, 0, true));
  return p;
}

/** Bladeguard Veteran Squad (#119): exterminador ligero con escudo de energía y hacha. */
function guardia(pose: number): Part[] {
  const p = legionario(pose, false, "capitan");
  const A = LEG;
  p.push(box(0.08, 0.62, 0.48, A.armorD, -0.42, y(0.55), 0.12));                 // escudo
  p.push(box(0.09, 0.5, 0.38, A.trim, -0.43, y(0.6), 0.12));
  p.push(place(new THREE.OctahedronGeometry(0.08, 0), A.visor, -0.48, y(0.85), 0.12, 0, 0, 0, true));
  return p;
}

/** Ingeniero de combate (#120): legionario con un servobrazo que asoma por encima del hombro. */
function ingeniero(pose: number): Part[] {
  const A = LEG, red = "#9a2f2a";
  const p = legionario(pose, false, "tactico").map((q) => (q.color === A.armor ? { ...q, color: red } : q.color === A.armorD ? { ...q, color: "#7a2420" } : q));
  p.push(box(0.42, 0.36, 0.2, A.metal, 0, y(0.95), -0.3));                       // mochila de herramientas
  const a: V3 = [0.15, y(1.25), -0.32], b: V3 = [0.32, y(1.7), -0.05], c: V3 = [0.36, y(1.45), 0.35];
  p.push(segment(a, b, 0.05, 0.045, A.metal));
  p.push(segment(b, c, 0.045, 0.04, A.metal));
  p.push(place(new THREE.SphereGeometry(0.07, 6, 4), A.dark, b[0], b[1], b[2]));
  for (const s of [-1, 1]) p.push(spike(c, [c[0] + s * 0.06, c[1] - 0.1, c[2] + 0.14], 0.03, A.trim));
  return p;
}

/** Predator Destructor (#115): casco, orugas, torreta con cañón largo y bólter en el casco. */
function tanque(pose: number): Part[] {
  const A = LEG, p: Part[] = [];
  const turn = [0, 0.25, -0.25][pose % 3];
  p.push(box(2.3, 0.75, 3.6, A.armor, 0, 0.35, 0));                              // casco
  p.push(box(2.0, 0.25, 3.0, A.armorD, 0, 1.1, -0.1));                           // cubierta
  p.push(box(2.0, 0.12, 0.5, A.trim, 0, 1.0, 1.6, -0.5));                        // morro inclinado
  for (const s of [-1, 1]) {
    p.push(box(0.6, 0.85, 4.0, "#3a3a3e", s * 1.4, 0.05, 0));                    // orugas
    p.push(box(0.64, 0.1, 4.04, A.metal, s * 1.4, 0.55, 0));
    for (let i = 0; i < 5; i++) p.push(place(new THREE.CylinderGeometry(0.28, 0.28, 0.66, 8), A.dark, s * 1.4, 0.38, -1.5 + i * 0.75, 0, 0, Math.PI / 2));
  }
  // Torreta y cañón (gira un poco según la pose)
  const tx = Math.sin(turn), tz = Math.cos(turn);
  p.push(place(new THREE.CylinderGeometry(0.75, 0.85, 0.55, 8), A.armor, 0, 1.6, -0.3, 0, turn, 0));
  p.push(box(0.9, 0.3, 0.9, A.trim, 0, 1.85, -0.35, 0, turn));
  p.push(segment([tx * 0.6, 1.6, -0.3 + tz * 0.6], [tx * 3.0, 1.66, -0.3 + tz * 3.0], 0.13, 0.11, A.dark));
  p.push(segment([tx * 2.85, 1.66, -0.3 + tz * 2.85], [tx * 3.15, 1.66, -0.3 + tz * 3.15], 0.17, 0.17, A.metal));
  // Bólter gemelo en el casco y visor
  for (const s of [-1, 1]) p.push(segment([s * 0.35, 0.95, 1.6], [s * 0.35, 0.95, 2.1], 0.05, 0.05, A.dark));
  p.push(place(new THREE.BoxGeometry(0.5, 0.08, 0.04), A.visor, 0, 1.3, 1.45, 0, 0, 0, true));
  return p;
}

/** Rhino (fase 42): casco alto con orugas, escotilla, bólter de asalto arriba y rampa atrás. */
function transporte(pose: number): Part[] {
  const A = LEG, p: Part[] = [];
  p.push(box(2.1, 1.1, 3.4, A.armor, 0, 0.55, 0));                               // casco
  p.push(box(1.9, 0.18, 2.8, A.armorD, 0, 1.2, -0.15));                          // techo
  p.push(box(1.9, 0.14, 0.55, A.trim, 0, 1.0, 1.55, -0.55));                     // morro inclinado
  p.push(box(1.7, 0.9, 0.1, A.armorD, 0, 0.6, -1.74));                           // rampa trasera
  p.push(box(1.0, 0.08, 0.12, A.trim, 0, 0.95, -1.8));
  for (const s of [-1, 1]) {
    p.push(box(0.55, 0.9, 3.8, "#3a3a3e", s * 1.3, 0.1, 0));                     // orugas
    p.push(box(0.6, 0.1, 3.84, A.metal, s * 1.3, 0.62, 0));
    for (let i = 0; i < 5; i++) p.push(place(new THREE.CylinderGeometry(0.27, 0.27, 0.6, 8), A.dark, s * 1.3, 0.4, -1.4 + i * 0.7, 0, 0, Math.PI / 2));
    p.push(box(0.06, 0.4, 0.9, A.trim, s * 1.06, 0.75, 0.2));                    // puertas laterales
  }
  // Escotilla con el bólter de asalto (gira un poco según la pose)
  const turn = [0, 0.3, -0.3][pose % 3];
  p.push(place(new THREE.CylinderGeometry(0.32, 0.36, 0.22, 8), A.armorD, 0.35, 1.4, 0.4, 0, turn, 0));
  for (const s of [-1, 1]) p.push(segment([0.35 + s * 0.07, 1.52, 0.4], [0.35 + s * 0.07 + Math.sin(turn) * 0.6, 1.52, 0.4 + Math.cos(turn) * 0.6], 0.04, 0.04, A.dark));
  p.push(place(new THREE.BoxGeometry(0.6, 0.07, 0.04), A.visor, 0, 1.05, 1.72, 0, 0, 0, true));   // visor del conductor
  return p;
}

/** Ancient (#116): legionario con un estandarte alto a la espalda. */
function portaestandarte(pose: number): Part[] {
  const p = legionario(pose, false, "tactico");
  const A = LEG;
  p.push(segment([0.12, y(0.7), -0.3], [0.12, y(2.6), -0.3], 0.035, 0.03, A.metal));   // asta
  p.push(segment([-0.5, y(2.5), -0.3], [0.5, y(2.5), -0.3], 0.03, 0.03, A.metal));    // travesaño
  p.push(box(0.9, 0.85, 0.03, A.red, 0.12, y(1.62), -0.3));                       // paño
  p.push(box(0.9, 0.1, 0.035, A.trim, 0.12, y(1.6), -0.3));
  p.push(box(0.3, 0.3, 0.04, A.trim, 0.12, y(2.05), -0.3));                       // emblema
  p.push(place(new THREE.OctahedronGeometry(0.12, 0), A.trim, 0.12, y(2.72), -0.3));
  return p;
}

/** Saltador de asalto (#111): legionario con retrorreactor a la espalda y toberas encendidas. */
function saltador(pose: number): Part[] {
  const p = legionario(pose, false, "tactico");
  const A = LEG;
  p.push(box(0.46, 0.42, 0.2, A.armorD, 0, y(1.0), -0.3));                       // mochila
  p.push(box(0.5, 0.08, 0.24, A.trim, 0, y(1.22), -0.3));
  for (const s of [-1, 1]) {
    p.push(segment([s * 0.14, y(0.92), -0.36], [s * 0.16, y(0.62), -0.42], 0.08, 0.1, A.metal));   // toberas
    p.push(place(new THREE.ConeGeometry(0.07, 0.22, 6), "#ffb347", s * 0.16, y(0.5), -0.43, Math.PI, 0, 0, true));
    p.push(box(0.06, 0.34, 0.16, A.armor, s * 0.3, y(1.1), -0.34, 0, 0, s * 0.35));               // aletas
  }
  return p;
}

/** Médico de campaña (#112): legionario con hombreras blancas, cruz roja y brazal de herramientas. */
function medico(pose: number): Part[] {
  const A = LEG, white = "#e6e6e2";
  const p = legionario(pose, false, "tactico").map((q) => (q.color === A.trim ? { ...q, color: white } : q));   // ribetes blancos
  p.push(box(0.18, 0.05, 0.02, A.red, 0, y(1.02), 0.2));                          // cruz en el pecho
  p.push(box(0.05, 0.18, 0.02, A.red, 0, y(1.02), 0.2));
  p.push(box(0.14, 0.12, 0.2, white, -0.3, y(0.78), 0.1));                       // brazal (herramientas)
  p.push(segment([-0.3, y(0.78), 0.2], [-0.3, y(0.74), 0.42], 0.025, 0.012, A.blade));
  p.push(box(0.36, 0.3, 0.16, white, 0, y(0.98), -0.28));                        // mochila de campaña
  p.push(box(0.12, 0.04, 0.02, A.red, 0, y(1.02), -0.365));
  p.push(box(0.04, 0.12, 0.02, A.red, 0, y(1.02), -0.365));
  return p;
}

/** Screamer-Killer (#117): monstruo de caparazón ancho con una cresta que brilla (el escudo vivo). */
function guardiana(pose: number): Part[] {
  const p = garra(pose, true, { monster: true, scythes: false });
  const C = SW;
  const P = CLAW_POSES[pose % CLAW_POSES.length];
  const top = P.thorax[1] + 0.16;
  // Caparazón ancho en cúpula que cubre el lomo, con faldones a los lados (#132)
  p.push(plate(0.36, 1.25, 1.35, C.shellD, [0, top, P.thorax[2] - 0.18], -0.15));
  for (const s of [-1, 1]) p.push(plate(0.22, 0.7, 1.3, C.shell, [s * 0.3, top - 0.12, P.thorax[2] - 0.16], -0.1, 0));
  for (let i = 0; i < 5; i++) {                                                   // cresta luminosa a lo largo del lomo
    const zz = P.thorax[2] - 0.42 + i * 0.12;
    p.push(place(new THREE.OctahedronGeometry(0.055, 0), C.glow, 0, top + 0.19 - Math.abs(i - 2) * 0.03, zz, 0, 0, 0, true));
  }
  return p;
}

/** Haruspex (#118): monstruo con unas fauces enormes y guadañas. */
function devorador(pose: number): Part[] {
  const p = garra(pose, true, { monster: true, gun: "escupidor" });
  const C = SW;
  for (let i = 0; i < 3; i++) {                                                   // espinas dorsales
    const zz = -0.05 - i * 0.16, yy = 0.95 - i * 0.08;
    p.push(spike([0, y(yy), zz], [0, y(yy + 0.3), zz - 0.1], 0.05, C.bone));
  }
  return p;
}

/** Aguijón (#121): criatura pequeña con una cola curva rematada en un aguijón. */
function aguijon(pose: number, leader: boolean): Part[] {
  const p = garra(pose, leader, { scythes: false });
  const C = SW;
  const t0: V3 = [0, y(0.5), -0.25], t1: V3 = [0, y(0.75), -0.5], t2: V3 = [0, y(1.05), -0.42];
  p.push(segment(t0, t1, 0.07, 0.05, C.shell));
  p.push(segment(t1, t2, 0.05, 0.035, C.shellD));
  p.push(spike(t2, [0, y(1.0), -0.2], 0.04, "#b6f04a"));
  return p;
}

/** Acechador oculto (#122): monstruo esbelto de piel mimética y guadañas largas. */
function lictor(pose: number): Part[] {
  const C = SW, skin = "#4f6a58", skinD = "#3a5044";
  return garra(pose, true, { monster: true, scythes: true }).map((q) => (q.color === C.shell ? { ...q, color: skin } : q.color === C.shellD ? { ...q, color: skinD } : q));
}

/** Biomortero (#113): bestia acorazada con un saco de gas en el lomo y un tubo hacia el cielo. */
function biomortero(pose: number): Part[] {
  const p = garra(pose, true, { monster: true, scythes: false });
  const C = SW;
  p.push(place(new THREE.IcosahedronGeometry(0.2, 0), C.glow, 0, y(0.98), -0.3, 0.3, pose, 0, true));    // saco de gas
  p.push(place(new THREE.IcosahedronGeometry(0.22, 0), C.shellD, 0, y(0.92), -0.4, 0, pose, 0));
  p.push(segment([0, y(1.0), -0.12], [0, y(1.38), 0.16], 0.08, 0.06, C.shell));      // tubo
  p.push(segment([0, y(1.38), 0.16], [0, y(1.45), 0.2], 0.07, 0.08, C.bone));
  return p;
}

/** Reventador (#114): garra hinchada de bilis, con el vientre a punto de estallar. */
function reventador(pose: number, leader: boolean): Part[] {
  const p = garra(pose, leader, { scythes: false });
  p.push(place(new THREE.IcosahedronGeometry(0.2, 1), "#a6d64a", 0, y(0.52), 0.1, 0, pose, 0, true));    // vientre
  for (const a of [0.6, 2.2, 4.0]) p.push(place(new THREE.IcosahedronGeometry(0.06, 0), "#d8f07a", Math.cos(a) * 0.17, y(0.6 + (a % 1) * 0.08), 0.1 + Math.sin(a) * 0.17, a, 0, 0, true));
  return p;
}

/** Francotirador (#103): legionario con capa de camuflaje, capucha y un rifle largo. */
function francotirador(pose: number): Part[] {
  const p = legionario(pose, false, "tactico");
  const A = LEG, cloak = "#4a5a3a", cloakD = "#3a4a2e";
  p.push(box(0.62, 0.5, 0.1, cloak, 0, y(0.92), -0.3, -0.18));                 // capa a la espalda
  p.push(box(0.66, 0.12, 0.42, cloakD, 0, y(1.16), -0.06));                     // sobre los hombros
  p.push(box(0.26, 0.2, 0.26, cloak, 0, y(1.24), 0.0));                         // capucha
  // Rifle de precisión: cañón largo, mira y bípode
  const a0: V3 = [0.2, y(0.98), 0.1], a1: V3 = [0.22, y(1.02), 1.05];
  p.push(segment(a0, a1, 0.05, 0.05, A.dark));
  p.push(segment([0.22, y(1.1), 0.3], [0.22, y(1.1), 0.55], 0.05, 0.05, A.metal));
  p.push(place(new THREE.BoxGeometry(0.03, 0.03, 0.02), A.visor, 0.22, y(1.1), 0.56, 0, 0, 0, true));
  for (const s of [-1, 1]) p.push(segment([0.22, y(1.0), 0.9], [0.22 + s * 0.08, y(0.82), 0.95], 0.02, 0.02, A.metal));
  return p;
}

/** Triángulo de dos caras (membranas de las alas). */
function membrane(a: V3, b: V3, c: V3): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3));
  g.computeVertexNormals();
  return g;
}

/** Gárgola (#104): garra con alas de membrana y escupe-púas. */
function gargola(pose: number, leader: boolean): Part[] {
  const p = garra(pose, leader, { scythes: false, gun: "escupidor" });
  const C = SW;
  const flap = [0.5, 0.2, 0.8][pose % 3];
  for (const s of [-1, 1]) {
    const Pz = CLAW_POSES[pose % CLAW_POSES.length].thorax;
    const root: V3 = [s * 0.1, Pz[1] + 0.12, Pz[2] - 0.16];
    const tip: V3 = [s * 0.95, root[1] + 0.1 + flap * 0.6, root[2] - 0.2];
    const back: V3 = [s * 0.6, root[1] - 0.25 + flap * 0.3, root[2] - 0.45];
    p.push(plate(0.07, 1, 1.3, C.shell, [root[0], root[1], root[2]], -0.3, s * 0.6));          // hombro del ala
    p.push(segment(root, tip, 0.05, 0.04, C.bone));                              // hueso del ala
    p.push(segment(root, back, 0.04, 0.03, C.bone));
    // Membrana: un triángulo de dos caras entre la raíz y las puntas de los huesos
    p.push(place(membrane(root, tip, back), leader ? C.shellD : C.shell));
  }
  return p;
}

/** Tyranid Prime: cuerpo pequeño bajo un cerebro enorme que brilla. */
function mente(pose: number): Part[] {
  const p = garra(pose, true, { scythes: false });
  const C = SW;
  const P = CLAW_POSES[pose % CLAW_POSES.length];
  const hx = P.head[0], hy = P.head[1] + 0.2, hz = P.head[2] - 0.08;
  // Cráneo hinchado: mandíbula y cuenco de quitina abajo, cerebro luminoso con pliegues arriba
  p.push(plate(0.22, 1.1, 1.15, C.shell, [hx, hy - 0.05, hz], Math.PI));
  p.push(place(egg(0.2, 1, 0.75, 1.15), C.glow, hx, hy + 0.03, hz, 0, 0, 0, true));
  for (const [dx, dz] of [[-0.1, 0.02], [0.1, 0.02], [-0.05, -0.12], [0.05, -0.12], [0, 0.13], [-0.06, 0.1], [0.06, 0.1]]) {
    p.push(place(egg(0.06, 0.6, 0.35, 1.5), C.shellD, hx + dx, hy + 0.13, hz + dz, 0, dx * 5, 0));   // pliegues
  }
  for (const s of [-1, 1]) p.push(spike([hx + s * 0.16, hy, hz - 0.08], [hx + s * 0.32, hy + 0.2, hz - 0.22], 0.035, C.bone));
  for (const s of [-1, 1]) p.push(limb([hx + s * 0.12, hy - 0.08, hz - 0.12], [hx + s * 0.2, hy - 0.3, hz - 0.3], 0.03, 0.015, C.fleshD, 4));   // venas

  return p;
}

// --- Fábrica con caché ----------------------------------------------------------

const cache = new Map<string, THREE.Group>();

/** Crea una miniatura (comparte geometría con las de su mismo modelo, pose y rango). */
export function makeMiniature(kind: ModelKind, pose = 0, leader = false): THREE.Group {
  const key = `${kind}:${pose % 3}:${leader ? 1 : 0}`;
  let proto = cache.get(key);
  if (!proto) {
    proto = new THREE.Group();
    const r = BASE_RADIUS[kind];
    const legion = ["legionario", "capitan", "pesado", "andador", "exterminador", "moto", "psiquico", "francotirador", "saltador", "medico", "tanque", "transporte", "estandarte", "guardia", "ingeniero"].includes(kind);
    const necron = NECRON_KINDS.includes(kind);
    const rim = necron ? (leader || kind === "overlord" || kind === "cripteko" ? NEC.trim : NEC.rim)
      : leader || kind === "capitan" || kind === "tirano" || kind === "psiquico" || kind === "mente" ? (legion ? LEG.trim : SW.glow) : legion ? LEG.rim : SW.rim;
    const [parts, scale] = bodyOf(kind, pose, leader);
    // El cuerpo escalado se hornea en la geometría: peana y cuerpo en una sola malla (#58)
    if (scale !== 1) {
      const m = new THREE.Matrix4().makeTranslation(0, Y0 * (1 - scale), 0).multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
      for (const q of parts) q.geo.applyMatrix4(m);
    }
    proto.add(build([...peana(r, rim, pose * 7 + 3), ...parts], true, { floor: Y0 }));
    cache.set(key, proto);
  }
  return proto.clone();
}

/** Piezas del cuerpo de cada tipo de miniatura y su escala sobre la peana. */
function bodyOf(kind: ModelKind, pose: number, leader: boolean): [Part[], number] {
  switch (kind) {
    case "legionario": return [legionario(pose, leader, "tactico"), 1];
    case "pesado": return [legionario(pose, false, "pesado"), 1];
    case "capitan": return [legionario(pose, false, "capitan"), 1.12];
    case "andador": return [andador(pose), 1];
    case "garra": return [garra(pose, leader), leader ? 1.15 : 1];
    case "escupidor": return [garra(pose, leader, { scythes: false, gun: "escupidor" }), 0.95];
    case "nodo": return [garra(pose, leader, { gun: "bio", crown: true }), 1.6];
    case "tirano": return [garra(pose, true, { gun: "bio", crown: true, monster: true }), 2.5];
    case "exterminador": return [legionario(pose, false, "exterminador"), 1.22];
    case "acechador": return [garra(pose, true, { monster: true }), 1.55];
    case "moto": return [moto(pose), 1];
    case "psiquico": return [psiquico(pose), 1.12];
    case "mente": return [mente(pose), 1.5];
    case "carnifice": return [carnifice(pose), 2.9];
    case "francotirador": return [francotirador(pose), 1];
    case "gargola": return [gargola(pose, leader), 1];
    case "saltador": return [saltador(pose), 1];
    case "tanque": return [tanque(pose), 1];
    case "transporte": return [transporte(pose), 1];
    case "guardia": return [guardia(pose), 1.15];
    case "ingeniero": return [ingeniero(pose), 1.05];
    case "aguijon": return [aguijon(pose, leader), 0.9];
    case "lictor": return [lictor(pose), 1.9];
    case "estandarte": return [portaestandarte(pose), 1];
    case "guardiana": return [guardiana(pose), 2.6];
    case "devorador": return [devorador(pose), 2.6];
    case "medico": return [medico(pose), 1.12];
    case "biomortero": return [biomortero(pose), 1.5];
    case "reventador": return [reventador(pose, leader), 0.95];
    default: return necronBody(kind, pose, leader) ?? [[], 1];
  }
}

/** Para la vista: miniatura de una pieza del estado. */
export function miniatureFor(p: Piece): THREE.Group {
  return makeMiniature(p.model, p.pose ?? 0, !!p.leader);
}
