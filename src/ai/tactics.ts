import { disembarkMode, disembarkPlacement, passengers } from "../rules/transports";
import { aiAction } from "./actionAi";
import { fightSteps } from "../rules/melee";
import { attackTarget, shootSteps } from "../rules/shooting";
import { inSynapse } from "../rules/morale";
import type { Weapon } from "../rules/datasheets";
import { reach } from "../rules/conditions";
import { pieceWeaponIds } from "../rules/datasheets";
import { arriveStep, bestArrival } from "./arrival";
import { pickDiscard, secondaryPositionScore } from "./secondaryAi";
import { discardBlocked, SECONDARIES } from "../rules/secondaries";
import { reactionOptions, ReactionOption } from "../rules/reactions";
import { CommandBus, PieceMove } from "../core/commands";
import { BASE_RADIUS, BOARD, Faction, GameState, Piece, PLAYERS, TERRAIN, TerrainPiece } from "../core/state";
import { DATASHEETS, hasAbility, WEAPONS } from "../rules/datasheets";
import { allowance, checkMove, crossesEnemy, flies, FLY_PENALTY, isEngaged, movedSoFar, unitModels } from "../rules/movement";
import { heavyStill, shootingOptions } from "../rules/shooting";
import { chargeOptions, fightOptions } from "../rules/melee";
import { formation, formationModels, partnerOf, underCommand } from "../rules/leaders";
import { acumenBlocked } from "../rules/detachments";
import { SHADOW_ROUND, shadowBlocked } from "../rules/eleventh";
import { burrowBlocked } from "../rules/swarm48";
import { seedBlocked, wingedBlocked } from "../rules/abilities49";
import { OBJECTIVE_RADIUS, OBJECTIVE_RANGE, objectiveInRange, objectiveStatus } from "../rules/missions";
import { canCarry, PICK_RANGE, RELIC_R } from "../rules/relic";
import { grenadeTargets, hasStrat, stratBlocked } from "../rules/stratagems";
import { isPsyker, powerOf, psychicBlocked, psychicTargets } from "../rules/psychic";
import { crossesSolid, disc, gap, onForbiddenTerrain, sight } from "../rules/geometry";
import {
  attackValue, centroid, expectedAttack, groupGap, meleeExpected, p2D6, pointsPerWound, unitCost,
} from "./evaluate";
import type { AiLevel } from "./settings";
import { playPhase as simplePhase, setReactHook } from "./bot";

// IA táctica (#37). Juega con las mismas órdenes que un jugador, una acción cada vez
// (`aiStep`), para que la interfaz pueda enseñar cada disparo con sus dados.
//  - Movimiento: para cada unidad prueba varios destinos (quedarse, cada objetivo, hacia cada
//    enemigo, alejarse) con y sin avanzar, y se queda con el de más valor: objetivos que gana o
//    asegura, disparos o cargas que tendrá a su alcance y el daño que puede recibir.
//  - Disparo: el arma y el objetivo con más puntos esperados, uno a uno (si un objetivo cae,
//    recalcula). Cargas según la probabilidad de llegar y lo que gana y pierde en el combate.
//  - Estratagemas cuando compensan. Fácil = el bot sencillo de la fase 2.
// Niveles (probados con partidas IA contra IA, ver tests/ai.test.ts): Difícil gana a Normal
// unas dos de cada tres; Normal valora peor los objetivos, se equivoca más (ruido) y no usa
// estratagemas; Fácil no mira los objetivos.

export interface Weights {
  danger: number; obj: number; minP: number; cpReserve: number; minCharge: number; assign: boolean; holdPenalty: number;
  approach: number; assignIn: number; assignProg: number; meleeClose: number; heavyMult: number; shooterCharge: number;
  /** Error de juicio (0 = ninguno): cuánto puede desviarse la valoración de cada opción. */
  noise: number;
  /** Usa estratagemas de disparo, carga y combate. */
  strats: boolean;
  /** Peso del daño que puede recibir de los disparos enemigos (con cobertura, menos). */
  rangedDanger: number;
}

/** Ruido determinista en [−1, 1] a partir de un texto (no gasta la semilla de la partida). */
function hashNoise(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) / 4294967295) * 2 - 1;
}
const jitter = (s: GameState, W: Weights, key: string) => 1 + W.noise * hashNoise(`${s.seed}|${s.turn}|${s.active}|${s.phase}|${key}`);

export const WEIGHTS: Record<Exclude<AiLevel, "facil">, Weights> = {
  normal: { danger: 0, obj: 4, minP: 0.45, cpReserve: 1, minCharge: 10, assign: false, holdPenalty: 0, approach: 0.1, assignIn: 0.6, assignProg: 0.08, meleeClose: 14, heavyMult: 1.2, shooterCharge: 0.6, noise: 1, strats: false, rangedDanger: 0 },
  dificil: { danger: 0.3, obj: 10, minP: 0.45, cpReserve: 1, minCharge: 10, assign: false, holdPenalty: 0.5, approach: 0.1, assignIn: 0.6, assignProg: 0.08, meleeClose: 0, heavyMult: 1.2, shooterCharge: 0.6, noise: 0, strats: true, rangedDanger: 0.3 },
};

export type Role = "melee" | "shooter" | "heavy";

export function roleOf(s: GameState, unitId: string): Role {
  const u = s.units.find((x) => x.id === unitId)!;
  const ds = DATASHEETS[u.datasheet];
  if (ds.weapons.some((w) => hasAbility(WEAPONS[w], "pesada"))) return "heavy";
  if (ds.abilities.includes("rapidez")) return "melee";
  const power = (cc: boolean) => ds.weapons.map((id) => WEAPONS[id]).filter((w) => (w.range === "CC") === cc)
    .reduce((n, w) => n + (typeof w.attacks === "number" ? w.attacks : 3) * w.strength * (typeof w.damage === "number" ? w.damage : 3) * (w.skill ? (7 - w.skill) / 6 : 1), 0);
  return power(true) > power(false) * 1.6 ? "melee" : "shooter";
}

const mine = (s: GameState) => PLAYERS[s.active];
const nameOf = (s: GameState, id: string) => DATASHEETS[s.units.find((u) => u.id === id)!.datasheet].name;

let lastAction = "";
let lastActor: string | null = null;
/** Qué hizo la IA en su último paso (para enseñarlo en pantalla). */
export const aiLastAction = () => lastAction;
/** La unidad que actuó en el último paso (para llevar la cámara). */
export const aiLastActor = () => lastActor;
const alive = (s: GameState, id: string) => s.pieces.some((p) => p.unit === id);
const enemiesOf = (s: GameState, f: Faction) => s.units.filter((u) => u.faction !== f && alive(s, u.id));

/** Cabezas de formación (la escuadra si lleva líder) del bando, vivas. */
function heads(s: GameState, f: Faction) {
  return s.units.filter((u) => u.faction === f && alive(s, u.id) && formation(s, u.id)[0] === u.id);
}

const translated = (models: Piece[], dx: number, dz: number) => models.map((p) => ({ ...p, x: p.x + dx, z: p.z + dz }));

// --- Movimiento ------------------------------------------------------------------

