import type { PieceMove } from "../core/commands";
import { BASE_RADIUS, BOARD, DEPLOY_DEPTH, Faction, GameState, factionAt, seatOf } from "../core/state";
import { checkDeploy, INFILTRATE_LINE, pendingDeploy, pieceBand } from "../rules/deployment";
import { DATASHEETS } from "../rules/datasheets";
import { formation, formationModels } from "../rules/leaders";
import { Disc, onForbiddenTerrain, sight, TERRAIN_RULES } from "../rules/geometry";
import { roleOf } from "./tactics";

// Despliegue de la IA (#51): las pesadas junto al objetivo de su base (si la misión tiene uno)
// o atrás en el centro; las de disparo, en cobertura si hay ruinas en su zona; las de choque
// se quedan en primera línea, donde las pone la lista (probado: moverlas salía peor).

export function aiDeploy(s: GameState, f: Faction): PieceMove[] {
  const sign = seatOf(s, f) === 0 ? 1 : -1;                // el asiento 0, en z > 0
  const edge = BOARD.d / 2;
  const front = sign * (edge - DEPLOY_DEPTH);                // línea delantera de la zona
  const back = sign * (edge - 1);
  const objs = s.objectives ?? [];
  const home = objs.find((o) => Math.sign(o.z) === sign && Math.abs(o.z) > edge - DEPLOY_DEPTH - 1);
  const order = deployOrder(s, f);
  const lanes = [-16, 16, 0, -8, 8, -24, 24];
  let lane = 0;
  const moves: PieceMove[] = [];
  // Quién guarda la base: la pesada, o si no hay, la primera de disparo
  const keeper = home ? (order.find((u) => roleOf(s, u.id) === "heavy") ?? order.find((u) => roleOf(s, u.id) === "shooter")) : undefined;
  const boxes: Box[] = [];
  const probes = enemyProbes(s, f);
  for (const u of order) {
    const role = roleOf(s, u.id);
    const ms = formationModels(s, u.id);
    const r = Math.max(...ms.map((p) => BASE_RADIUS[p.model]));
    const step = 2 * r + 0.5, per = Math.min(5, ms.length), rows = Math.ceil(ms.length / per);
    const infiltrator = DATASHEETS[u.datasheet].abilities.includes("infiltrador");
    const band = pieceBand(s, ms[0]);
    let cx: number, cz: number;
    if (infiltrator && role !== "melee") {
      // Infiltrados de disparo: en ruinas (o bosque) de su mitad cerca de la línea, si hay; si no, en un flanco adelantado
      const hide = s.terrain.find((t) => TERRAIN_RULES[t.kind].cover && !TERRAIN_RULES[t.kind].noEnd && Math.sign(t.z) === sign && Math.abs(t.z) > INFILTRATE_LINE + 1 && Math.abs(t.z) < INFILTRATE_LINE + 10);
      if (hide) { cx = hide.x; cz = hide.z; } else { cx = lanes[lane++ % lanes.length]; cz = sign * (INFILTRATE_LINE + 4); }
    } else if (u === keeper && home) { cx = home.x; cz = home.z; }
    else {
      // 11.ª: quien juega primero aún no se sabe al desplegar. Cada unidad busca dónde no la vea la
      // zona rival: las de choque (también las infiltradas, en toda su franja), lo más adelante posible; las pesadas, atrás;
      // las de disparo, en cobertura o tapadas, sin alejarse de la línea.
      const want = role === "melee" ? "forward" : role === "heavy" ? "back" : "mid";
      const best = bestSpot(s, sign, band, per * step, rows * step, probes, boxes, want);
      if (best) { cx = best.x; cz = best.z; }
      else if (role === "heavy") { cx = 0; cz = back - sign * 2; }
      else if (role === "melee") { boxes.push(boxOf(ms[0].x, ms[0].z, per * step, rows * step)); continue; }
      else { cx = lanes[lane++ % lanes.length]; cz = front + sign * 5; }
    }
    boxes.push(boxOf(cx, cz + sign * (rows - 1) * step / 2, per * step, rows * step));
    // Rejilla de 5 por fila alrededor del punto, de frente hacia el enemigo
    ms.forEach((p, i) => {
      const col = i % per, row = Math.floor(i / per);
      const b = pieceBand(s, p);
      const z = Math.max(b[0], Math.min(b[1], cz + sign * row * step));
      moves.push({ id: p.id, x: cx + (col - (per - 1) / 2) * step, z });
    });
  }
  return checkDeploy(s, moves).moves;
}

