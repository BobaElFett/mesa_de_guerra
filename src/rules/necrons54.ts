import { BASE_RADIUS, GameState, Piece, factionAt } from "../core/state";
import { rollDice } from "../core/rng";
import { DATASHEETS, UnitAbility, Weapon } from "./datasheets";
import { formation } from "./leaders";
import { ENGAGEMENT } from "./geometry";
import { note, unitName } from "./history";
import { objectiveInRange } from "./missions";
import { unitModels } from "./movement";
import { respawn } from "./special";

// Necrones (fase 54): la regla de ejército (Protocolos de reanimación) y las habilidades sencillas de
// sus hojas. Las que piden decisiones (Orbe, Rayo vivo, Plasmacito…) llegan en la fase siguiente.

const sheet = (s: GameState, unitId: string) => DATASHEETS[s.units.find((u) => u.id === unitId)!.datasheet];
const has = (s: GameState, unitId: string, a: UnitAbility) => !!s.units.find((u) => u.id === unitId) && sheet(s, unitId).abilities.includes(a);
/** ¿Algún personaje con esta habilidad lidera (o acompaña) la unidad? */
const ledWith = (s: GameState, unitId: string, a: UnitAbility) => {
  const f = formation(s, unitId);
  return f.length > 1 && f.some((id) => sheet(s, id).character && sheet(s, id).abilities.includes(a));
};

/**
 * Cura `n` heridas a la unidad (11.ª, Protocolos de reanimación): primero las miniaturas heridas; con lo
 * que sobre vuelven las caídas (cada una cuesta 1 y vuelve con 1 herida, que se sigue curando).
 * Devuelve lo curado y las miniaturas de vuelta. Muta `s`.
 */
export function reanimateUnit(s: GameState, unitId: string, n: number): { healed: number; back: number } {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || !unitModels(s, unitId).length || n <= 0) return { healed: 0, back: 0 };
  const ds = DATASHEETS[u.datasheet], W = ds.profile.W;
  let left = n, healed = 0, back = 0;
  for (const p of unitModels(s, unitId).filter((q) => q.damage).sort((a, b) => (b.damage ?? 0) - (a.damage ?? 0))) {
    const h = Math.min(p.damage!, left);
    p.damage! -= h; left -= h; healed += h;
    if (!left) break;
  }
  const missing = (u.startingModels ?? 0) - unitModels(s, unitId).length;
  while (left > 0 && back < missing) {
    const before = new Set(s.pieces.map((p) => p.id));
    if (!respawn(s, unitId, 1)) break;
    const fresh = s.pieces.find((p) => p.unit === unitId && !before.has(p.id))!;
    left--; back++;
    const h = Math.min(W - 1, left);
    fresh.damage = W - 1 - h; left -= h;
  }
  return { healed, back };
}

/** Si la unidad tiene heridas que curar o miniaturas caídas. */
const hurt = (s: GameState, unitId: string) => {
  const u = s.units.find((x) => x.id === unitId);
  return !!u && unitModels(s, unitId).length > 0 && (unitModels(s, unitId).some((p) => p.damage) || unitModels(s, unitId).length < (u.startingModels ?? 0));
};

/** Activa los Protocolos de reanimación de una unidad: D3 (Su número es legión: repite un 1). */
export function activateReanimation(s: GameState, unitId: string, why = "Protocolos de reanimación", bonus = 0) {
  if (!has(s, unitId, "reanimacion") || !hurt(s, unitId)) return;
  let [[d], rng] = rollDice(s.rng, 1, 3);
  s.rng = rng;
  let rerolled = false;
  if (d === 1 && has(s, unitId, "legion")) { [[d], rng] = rollDice(s.rng, 1, 3); s.rng = rng; rerolled = true; }
  const { healed, back } = reanimateUnit(s, unitId, d + bonus);
  if (healed || back) {
    const parts = [healed ? `${healed} herida${healed === 1 ? "" : "s"} curada${healed === 1 ? "" : "s"}` : "", back ? `${back} miniatura${back === 1 ? "" : "s"} de vuelta` : ""].filter(Boolean);
    note(s, "turno", `${unitName(s, unitId)}: ${why} (D3${bonus ? `+${bonus}` : ""} = ${d + bonus}${rerolled ? ", repetida por Su número es legión" : ""}): ${parts.join(", ")}`);
  }
}

/** Al acabar tu fase de mando: cada unidad con Protocolos de reanimación los activa. */
export function reanimationProtocols(s: GameState) {
  const f = factionAt(s, s.active);
  for (const u of s.units) if (u.faction === f && !u.reserve) activateReanimation(s, u.id);
}

/**
 * Technomancer (11.ª): al acabar tu movimiento, una miniatura necrona a 6" o menos recupera hasta D3
 * heridas (cada miniatura, una vez por turno). Elige la más herida (las de su unidad antes).
 */