interface Plan { dx: number; dz: number; kind: "normal" | "avanzar" | "retirarse"; score: number; why: string;
  /** Rodeo en dos tramos (#87): primero hasta aquí (desplazamiento), luego al destino. */
  via?: { dx: number; dz: number };
  /** 11.ª: surca los cielos (−2"), por encima de miniaturas y escenografía. */
  fly?: boolean }

/**
 * Rodear escenografía sólida (#87): si el camino recto choca con una pieza, prueba a pasar por
 * cada esquina de su huella (separada lo que mide la formación) y seguir desde ahí hacia el
 * destino, sin pasar del movimiento (en línea recta desde donde empezó, como el reglamento).
 */
function detours(s: GameState, models: Piece[], c: { x: number; z: number }, tx: number, tz: number, lim: number, want: number, kind: Plan["kind"]): Plan[] {
  const out: Plan[] = [];
  const blockers = new Set<TerrainPiece>();
  for (const p of models) {
    const hit = crossesSolid(s.terrain, p.x, p.z, p.x + (tx - c.x), p.z + (tz - c.z), BASE_RADIUS[p.model]);
    if (hit) blockers.add(hit);
  }
  if (!blockers.size) return out;
  const spread = Math.max(0.6, ...models.map((p) => Math.hypot(p.x - c.x, p.z - c.z) + BASE_RADIUS[p.model]));
  for (const t of blockers) {
    const f = TERRAIN[t.kind], m = spread + 0.6, cs = Math.cos(t.rot), sn = Math.sin(t.rot);
    for (const [lx, lz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const ax = lx * (f.w / 2 + m), az = lz * (f.d / 2 + m);
      // de local a mundo (giro de Three.js en Y)
      const wx = t.x + ax * cs + az * sn, wz = t.z - ax * sn + az * cs;
      let vx = wx - c.x, vz = wz - c.z;
      const vl = Math.hypot(vx, vz);
      if (vl < 0.3) continue;
      if (vl >= lim) { vx *= lim / vl; vz *= lim / vl; out.push({ dx: vx, dz: vz, kind, score: 0, why: "" }); continue; }
      // Segundo tramo hacia el destino: lo más largo que quepa en el movimiento (|v + u·k| ≤ lim)
      const ux0 = tx - wx, uz0 = tz - wz, ul = Math.hypot(ux0, uz0);
      if (ul < 0.3) { out.push({ dx: vx, dz: vz, kind, score: 0, why: "" }); continue; }
      const ux = ux0 / ul, uz = uz0 / ul;
      const b = vx * ux + vz * uz, cc = vx * vx + vz * vz - lim * lim;
      const k = Math.max(0, Math.min(ul, want, -b + Math.sqrt(Math.max(0, b * b - cc))));
      out.push({ dx: vx + ux * k, dz: vz + uz * k, kind, score: 0, why: "", via: { dx: vx, dz: vz } });
    }
  }
  return out;
}

/** ¿Pueden todas las miniaturas hacer este movimiento (o sus dos tramos) sin atravesar nada sólido ni enemigos? */
function pathClear(s: GameState, models: Piece[], cnd: Plan): boolean {
  if (cnd.fly) return true;
  const mv = { kind: cnd.kind };
  return models.every((p) => {
    const r = BASE_RADIUS[p.model];
    if (!cnd.via) return !crossesSolid(s.terrain, p.x, p.z, p.x + cnd.dx, p.z + cnd.dz, r) && !crossesEnemy(s, p, p.x + cnd.dx, p.z + cnd.dz, mv);
    const mx = p.x + cnd.via.dx, mz = p.z + cnd.via.dz;
    return !crossesSolid(s.terrain, p.x, p.z, mx, mz, r) && !crossesSolid(s.terrain, mx, mz, p.x + cnd.dx, p.z + cnd.dz, r)
      && !onForbiddenTerrain(s.terrain, mx, mz, r + 0.05)
      && !crossesEnemy(s, p, mx, mz, mv) && !crossesEnemy(s, { ...p, x: mx, z: mz }, p.x + cnd.dx, p.z + cnd.dz, mv);
  });
}

function rangedWeapons(s: GameState, unitId: string) {
  const out: { w: (typeof WEAPONS)[string]; n: number }[] = [];
  for (const id of formation(s, unitId)) {
    const u = s.units.find((x) => x.id === id)!;
    const ds = DATASHEETS[u.datasheet];
    for (const p of s.pieces.filter((q) => q.unit === id)) {
      const ids = pieceWeaponIds(ds, p);
      for (const wid of ids) {
        const w = WEAPONS[wid];
        if (w.range === "CC") continue;
        const e = out.find((x) => x.w.id === wid);
        if (e) e.n++; else out.push({ w, n: 1 });
      }
    }
  }
  return out;
}

/** Valor de una posición (desplazamiento dx, dz de toda la formación). */
function scorePosition(s: GameState, unitId: string, dx: number, dz: number, kind: Plan["kind"], W: Weights, claimed: Map<string, number>, assigned: string | null = null): { score: number; why: string } {
  const f = s.units.find((x) => x.id === unitId)!.faction;
  const group = formation(s, unitId);
  const models = translated(formationModels(s, unitId), dx, dz);
  const role = roleOf(s, unitId);
  const enemies = enemiesOf(s, f);
  const rapid = DATASHEETS[s.units.find((x) => x.id === unitId)!.datasheet].abilities.includes("rapidez");
  let score = 0, why = "";

  // Objetivos: lo que gana, asegura o le acerca
  const ocUnit = group.reduce((n, id) => {
    const u = s.units.find((x) => x.id === id)!;
    return n + (u.shocked ? 0 : DATASHEETS[u.datasheet].profile.OC * s.pieces.filter((p) => p.unit === id).length);
  }, 0);
  const objs = s.objectives ?? [];
  const exclude = new Set(group);
  const me = PLAYERS.indexOf(f) as 0 | 1;
  // Reliquia (#64): recogerla (a 1"), ir a por quien la lleve o, si la llevamos, no arriesgarla
  const relic = objs.find((o) => o.relic);
  if (relic) {
    const marker = { x: relic.x, z: relic.z, r: RELIC_R };
    const dmin = Math.min(...models.map((p) => gap(disc(p), marker)));
    const carrier = relic.carrier ? s.units.find((x) => x.id === relic.carrier) : null;
    if (!carrier) {
      if (canCarry(s, unitId)) {
        if (dmin <= PICK_RANGE - 0.05) { score += relic.vp * W.obj * 1.6; why = "recoge la reliquia"; }
        else score += relic.vp * W.obj * W.approach * 1.5 * Math.max(0, 1 - dmin / 30);
      } else score += relic.vp * W.obj * W.approach * 0.5 * Math.max(0, 1 - dmin / 30);
    } else if (carrier.faction !== f) {
      score += relic.vp * W.obj * W.approach * 1.2 * Math.max(0, 1 - dmin / 24);
    } else if (group.includes(carrier.id)) {
      const foes = s.pieces.filter((p) => p.faction !== f && p.unit);
      const away = foes.length ? Math.min(...models.map((p) => Math.min(...foes.map((q) => gap(disc(p), disc(q)))))) : 30;
      score += relic.vp * W.obj * 0.6 * Math.min(1, away / 18);
    }
  }
  for (const o of objs) {
    if (o.relic) continue;
    const marker = { x: o.x, z: o.z, r: OBJECTIVE_RADIUS };
    const near = models.filter((p) => gap(disc(p), marker) <= OBJECTIVE_RANGE - 0.2);
    const st = objectiveStatus({ ...s, pieces: s.pieces.filter((p) => !p.unit || !exclude.has(p.unit)) }, o);
    const ours = st.oc[me] + (claimed.get(o.id) ?? 0), theirs = st.oc[1 - me];
    if (near.length) {
      const add = ocUnit * (near.length / Math.max(1, models.length));
      if (ours <= theirs && ours + add > theirs) { score += o.vp * W.obj; why = `toma ${o.name}`; }
      else if (ours > theirs && ours - theirs < 4) score += o.vp * W.obj * 0.35;
      else if (ours + add <= theirs) score += o.vp * W.obj * 0.25 * (add / Math.max(1, theirs));
      else score += o.vp * 0.5;
    } else if (ours <= theirs) {
      const d = Math.min(...models.map((p) => gap(disc(p), marker)));
      score += o.vp * W.obj * W.approach * Math.max(0, 1 - d / 30);
    }
  }

  // El objetivo que tiene asignado: llegar y quedarse
  if (assigned && !objs.find((x) => x.id === assigned)?.relic) {
    const o = objs.find((x) => x.id === assigned)!;
    const marker = { x: o.x, z: o.z, r: OBJECTIVE_RADIUS };
    const dNow = Math.min(...formationModels(s, unitId).map((p) => gap(disc(p), marker)));
    const dNew = Math.min(...models.map((p) => gap(disc(p), marker)));
    const inRange = models.filter((p) => gap(disc(p), marker) <= OBJECTIVE_RANGE - 0.2).length / Math.max(1, models.length);
    score += o.vp * W.obj * (W.assignIn * inRange + W.assignProg * Math.max(0, dNow - dNew));
    if (inRange > 0) why = `va a ${o.name}`;
  }

  // Objetivos secundarios de posición (#98)
  if (s.secondaries) {
    const sec = secondaryPositionScore(s, f, group, models, W.obj);
    if (sec.score) { score += sec.score; if (sec.why && !why) why = sec.why; }
  }

  // Ataque que tendrá a su alcance
  if (role !== "melee") {
    const stationary = Math.hypot(dx, dz) <= 3;   // Pesada (11.ª): hasta 3"
    let best = 0;
    for (const { w, n } of rangedWeapons(s, unitId)) {
      if (kind === "retirarse" || (kind === "avanzar" && !hasAbility(w, "asalto"))) continue;
      let wb = 0;
      for (const e of enemies) {
        if (e.attachedTo && partnerOf(s, e.id) && !hasAbility(w, "precision")) continue;   // protegido por su escuadra
        const g = groupGap(models, s.pieces.filter((p) => p.unit === e.id));
        if (g > reach(s, w)) continue;
        const v = attackValue(s, e.id, expectedAttack(s, w, n, e.id, { distance: g, stationary, rerollHitOnes: underCommand(s, unitId), rerollWoundOnes: !!s.units.find((x) => x.id === unitId)?.veteran }));
        wb = Math.max(wb, v);
      }
      best += wb;
    }
    score += best * (role === "heavy" ? W.heavyMult : 1);
    if (best > 0 && !why) why = "dispara";
  }
  if (role !== "heavy" && kind !== "retirarse" && (kind !== "avanzar" || rapid)) {
    let best = 0;
    for (const e of enemies) {
      const g = groupGap(models, s.pieces.filter((p) => p.unit === e.id));
      if (g > 12) continue;
      const p = p2D6(Math.max(2, Math.ceil(g - 1)));
      const v = attackValue(s, e.id, meleeExpected(s, unitId, e.id)) - meleeExpected(s, e.id, unitId).damage * pointsPerWound(s, unitId) * 0.5;
      best = Math.max(best, p * v);
    }
    score += best * (role === "melee" ? 1 : W.shooterCharge);
    if (best > 0 && !why) why = "amenaza con cargar";
    if (role === "melee") {
      // Acercarse aunque no llegue todavía
      const g = Math.min(...enemies.map((e) => groupGap(models, s.pieces.filter((p) => p.unit === e.id))));
      if (isFinite(g)) score += W.meleeClose * Math.max(0, 1 - g / 40);
    }
  }

  // Peligro: unidades enemigas de cuerpo a cuerpo que le pueden cargar el próximo turno
  let danger = 0;
  for (const e of enemies) {
    if (roleOf(s, e.id) !== "melee") continue;
    const em = s.pieces.filter((p) => p.unit === e.id);
    const reach = DATASHEETS[e.datasheet].profile.M + 8;
    const g = groupGap(models, em);
    if (g > reach) continue;
    const p = Math.min(1, p2D6(Math.max(2, Math.ceil(g - DATASHEETS[e.datasheet].profile.M - 1))) + 0.15);
    danger += p * meleeExpected(s, e.id, unitId).damage * pointsPerWound(s, unitId);
  }
  score -= danger * W.danger * (role === "melee" ? 0.3 : 1);

  // Disparos enemigos: los que la pueden alcanzar el próximo turno, contando la cobertura
  if (W.rangedDanger > 0) {
    let rd = 0;
    const sample = models.filter((_, i) => i % Math.ceil(models.length / 4) === 0);
    for (const e of enemies) {
      const em = s.pieces.filter((p) => p.unit === e.id);
      const ec = centroid(em);
      const eds = DATASHEETS[e.datasheet];
      const eDisc = { x: ec.x, z: ec.z, r: 0.6 };
      let seen = 0, covered = 0;
      for (const p of sample) {
        const sg = sight(eDisc, disc(p), s.terrain);
        if (sg !== "oculta") seen++;
        if (sg === "cobertura") covered++;
      }
      if (!seen) continue;
      const g = groupGap(models, em);
      let best = 0;
      for (const wid of eds.weapons) {
        const w = WEAPONS[wid];
        if (w.range === "CC" || g > reach(s, w) + eds.profile.M) continue;
        best = Math.max(best, expectedAttack(s, w, em.length, unitId, { cover: covered * 2 >= seen }).damage);
      }
      rd += best * (seen / sample.length);
    }
    score -= rd * pointsPerWound(s, unitId) * W.rangedDanger;
  }
  return { score, why: why || "se recoloca" };
}

/**
 * Reparto de objetivos al empezar la fase de movimiento (con las posiciones del principio de la
 * fase, para que no cambie mientras las unidades se mueven): cada objetivo que interesa, a la
 * unidad que llega antes y lo sujeta mejor; las de cuerpo a cuerpo prefieren quedar libres.
 */
export function assignObjectives(s: GameState, f: Faction): Map<string, string> {
  const out = new Map<string, string>();
  const objs = s.objectives ?? [];
  if (!objs.length || !s.mission) return out;
  const start = (p: Piece) => s.turnLog.origins[p.id] ?? [p.x, p.z];
  const units = heads(s, f).filter((u) => !u.shocked);
  const me = PLAYERS.indexOf(f) as 0 | 1;
  const capCount = Math.ceil(Math.max(...objs.map((o) => o.vp)) > 0 ? (MISSION_CAP(s) / Math.max(...objs.map((o) => o.vp))) : objs.length);
  const want = Math.min(objs.length, capCount + 1, Math.max(1, units.length - 1));
  const pairs: { u: string; o: string; cost: number }[] = [];
  for (const u of units) {
    const models = formationModels(s, u.id);
    const M = allowance(s, u.id, undefined);
    const role = roleOf(s, u.id);
    for (const o of objs) {
      const d = Math.min(...models.map((p) => { const [x, z] = start(p); return Math.hypot(x - o.x, z - o.z); })) - OBJECTIVE_RANGE;
      const eta = Math.max(0, d) / (M + 2);
      const enemyOc = objectiveStatus(s, o).oc[1 - me];
      const myOc = DATASHEETS[u.datasheet].profile.OC * models.length;
      let cost = eta - o.vp / 10 + (myOc <= enemyOc ? 1 : 0);
      if (role === "melee") cost += 1.2;
      if (role === "heavy") cost += eta > 0.5 ? 1.5 : -0.5;
      pairs.push({ u: u.id, o: o.id, cost });
    }
  }
  pairs.sort((a, b) => a.cost - b.cost || (a.u < b.u ? -1 : 1));
  const usedO = new Set<string>();
  for (const pr of pairs) {
    if (out.size >= want) break;
    if (out.has(pr.u) || usedO.has(pr.o) || pr.cost > 4) continue;
    out.set(pr.u, pr.o);
    usedO.add(pr.o);
  }
  return out;
}

const MISSION_CAP = (s: GameState) => {
  const m = s.mission;
  return m === "tomar" ? 15 : m === "corazon" ? 16 : 6;
};

function planMove(s: GameState, unitId: string, W: Weights, claimed: Map<string, number>, assigned: string | null = null): Plan {
  const f = s.units.find((x) => x.id === unitId)!.faction;
  const models = formationModels(s, unitId);
  const c = centroid(models);
  const role = roleOf(s, unitId);
  const max = allowance(s, unitId, undefined);
  const enemies = enemiesOf(s, f);

  // Trabada: retirarse si sale perdiendo; si no, se queda
  if (formation(s, unitId).some((id) => isEngaged(s, id))) {
    const foes = enemies.filter((e) => groupGap(models, s.pieces.filter((p) => p.unit === e.id)) <= 1.05);
    const theirs = foes.reduce((n, e) => n + meleeExpected(s, e.id, unitId).damage * pointsPerWound(s, unitId), 0);
    const ours = foes.reduce((n, e) => n + attackValue(s, e.id, meleeExpected(s, unitId, e.id)), 0);
    if (role !== "melee" && theirs > ours * 1.2 && foes.length) {
      const fc = centroid(foes.flatMap((e) => s.pieces.filter((p) => p.unit === e.id)));
      const vx = c.x - fc.x, vz = c.z - fc.z, len = Math.hypot(vx, vz) || 1;
      const fly = flies(s, unitId), d = max - 0.1 - (fly ? FLY_PENALTY : 0);
      return { dx: (vx / len) * d, dz: (vz / len) * d, kind: "retirarse", score: 0, why: fly ? "se retira volando" : "se retira", fly };
    }
    return { dx: 0, dz: 0, kind: "normal", score: 0, why: "sigue en combate" };
  }

  const targets: { x: number; z: number; keep: number }[] = [];
  for (const o of s.objectives ?? []) targets.push({ x: o.x, z: o.z, keep: 0 });
  for (const e of enemies) {
    const ec = centroid(s.pieces.filter((p) => p.unit === e.id));
    targets.push({ x: ec.x, z: ec.z, keep: role === "melee" ? 1.3 : 16 });
  }
  const cands: Plan[] = [{ dx: 0, dz: 0, kind: "normal", score: 0, why: "" }];
  const canAdvance = (role === "melee") || role === "shooter";
  for (const t of targets) {
    const vx = t.x - c.x, vz = t.z - c.z, len = Math.hypot(vx, vz);
    if (len < 0.3) continue;
    for (const kind of canAdvance ? ["normal", "avanzar"] as const : ["normal"] as const) for (const fly of flies(s, unitId) ? [false, true] : [false]) {
      const lim = (kind === "avanzar" ? max + 3 : max - 0.05) - (fly ? FLY_PENALTY : 0);
      // Hasta el destino (menos la distancia que quiere guardar), sin pasarse de lo que mueve
      const want = t.keep > 0 ? Math.max(0, len - t.keep - 1.5) : len;
      for (const frac of [1, 0.5]) {
        const d = Math.min(want * frac, lim);
        if (d < 0.3) continue;
        const ux = vx / len, uz = vz / len;
        cands.push({ dx: ux * d, dz: uz * d, kind, score: 0, why: "", fly });
        if (fly) continue;
        // Si el camino recto choca con escenografía sólida o con enemigos, prueba a rodear (#49, #87)
        const mv = { kind };
        if (models.some((p) => crossesEnemy(s, p, p.x + ux * d, p.z + uz * d, mv))) {
          for (const ang of [0.5, -0.5, 1, -1]) {
            const c = Math.cos(ang), sn = Math.sin(ang);
            cands.push({ dx: (ux * c - uz * sn) * d, dz: (ux * sn + uz * c) * d, kind, score: 0, why: "" });
          }
        }
        if (models.some((p) => crossesSolid(s.terrain, p.x, p.z, p.x + ux * d, p.z + uz * d, BASE_RADIUS[p.model]))) {
          for (const ang of [0.6, -0.6, 1.1, -1.1]) {
            const c = Math.cos(ang), sn = Math.sin(ang);
            cands.push({ dx: (ux * c - uz * sn) * d, dz: (ux * sn + uz * c) * d, kind, score: 0, why: "" });
          }
          if (frac === 1) cands.push(...detours(s, models, c, t.x, t.z, lim, want, kind));
        }
      }
    }
  }
  // Alejarse del enemigo de cuerpo a cuerpo más cercano
  const threat = enemies.filter((e) => roleOf(s, e.id) === "melee")
    .map((e) => ({ e, g: groupGap(models, s.pieces.filter((p) => p.unit === e.id)) })).sort((a, b) => a.g - b.g)[0];
  if (threat && role !== "melee") {
    const ec = centroid(s.pieces.filter((p) => p.unit === threat.e.id));
    const vx = c.x - ec.x, vz = c.z - ec.z, len = Math.hypot(vx, vz) || 1;
    cands.push({ dx: (vx / len) * (max - 0.05), dz: (vz / len) * (max - 0.05), kind: "normal", score: 0, why: "" });
  }
  let best: Plan | null = null;
  for (const cnd of cands) {
    // Que la formación no se salga de la mesa
    const still = cnd.dx === 0 && cnd.dz === 0;                   // quedarse quieta siempre vale
    if (!still && models.some((p) => Math.abs(p.x + cnd.dx) > BOARD.w / 2 - BASE_RADIUS[p.model] + 0.01 || Math.abs(p.z + cnd.dz) > BOARD.d / 2 - BASE_RADIUS[p.model] + 0.01)) continue;
    // Ni atravesar contenedores, muros ni búnker (#49), tampoco en los rodeos (#87), ni enemigos
    if (!still && !pathClear(s, models, cnd)) continue;
    const r = scorePosition(s, unitId, cnd.dx, cnd.dz, cnd.kind, W, claimed, assigned);
    let sc = r.score * jitter(s, W, `${unitId}|${cnd.dx.toFixed(1)}|${cnd.dz.toFixed(1)}|${cnd.kind}`);
    if (cnd.dx === 0 && cnd.dz === 0) sc += 0.5;                  // a igualdad, no moverse
    if (cnd.kind === "avanzar") sc -= 2;
    if (cnd.fly) sc -= 0.3;                                       // a igualdad, sin volar
    if (cnd.fly) r.why = `${r.why} · volando`;
    if (!best || sc > best.score) best = { ...cnd, score: sc, why: r.why };
  }
  return best!;
}

function moveStep(bus: CommandBus, W: Weights): boolean {
  // Primero, lo que llega desde la reserva (#56)
  const arrived = arriveStep(bus, true);
  if (arrived) { lastActor = arrived; lastAction = `${nameOf(bus.state, arrived)} llega desde la reserva`; return true; }
  // Transportes (11.ª): tras mover el transporte, los de dentro bajan (desembarco rápido) hacia su meta
  const off = disembarkStep(bus);
  if (off) { lastActor = off; lastAction = `${nameOf(bus.state, off)} desembarca`; return true; }
  const s = bus.state;
  const f = mine(s);
  // Los transportes con alguien dentro mueven primero (así los de dentro bajan en esta misma fase)
  const todo = heads(s, f).filter((u) => !s.turnLog.moves[u.id])
    .sort((a, b) => (passengers(s, b.id).length ? 1 : 0) - (passengers(s, a.id).length ? 1 : 0));
  if (!todo.length) return false;
  // Objetivos que ya cubren las unidades que han movido este turno
  const claimed = new Map<string, number>();
  const u = todo[0];
  const plan = planMove(s, u.id, W, claimed, W.assign ? assignObjectives(s, f).get(u.id) ?? null : null);
  // Un transporte cargado no avanza (si avanza, este turno no baja nadie)
  if (passengers(s, u.id).length && plan.kind === "avanzar") plan.kind = "normal";
  bus.dispatch({ type: "declareMove", unit: u.id, kind: plan.kind, fly: plan.fly });
  const verb = plan.kind === "avanzar" ? "avanza" : plan.kind === "retirarse" ? "se retira" : "mueve";
  lastActor = u.id;
  lastAction = plan.dx === 0 && plan.dz === 0 ? `${nameOf(s, u.id)} se queda (${plan.why})` : `${nameOf(s, u.id)} ${verb} (${plan.why})`;
  if (plan.dx === 0 && plan.dz === 0) return true;
  const s2 = bus.state;
  const move = s2.turnLog.moves[u.id];
  const max = allowance(s2, u.id, move);
  const len = Math.hypot(plan.dx, plan.dz);
  const k = Math.min(1, (max - 0.05) / len);
  const moves: PieceMove[] = formationModels(s2, u.id).map((p) => ({ id: p.id, x: p.x + plan.dx * k, z: p.z + plan.dz * k }));
  if (plan.via) {
    // Rodeo (#87): primero a la esquina y, desde ahí, al destino
    const legA = formationModels(s2, u.id).map((p) => ({ id: p.id, x: p.x + plan.via!.dx, z: p.z + plan.via!.dz }));
    const ra = checkMove(s2, u.id, legA, move);
    if (ra.moves.length) bus.dispatch({ type: "moveMany", moves: ra.moves });
    const s3 = bus.state;
    const legB = formationModels(s3, u.id).map((p) => ({ id: p.id, x: p.x + (plan.dx - plan.via!.dx), z: p.z + (plan.dz - plan.via!.dz) }));
    const rb = checkMove(s3, u.id, legB, s3.turnLog.moves[u.id]);
    if (rb.moves.length) bus.dispatch({ type: "moveMany", moves: rb.moves });
    return true;
  }
  const r = checkMove(s2, u.id, moves, move);
  if (r.moves.length) bus.dispatch({ type: "moveMany", moves: r.moves });
  return true;
}

/**
 * Desembarco de la IA: si un transporte suyo ya ha movido (normal), baja a los de dentro hacia el
 * objetivo más cercano que no sea suyo (o hacia el enemigo más cercano). Devuelve la unidad que baja.
 */
function disembarkStep(bus: CommandBus): string | null {
  const s = bus.state, f = mine(s);
  for (const t of s.units.filter((u) => u.faction === f && alive(s, u.id) && passengers(s, u.id).length)) {
    for (const p of passengers(s, t.id)) {
      const { mode } = disembarkMode(s, p);
      if (mode !== "rapido") continue;
      const tp = s.pieces.find((q) => q.unit === t.id)!;
      const enemies = s.pieces.filter((q) => q.faction !== f);
      const goals = (s.objectives ?? []).map((o) => ({ x: o.x, z: o.z }));
      const goalOf = (x: number, z: number) => Math.min(...(goals.length ? goals : enemies).map((g) => Math.hypot(g.x - x, g.z - z)), 999);
      let best: { x: number; z: number; v: number } | null = null;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        for (const d of [BASE_RADIUS[tp.model] + 2, BASE_RADIUS[tp.model] + 3.2]) {
          const x = tp.x + Math.sin(ang) * d, z = tp.z + Math.cos(ang) * d;
          if (!disembarkPlacement(s, p, x, z, mode)) continue;
          const v = goalOf(x, z);
          if (!best || v < best.v) best = { x, z, v };
        }
      }
      if (!best) continue;
      bus.dispatch({ type: "disembark", unit: p, x: best.x, z: best.z });
      if (!bus.state.units.find((u) => u.id === p)!.embarkedIn) return p;
    }
  }
  return null;
}