/** Orden de colocación: pesadas primero (eligen sitio), luego disparo y al final las de choque. */
function rank(s: GameState, id: string) {
  const r = roleOf(s, id);
  return r === "heavy" ? 0 : r === "shooter" ? 1 : 2;
}


type Box = { x0: number; x1: number; z0: number; z1: number };
const boxOf = (x: number, z: number, w: number, d: number): Box => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
const overlaps = (a: Box, b: Box, pad = 1) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.z0 < b.z1 + pad && b.z0 < a.z1 + pad;

/** Puntos desde los que mira el rival: su línea de despliegue y un poco detrás, a lo ancho. */
function enemyProbes(s: GameState, f: Faction): Disc[] {
  const sign = seatOf(s, f) === 0 ? -1 : 1, edge = BOARD.d / 2;
  const out: Disc[] = [];
  for (const x of [-24, -12, 0, 12, 24]) for (const dz of [0, 4]) out.push({ x, z: sign * (edge - DEPLOY_DEPTH + dz), r: 0.6 });
  return out;
}

/** Cuánto se ve un bloque de `w`×`d` en (x, z) desde la zona rival: 0 (tapado) a 1 (a la vista); la cobertura cuenta la mitad. */
export function exposure(s: GameState, x: number, z: number, w: number, d: number, probes: Disc[]): number {
  const pts = [[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].map(([dx, dz]) => ({ x: x + dx, z: z + dz, r: 0.6 }));
  let n = 0;
  for (const a of probes) for (const b of pts) {
    const v = sight(a, b, s.terrain);
    n += v === "visible" ? 1 : v === "cobertura" ? 0.5 : 0;
  }
  return n / (probes.length * pts.length);
}

/** El mejor sitio de la zona para un bloque (centro de la fila delantera), o null si no cabe ninguno. */
function bestSpot(s: GameState, sign: number, band: [number, number], w: number, d: number, probes: Disc[], boxes: Box[], want: "forward" | "mid" | "back") {
  const edge = BOARD.w / 2;
  const [lo, hi] = band;
  const frontZ = sign > 0 ? lo : hi;                 // borde de la zona más cerca del rival
  let best: { x: number; z: number; v: number } | null = null;
  for (let x = -edge + w / 2 + 1; x <= edge - w / 2 - 1; x += 3) {
    for (let k = 0; k <= 8; k++) {
      const z = frontZ + sign * k * 1.5;            // centro de la primera fila
      const zBack = z + sign * (d - 1);
      if (Math.min(z, zBack) < lo - 1e-6 || Math.max(z, zBack) > hi + 1e-6) continue;
      const box = boxOf(x, z + sign * (d - 1) / 2, w, d);
      if (boxes.some((b) => overlaps(b, box))) continue;
      if (onForbiddenTerrain(s.terrain, x, z, 1) || onForbiddenTerrain(s.terrain, x, zBack, 1)) continue;
      const e = exposure(s, x, box.z0 / 2 + box.z1 / 2, w, d, probes);
      const depth = k / 8;                           // 0 delante, 1 atrás
      const v = want === "forward" ? e * 10 + depth * 2 + Math.abs(x) * 0.02
        : want === "back" ? e * 6 + (1 - depth) * 1.5 + Math.abs(x) * 0.05
        : e * 8 + depth * 1 + Math.abs(x) * 0.03;
      if (!best || v < best.v) best = { x, z, v };
    }
  }
  return best;
}

/** Orden en que la IA coloca sus unidades (la primera de cada formación). */
function deployOrder(s: GameState, f: Faction) {
  const heads = s.units.filter((u) => u.faction === f && s.pieces.some((p) => p.unit === u.id) && formation(s, u.id)[0] === u.id);
  return [...heads].sort((a, b) => rank(s, a.id) - rank(s, b.id));
}

/**
 * Despliegue alterno (11.ª): la siguiente unidad que coloca la IA y adónde, sacada de su plan entero
 * (el plan no depende de lo que ya esté colocado, así que las unidades acaban donde las pondría de golpe).
 */
export function aiDeployNext(s: GameState, f: Faction): { unit: string; moves: PieceMove[] } | null {
  const pending = pendingDeploy(s, seatOf(s, f) as 0 | 1);
  if (!pending.length) return null;
  const unit = deployOrder(s, f).map((u) => u.id).find((id) => pending.includes(id)) ?? pending[0];
  const ids = new Set(formationModels(s, unit).map((p) => p.id));
  return { unit, moves: aiDeploy(s, f).filter((m) => ids.has(m.id)) };
}