export function technomancerRepair(s: GameState) {
  const f = factionAt(s, s.active);
  const done = new Set<string>();
  for (const u of s.units) {
    if (u.faction !== f || !has(s, u.id, "tecnomante")) continue;
    const me = unitModels(s, u.id)[0];
    if (!me) continue;
    const near = (p: Piece) => Math.hypot(p.x - me.x, p.z - me.z) - BASE_RADIUS[p.model] - BASE_RADIUS[me.model] <= 6 + 1e-6;
    const mine = new Set(formation(s, u.id));
    const pick = s.pieces.filter((p) => p.faction === f && p.unit && p.damage && !done.has(p.id) && near(p))
      .sort((a, b) => Number(mine.has(b.unit!)) - Number(mine.has(a.unit!)) || (b.damage ?? 0) - (a.damage ?? 0))[0];
    if (!pick) continue;
    const [[d], rng] = rollDice(s.rng, 1, 3);
    s.rng = rng;
    const h = Math.min(pick.damage!, d);
    pick.damage! -= h;
    done.add(pick.id);
    note(s, "turno", `${unitName(s, u.id)} repara a ${unitName(s, pick.unit!)}: ${h} herida${h === 1 ? "" : "s"}`);
  }
}

/** Ritos de reanimación (Technomancer que lidera): No hay dolor 5+ para toda la unidad. */
export function necronFnp(s: GameState, p: Piece): number | undefined {
  return p.unit && ledWith(s, p.unit, "ritosReanimacion") ? 5 : undefined;
}

/** Resistencia implacable: −1 al daño de los ataques asignados a la miniatura. */
export function necronDmgReduce(s: GameState, p: Piece): number | undefined {
  return p.unit && has(s, p.unit, "implacable") ? 1 : undefined;
}

/**
 * CO de una miniatura con el Enjambre chirriante: las unidades enemigas trabadas con escarabajos tienen
 * −1 CO (mínimo 1), y los escarabajos a 6" o menos de un Cryptek propio tienen CO 1.
 */
export function necronOc(s: GameState, unitId: string, oc: number): number {
  const u = s.units.find((x) => x.id === unitId);
  if (!u) return oc;
  const mine = unitModels(s, unitId);
  const dist = (a: Piece, b: Piece) => Math.hypot(a.x - b.x, a.z - b.z) - BASE_RADIUS[a.model] - BASE_RADIUS[b.model];
  if (has(s, unitId, "enjambreChirriante")) {
    const crypteks = s.pieces.filter((p) => p.faction === u.faction && p.unit && sheet(s, p.unit).model === "cripteko");
    return mine.some((m) => crypteks.some((c) => dist(m, c) <= 6 + 1e-6)) ? Math.max(oc, 1) : oc;
  }
  if (oc <= 1) return oc;
  const scarabs = s.pieces.filter((p) => p.faction !== u.faction && p.unit && has(s, p.unit, "enjambreChirriante"));
  return scarabs.some((c) => mine.some((m) => dist(m, c) <= ENGAGEMENT + 1e-6)) ? Math.max(1, oc - 1) : oc;
}

export interface NecronMods {
  rerollHitOnes?: boolean; rerollHits?: boolean; rerollWoundOnes?: boolean; rerollWounds?: boolean;
  critHitOn?: number; woundMod: number; notes: string[];
}

/**
 * Habilidades necronas que cambian un ataque: las del atacante (Erradicación, Torbellino, Hambre,
 * Optimizados, Heraldo) y las del objetivo (Protocolos de guardián).
 */
export function necronAttackMods(s: GameState, melee: boolean, ranged: boolean, unitId: string, targetId: string, weapon: Weapon, charged: boolean, targetT: number, mortal: boolean): NecronMods {
  const out: NecronMods = { woundMod: 0, notes: [] };
  if (mortal) return out;
  const tds = sheet(s, targetId);
  const big = tds.type === "monstruo" || tds.type === "vehiculo";
  if (has(s, unitId, "erradicacion")) {
    if (objectiveInRange(s, targetId)) { out.rerollWounds = true; out.notes.push("repite las heridas falladas (Erradicación implacable: objetivo en un marcador)"); }
    else { out.rerollWoundOnes = true; out.notes.push("repite los 1 al herir (Erradicación implacable)"); }
  }
  if (melee && has(s, unitId, "torbellino")) {
    if (charged) { out.rerollHits = true; out.notes.push("repite los impactos fallados (Torbellino de muerte tras cargar)"); }
    else { out.rerollHitOnes = true; out.notes.push("repite los 1 al impactar (Torbellino de muerte)"); }
  }
  if (melee && has(s, unitId, "hambre")) {
    const alive = formation(s, targetId).flatMap((id) => unitModels(s, id)).length;
    const start = formation(s, targetId).reduce((n, id) => n + (s.units.find((u) => u.id === id)?.startingModels ?? 0), 0);
    if (alive * 2 < start) { out.critHitOn = 2; out.notes.push("cada impacto es crítico (Hambre de carne: objetivo por debajo de la mitad)"); }
  }
  if (ranged && has(s, unitId, "optimizados")) {
    const ok = weapon.id === "exterminadorEnmitico" ? !big : weapon.id === "destructorGauss" ? big : false;
    if (ok) { out.rerollWoundOnes = true; out.notes.push("repite los 1 al herir (Optimizados para la masacre)"); }
  }
  if (ranged && ledWith(s, unitId, "heraldo")) { out.critHitOn = Math.min(out.critHitOn ?? 6, 5); out.notes.push("críticos con 5+ (Heraldo de la destrucción)"); }
  // Protocolos de guardián: Lychguard con un Overlord, contra ataques con más fuerza que su resistencia
  if (formation(s, targetId).some((id) => has(s, id, "protocolosGuardian")) && formation(s, targetId).some((id) => s.units.find((u) => u.id === id)?.datasheet === "overlord")
    && weapon.strength > targetT) { out.woundMod -= 1; out.notes.push("−1 herir (Protocolos de guardián)"); }
  return out;
}