// --- Disparo ------------------------------------------------------------------

interface ShotPick { unit: string; weapon: string; target: string; value: number }

function bestShots(s: GameState, f: Faction, W?: Weights): ShotPick[] {
  const out: ShotPick[] = [];
  for (const u of s.units.filter((x) => x.faction === f && alive(s, x.id))) {
    const o = shootingOptions(s, u.id);
    if (o.blocked) continue;
    const stationary = heavyStill(s, u.id);
    for (const w of o.weapons) {
      if (w.blocked || w.fired) continue;
      for (const t of w.targets) {
        if (t.blocked) continue;
        const e = expectedAttack(s, w.weapon, t.attackers.length, t.unit, {
          distance: t.distance, stationary, cover: t.cover, rerollHitOnes: underCommand(s, u.id), rerollWoundOnes: !!u.veteran,
          woundMod: 0,
        });
        out.push({ unit: u.id, weapon: w.weapon.id, target: t.unit, value: (attackValue(s, t.unit, e) + 0.01) * (W ? jitter(s, W, `${u.id}|${w.weapon.id}|${t.unit}`) : 1) });
      }
    }
  }
  return out.sort((a, b) => b.value - a.value);
}

function shootStep(bus: CommandBus, W: Weights): boolean {
  const s = bus.state;
  const f = mine(s);
  // Poderes psíquicos (#78): siempre que haya a quién (el riesgo de peligros es 1 entre 18)
  for (const u of s.units.filter((x) => x.faction === f && alive(s, x.id) && isPsyker(s, x.id))) {
    if (psychicBlocked(s, u.id)) continue;
    const power = powerOf(s, u.id);
    let best: { t: string; v: number } | null = null;
    for (const t of psychicTargets(s, u.id)) {
      const v = attackValue(s, t, expectedAttack(s, power, 1, t, { mortal: true }));
      if (!best || v > best.v) best = { t, v };
    }
    if (best) {
      bus.dispatch({ type: "psychic", unit: u.id, target: best.t });
      lastActor = u.id;
      lastAction = `${nameOf(s, u.id)} usa ${power.name} contra ${nameOf(s, best.t)}`;
      return true;
    }
  }
  // Granadas (#52) con la unidad que más daño haga, si compensa
  if (W.strats && s.cp[s.active] > W.cpReserve && !(s.turnLog.strats ?? []).some((x) => x.id === "granadas")) {
    let best: { u: string; t: string; v: number } | null = null;
    for (const u of s.units.filter((x) => x.faction === f && alive(s, x.id))) {
      if (stratBlocked(s, "granadas", u.id)) continue;
      for (const t of grenadeTargets(s, u.id)) {
        const v = attackValue(s, t, expectedAttack(s, WEAPONS.granadas, 1, t, { mortal: true }));
        if (!best || v > best.v) best = { u: u.id, t, v };
      }
    }
    if (best && best.v >= 10) {
      bus.dispatch({ type: "stratagem", id: "granadas", unit: best.u, target: best.t });
      lastActor = best.u;
      lastAction = `${nameOf(s, best.u)} lanza granadas a ${nameOf(s, best.t)}`;
      return true;
    }
  }
  // Acciones de la 11.ª (misión primaria): las unidades que valen más haciendo la acción que disparando
  {
    const all = bestShots(s, f, W);
    const did = aiAction(bus, (id) => {
      const best = new Map<string, number>();                     // lo mejor de cada arma de la formación
      for (const x of all) if (formation(s, id).includes(x.unit)) best.set(`${x.unit}|${x.weapon}`, Math.max(best.get(`${x.unit}|${x.weapon}`) ?? 0, x.value));
      return [...best.values()].reduce((n, v) => n + v, 0);
    });
    if (did !== null) { lastAction = `Acción: ${did}`; return true; }
  }
  const picks = bestShots(s, f, W);
  // Sembrar minas (11.ª): los Biovores sin nada a lo que disparar siembran (la colocación la hace aiIngress)
  for (const u of s.units.filter((x) => x.faction === f && !seedBlocked(s, x.id))) {
    if (picks.some((p) => p.unit === u.id)) continue;
    bus.dispatch({ type: "seedMines", unit: u.id });
    if (bus.state.pendingIngress) { aiIngress(bus); lastActor = u.id; lastAction = `${nameOf(s, u.id)} siembra minas`; return true; }
  }
  // Enjambre alado (11.ª): las Gargoyles que ya han disparado se acercan 6" al objetivo más cercano que no controlan
  if (!picks.length) for (const u of s.units.filter((x) => x.faction === f && !wingedBlocked(s, x.id))) {
    const ms = unitModels(s, u.id);
    const cx = ms.reduce((a, p) => a + p.x, 0) / ms.length, cz = ms.reduce((a, p) => a + p.z, 0) / ms.length;
    const me = PLAYERS.indexOf(f) as 0 | 1;
    const goal = (s.objectives ?? []).filter((o) => objectiveStatus(s, o).holder !== me)
      .sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))[0];
    if (!goal || Math.hypot(goal.x - cx, goal.z - cz) < 3) continue;
    bus.dispatch({ type: "winged", unit: u.id });
    const len = Math.hypot(goal.x - cx, goal.z - cz), k = Math.min(5.8, len - 2) / len;
    const r = checkMove(bus.state, u.id, ms.map((p) => ({ id: p.id, x: p.x + (goal.x - cx) * k, z: p.z + (goal.z - cz) * k })), { kind: "normal" });
    if (r.moves.length) bus.dispatch({ type: "moveMany", moves: r.moves });
    lastActor = u.id; lastAction = `${nameOf(s, u.id)}: Enjambre alado hacia un objetivo`;
    return true;
  }
  if (!picks.length) return false;
  const pick = picks[0];
  // Tormenta de devastación (Gladius): la unidad que más dispara, contra un objetivo en cobertura
  if (W.strats && f === "legion" && s.cp[s.active] > W.cpReserve + 1 && !stratBlocked(s, "tormenta", pick.unit)) {
    const total = picks.filter((p) => p.unit === pick.unit).reduce((n, p) => Math.max(n, p.value), 0);
    const covered = shootingOptions(s, pick.unit).weapons.some((w) => w.targets.some((t) => t.unit === pick.target && t.cover));
    if (total >= 30 && covered) { bus.dispatch({ type: "stratagem", id: "tormenta", unit: pick.unit }); lastAction = `Estratagema Tormenta de devastación en ${nameOf(s, pick.unit)}`; return true; }
  }
  bus.dispatch({ type: "shoot", unit: pick.unit, weapon: pick.weapon, target: pick.target });
  lastActor = pick.unit;
  lastAction = `${nameOf(s, pick.unit)} dispara ${WEAPONS[pick.weapon].name} a ${nameOf(s, pick.target)}`;
  return true;
}

// --- Carga ---------------------------------------------------------------------

/** Lo que se pierde si la unidad deja un objetivo que sin ella ya no se controla (y el enemigo no está en él). */
function leavingPenalty(s: GameState, unitId: string, targetId: string): number {
  const f = s.units.find((x) => x.id === unitId)!.faction;
  const me = PLAYERS.indexOf(f) as 0 | 1;
  const ex = new Set(formation(s, unitId));
  const tModels = s.pieces.filter((p) => p.unit === targetId);
  let pen = 0;
  for (const o of s.objectives ?? []) {
    const st = objectiveStatus(s, o);
    if (st.holder !== me) continue;
    const without = objectiveStatus({ ...s, pieces: s.pieces.filter((p) => !p.unit || !ex.has(p.unit)) }, o);
    if (without.holder === me) continue;
    const marker = { x: o.x, z: o.z, r: OBJECTIVE_RADIUS };
    if (tModels.some((p) => gap(disc(p), marker) <= OBJECTIVE_RANGE + 2)) continue;   // el objetivo está en el mismo sitio
    pen += o.vp * 10;
  }
  return pen;
}

function chargeStep(bus: CommandBus, W: Weights): boolean {
  const s = bus.state;
  const f = mine(s);
  let best: { unit: string; target: string; net: number; p: number } | null = null;
  for (const u of heads(s, f)) {
    if (roleOf(s, u.id) === "heavy" || formation(s, u.id).some((id) => roleOf(s, id) === "heavy")) continue;
    const o = chargeOptions(s, u.id);
    if (o.blocked || o.done) continue;
    for (const t of o.targets) {
      if (t.blocked) continue;
      let p = p2D6(t.need);
      const impetu = W.strats && !stratBlocked(s, "repeticion", u.id) && s.cp[s.active] > W.cpReserve;
      const pi = impetu ? 1 - (1 - p) * (1 - p) : p;
      const gain = formation(s, u.id).reduce((n, id) => n + attackValue(s, t.unit, meleeExpected(s, id, t.unit)), 0);
      const loss = meleeExpected(s, t.unit, u.id).damage * pointsPerWound(s, u.id) * 0.6;
      const shooterPenalty = (roleOf(s, u.id) === "shooter" ? unitCost(s, u.id) * 0.08 : 0) + leavingPenalty(s, u.id, t.unit) * W.holdPenalty;
      p = pi;
      const net = (p * (gain - loss) - shooterPenalty) * jitter(s, W, `${u.id}|${t.unit}`);
      if (p < W.minP || net < W.minCharge) continue;
      if (!best || net > best.net) best = { unit: u.id, target: t.unit, net, p };
    }
  }
  if (!best) return false;
  if (W.strats && p2D6(chargeOptions(s, best.unit).targets.find((x) => x.unit === best!.target)!.need) < 0.75
    && !stratBlocked(s, "repeticion", best.unit) && s.cp[s.active] > W.cpReserve && best.net > 20) {
    bus.dispatch({ type: "stratagem", id: "repeticion", unit: best.unit });
  }
  bus.dispatch({ type: "charge", unit: best.unit, target: best.target });
  const rec = bus.state.turnLog.charges?.[best.unit];
  // Impacto aplastante (11.ª): el monstruo o vehículo que llega
  if (rec?.success && W.strats && bus.state.cp[bus.state.active] > W.cpReserve && !stratBlocked(bus.state, "impacto", best.unit))
    bus.dispatch({ type: "stratagem", id: "impacto", unit: best.unit });
  lastActor = best.unit;
  lastAction = `${nameOf(s, best.unit)} carga a ${nameOf(s, best.target)}${rec ? `: 2D6 = ${rec.roll} (necesita ${rec.need}) — ${rec.success ? "¡llega!" : "no llega"}` : ""}`;
  return true;
}

// --- Combate -------------------------------------------------------------------

/** Combate con una unidad del bando `f` (la mejor que pueda). Devuelve false si no queda ninguna. */
export function fightStep(bus: CommandBus, f: Faction, level: AiLevel = "normal"): boolean {
  const s = bus.state;
  let best: { unit: string; target: string; value: number } | null = null;
  for (const u of s.units.filter((x) => x.faction === f && alive(s, x.id))) {
    const o = fightOptions(s, u.id);
    if (o.blocked) continue;
    for (const t of o.targets) {
      const v = attackValue(s, t.unit, meleeExpected(s, u.id, t.unit, 0.9)) + 0.01;
      if (!best || v > best.value) best = { unit: u.id, target: t.unit, value: v };
    }
  }
  if (!best) return false;
  const W = level === "facil" ? null : WEIGHTS[level];
  // Oleada adrenal (Enjambre, 2 PM) / Poder de los ángeles (Legión, si ha cargado) o Desafío épico
  if (W && W.strats && s.cp[PLAYERS.indexOf(f)] > W.cpReserve && best.value >= 20) {
    const charged = !!s.turnLog.charges?.[best.unit]?.success;
    if (f === "swarm" && s.cp[1] >= 2 + W.cpReserve && best.value >= 35 && !stratBlocked(s, "oleadaAdrenal", best.unit))
      bus.dispatch({ type: "stratagem", id: "oleadaAdrenal", unit: best.unit });
    else if (f === "legion" && charged && !stratBlocked(s, "poderAngeles", best.unit))
      bus.dispatch({ type: "stratagem", id: "poderAngeles", unit: best.unit });
    else if (DATASHEETS[s.units.find((u) => u.id === best!.target)!.datasheet].character && !stratBlocked(s, "desafio", best.unit))
      bus.dispatch({ type: "stratagem", id: "desafio", unit: best.unit });
  }

  bus.dispatch({ type: "fight", unit: best.unit, target: best.target });
  lastActor = best.unit;
  lastAction = `${nameOf(s, best.unit)} combate contra ${nameOf(s, best.target)}`;
  return true;
}

/** ¿Le quedan unidades por combatir a este bando? */
export function canFight(s: GameState, f: Faction): boolean {
  return s.units.some((u) => u.faction === f && alive(s, u.id) && !fightOptions(s, u.id).blocked);
}

// --- Mando ---------------------------------------------------------------------

function commandStep(bus: CommandBus, W: Weights): boolean {
  const s = bus.state;
  // Objetivos secundarios (#98): descarta una orden imposible y gana 1 PM
  const drop = pickDiscard(s);
  if (drop && !discardBlocked(s, drop)) { bus.dispatch({ type: "discardSecondary", id: drop }); lastAction = `Descarta la orden ${SECONDARIES[drop].name} (+1 PM)`; return true; }
  // Enjambre sin fin (Flota de invasión): una Multitud sin fin que haya perdido al menos 4
  if (W.strats && s.cp[s.active] > W.cpReserve && !(s.turnLog.strats ?? []).some((x) => x.id === "enjambreSinFin")) {
    const g = s.units.find((u) => u.faction === mine(s) && !stratBlocked(s, "enjambreSinFin", u.id)
      && u.startingModels - s.pieces.filter((p) => p.unit === u.id).length >= 4);
    if (g) { bus.dispatch({ type: "stratagem", id: "enjambreSinFin", unit: g.id }); lastAction = `Enjambre sin fin: vuelven miniaturas a ${nameOf(s, g.id)}`; return true; }
  }
  // Sombra en la disformidad: el Enjambre la desata en su mando de la ronda 2 (o después)
  if (mine(s) === "swarm" && s.turn >= SHADOW_ROUND && !shadowBlocked(s)) {
    bus.dispatch({ type: "shadow" });
    lastAction = "Sombra en la disformidad: la Legión chequea moral";
    if (bus.state.shadowUsed) return true;
  }
  // Muerte desde abajo: los Raveners heridos, sin enemigos a 12" ni objetivo cerca, vuelven a la reserva (rondas 1–4)
  for (const u of s.units.filter((x) => x.faction === mine(s) && !x.burrow && !burrowBlocked(s, x.id) && s.turn <= 4)) {
    const ms = unitModels(s, u.id);
    const foes = s.pieces.filter((p) => p.faction !== u.faction && p.unit);
    const close = foes.some((f) => ms.some((p) => Math.hypot(p.x - f.x, p.z - f.z) <= 12));
    const hurt = ms.length < u.startingModels || ms.some((p) => p.damage);
    if (hurt && !close && !objectiveInRange(s, u.id)) { bus.dispatch({ type: "burrow", unit: u.id, on: true }); lastAction = `Muerte desde abajo: ${nameOf(s, u.id)} volverá a la reserva`; return true; }
  }
  // Perspicacia estratégica: el capitán toma para su unidad otra doctrina que la del ejército
  const cap = s.units.find((u) => u.faction === mine(s) && !acumenBlocked(s, u.id) && !s.unitDoctrines?.[u.id]);
  if (cap) {
    const d = formation(s, cap.id).some((id) => isEngaged(s, id)) ? "tactica" : s.doctrine !== "asalto" ? "asalto" : "devastador";
    bus.dispatch({ type: "unitDoctrine", unit: cap.id, doctrine: d });
    lastAction = `Perspicacia estratégica: ${d} para ${nameOf(s, cap.id)}`;
    if (bus.state.unitDoctrines?.[cap.id]) return true;
  }
  // Valor demente (una vez por partida): la unidad desmoralizada que más vale
  const shocked = s.units.filter((u) => u.faction === mine(s) && u.shocked && alive(s, u.id) && !stratBlocked(s, "valor", u.id))
    .sort((a, b) => unitCost(s, b.id) - unitCost(s, a.id));
  if (!shocked.length || s.cp[s.active] <= W.cpReserve || unitCost(s, shocked[0].id) < 120) return false;
  bus.dispatch({ type: "stratagem", id: "valor", unit: shocked[0].id });
  lastAction = `Estratagema Valor demente en ${nameOf(s, shocked[0].id)}`;
  return true;
}

// --- Fuego defensivo (#50) ------------------------------------------------------

/**
 * Ventana de reacción (11.ª): qué hace la IA del jugador que no juega. Fácil nunca usa
 * estratagemas; Normal y Difícil, si compensa y le sobran PM.
 */
export function aiReactionChoice(s: GameState, level: AiLevel): ReactionOption | undefined {
  const r = s.reaction;
  if (!r || level === "facil" || !WEIGHTS[level].strats || s.cp[r.player] <= WEIGHTS[level].cpReserve) return undefined;
  let best: { o: ReactionOption; v: number } | undefined;
  for (const o of reactionOptions(s, r.kind, r.player)) {
    let v = 0;
    if (o.id === "fuegoDefensivo") {
      const ds = DATASHEETS[s.units.find((u) => u.id === o.unit)!.datasheet];
      const ws = new Map<string, number>();
      for (const p of unitModels(s, o.unit)) for (const w of pieceWeaponIds(ds, p)) if (WEAPONS[w].range !== "CC") ws.set(w, (ws.get(w) ?? 0) + 1);
      for (const [w, n] of ws) v += attackValue(s, o.target!, expectedAttack(s, WEAPONS[w], n, o.target!, { onlySixes: true }));
    } else if (o.id === "humo") v = unitCost(s, o.unit) / 15;
    else if (o.id === "intervencion") v = 12;
    else if (o.id === "tacticas") v = s.units.find((u) => u.id === o.target)?.faction === "swarm" ? 7 : 4;   // apartarse de quien quiere cargar
    else if (o.id === "llegadaRapida") v = bestArrival(s, o.unit, true) ? 7 : 0;                             // un turno entero más en la mesa
    else if (r.kind === "objetivo") {
      // Lo que haría el ataque en espera: cuanto más daño, más compensa
      const kills = pendingKills(s);
      const cost = unitCost(s, o.unit) / Math.max(1, unitModels(s, o.unit).length);
      if (o.id === "blindaje") v = kills * cost / 25;
      else if (o.id === "regeneracion") v = kills * cost / (inSynapse(s, o.unit) ? 18 : 30);
      else v = kills >= 2 ? kills * cost / 20 : 0;              // Muerte digna / Frenesí mortal
    }
    if (!best || v > best.v) best = { o, v };
  }
  return best && best.v >= 6 ? best.o : undefined;
}

/** Miniaturas que mataría (de media) el ataque que espera en la ventana «objetivo». */
function pendingKills(s: GameState): number {
  const r = s.reaction, c = r?.pending;
  if (!r || !c || !r.target) return 0;
  const steps = c.type === "fight" ? fightSteps(s, c.unit, c.target).steps
    : c.type === "shoot" || c.type === "shootAll" ? shootSteps(s, c.unit, c.target, c.type === "shoot" ? [c.weapon] : c.weapons) : [];
  return steps.reduce((n: number, st: { weapon: Weapon; attackers: Piece[] }) => n + expectedAttack(s, st.weapon, st.attackers.length, attackTarget(s, r.target!)).kills, 0);
}

/** Si hay una ventana de reacción abierta, decide su jugador (la IA de nivel `level`). */
export function aiReact(bus: CommandBus, level: AiLevel) {
  if (!bus.state.reaction) return;
  const o = aiReactionChoice(bus.state, level);
  bus.dispatch(o ? { type: "react", id: o.id, unit: o.unit, target: o.target } : { type: "react" });
  aiIngress(bus);
}

/** Llegada rápida pendiente de la IA: la coloca en el mejor sitio (o renuncia y recupera el PM). */
export function aiIngress(bus: CommandBus) {
  const u = bus.state.pendingIngress?.unit;
  if (!u) return;
  const at = bestArrival(bus.state, u, true);
  bus.dispatch(at ? { type: "arrive", unit: u, x: at.x, z: at.z } : { type: "cancelIngress" });
}

// --- Entrada -------------------------------------------------------------------

/**
 * Una acción de la IA para el jugador activo en la fase en curso. Devuelve false cuando ya no
 * le queda nada que hacer en la fase (entonces toca pasar a la siguiente). En combate solo
 * juega las unidades del bando activo: para las del otro, `fightStep`.
 */
export function aiStep(bus: CommandBus, level: AiLevel): boolean {
  const s = bus.state;
  if (!s.rulesMode || s.gameOver || level === "facil" || (s.pendingCharge || s.reaction)) return false;
  const W = WEIGHTS[level];
  switch (s.phase) {
    case "mando": return commandStep(bus, W);
    case "movimiento": return moveStep(bus, W);
    case "disparo": return shootStep(bus, W);
    case "carga": return chargeStep(bus, W);
    case "combate": return fightStep(bus, mine(s), level);
    default: return false;
  }
}

/**
 * Juega la fase entera por el jugador activo (y los combates de los dos bandos, alternando)
 * y pasa a la siguiente. Para partidas IA contra IA y para el botón IA.
 */
export function aiPlayPhase(bus: CommandBus, level: AiLevel, other: AiLevel = level, opts: { humanDefends?: boolean } = {}) {
  const s = bus.state;
  if (!s.rulesMode || s.gameOver) return;
  setReactHook(opts.humanDefends ? () => {} : (b) => aiReact(b, other));
  const reactAfter = () => { for (let guard = 0; guard < 4 && bus.state.reaction && !opts.humanDefends; guard++) aiReact(bus, other); };
  // Ventana «objetivo» en mitad de la fase: decide la IA del que es atacado (si no es un jugador)
  const midReact = (): boolean => {
    const r = bus.state.reaction;
    if (!r) return true;
    if (opts.humanDefends && r.player !== bus.state.active) return false;   // espera al jugador
    aiReact(bus, r.player === bus.state.active ? level : other);
    return true;
  };
  if (level === "facil" && s.phase !== "combate") { simplePhase(bus); reactAfter(); return; }
  if (s.phase === "combate") {
    const act = mine(s), opp: Faction = act === "legion" ? "swarm" : "legion";
    let side: Faction = opp;
    for (let guard = 0; guard < 60; guard++) {
      if (!midReact()) return;
      if (!canFight(bus.state, act) && !canFight(bus.state, opp)) break;
      const lvl = side === act ? level : other;
      if (!fightStep(bus, side, lvl)) { if (!midReact()) return; fightStep(bus, side === act ? opp : act, side === act ? other : level); }
      side = side === act ? opp : act;
    }
    if (!midReact()) return;
  } else {
    for (let guard = 0; guard < 200; guard++) {
      if (!midReact()) return;
      if (!aiStep(bus, level)) { if (bus.state.reaction) continue; break; }
    }
  }
  bus.dispatch({ type: "nextPhase" });
  reactAfter();   // ventanas de reacción del rival al pasar de fase (11.ª)
}
