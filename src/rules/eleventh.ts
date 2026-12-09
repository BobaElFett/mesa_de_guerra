import { emergencyDisembark, passengers } from "./transports";
import { BASE_RADIUS, GameState, Piece, factionAt, seatOf, FACTIONS, opponentOf } from "../core/state";
import { rollDice } from "../core/rng";
import { DATASHEETS, Dice, hasAbility, Weapon, pieceW } from "./datasheets";
import { rollDiceExpr, SeededDice } from "./attack";
import { note, unitName } from "./history";
import { recordCasualties } from "./missions";
import { inSynapse } from "./morale";
import { formation, formationModels } from "./leaders";
import { attackTarget } from "./shooting";
import { unitModels } from "./movement";
import { recordDamage } from "./stats";

// Reglas de la 11.ª edición que no son parte de la secuencia de ataque (fase 30): heridas mortales
// sueltas, Muerte explosiva, tiradas de peligro, chequeos de moral forzados, Cúpula de fuerza y
// Muerte flotante. Todas mutan el estado y usan su RNG.

const edge = (a: Piece, b: Piece) => Math.hypot(a.x - b.x, a.z - b.z) - BASE_RADIUS[a.model] - BASE_RADIUS[b.model];

function roll(s: GameState, d: Dice): number {
  const dice = new SeededDice(s.rng);
  const v = rollDiceExpr(d, dice);
  s.rng = dice.state;
  return v;
}

/**
 * `n` heridas mortales a la unidad: primero a las miniaturas heridas, sin salvación; el daño que
 * sobra pasa a la siguiente. Devuelve las bajas. `depth` evita cadenas infinitas de explosiones.
 */
export function mortalWounds(s: GameState, unitId: string, n: number, why: string, depth = 0, by: string | null = null): Piece[] {
  if (unitModels(s, unitId).length || formationModels(s, unitId).length) unitId = attackTarget(s, unitId);
  const u = s.units.find((x) => x.id === unitId);
  if (!u || n <= 0) return [];
  // 11.ª: en una unidad unida, primero las que no son personaje (las heridas antes), luego los personajes
  const dsOf = (p: Piece) => DATASHEETS[s.units.find((x) => x.id === p.unit)!.datasheet];
  const slain: Piece[] = [];
  let left = n;
  while (left > 0) {
    const ms = formationModels(s, unitId).sort((a, b) => (dsOf(a).character ? 1 : 0) - (dsOf(b).character ? 1 : 0) || (b.damage ?? 0) - (a.damage ?? 0));
    if (!ms.length) break;
    const p = ms[0], W = pieceW(dsOf(p), p);
    const take = Math.min(left, W - (p.damage ?? 0));
    p.damage = (p.damage ?? 0) + take;
    left -= take;
    if (p.damage >= W) { s.pieces = s.pieces.filter((q) => q !== p); slain.push(p); }
  }
  recordDamage(s, by && s.units.find((x) => x.id === by)?.faction !== u.faction ? by : null, unitId, n - left, slain.length);
  note(s, "baja", `${unitName(s, unitId)} sufre ${n} herida${n === 1 ? "" : "s"} mortal${n === 1 ? "" : "es"} (${why})${slain.length ? `: ${slain.length} baja${slain.length === 1 ? "" : "s"}` : ""}`);
  for (const id of [...new Set(slain.map((p) => p.unit!))]) recordCasualties(s, (1 - seatOf(s, u.faction)) as 0 | 1, id, slain.filter((p) => p.unit === id).length, by);
  for (const p of slain) deadlyDemise(s, p.unit ?? unitId, p, depth + 1);
  return slain;
}

/** Muerte explosiva X: al caer la miniatura, con un 6 cada unidad a 6" o menos sufre X heridas mortales. */
export const DEMISE_RANGE = 6;
export function deadlyDemise(s: GameState, unitId: string, dead: Piece, depth = 0) {
  // Transporte que cae (11.ª, 18.05): lo que lleva dentro sale antes de que explote
  if (passengers(s, unitId).length && !s.pieces.some((p) => p.unit === unitId)) emergencyDisembark(s, unitId, dead);
  const u = s.units.find((x) => x.id === unitId);
  const dd = u ? DATASHEETS[u.datasheet].deadlyDemise : undefined;
  if (!u || dd === undefined || depth > 4) return;
  const [[d], rng] = rollDice(s.rng, 1, 6);
  s.rng = rng;
  if (d < 6) return;
  const victims = s.units.filter((o) => unitModels(s, o.id).some((p) => edge(p, dead) <= DEMISE_RANGE + 1e-6));
  note(s, "baja", `${DATASHEETS[u.datasheet].name} estalla al caer (6): ${victims.length ? victims.map((v) => unitName(s, v.id)).join(", ") : "nadie cerca"}`);
  for (const v of victims) mortalWounds(s, v.id, roll(s, dd), "Muerte explosiva", depth, unitId);
}

/** Tiradas de peligro (11.ª): una por arma Peligrosa; con 1–2, 1 herida mortal (3 a vehículos y monstruos). */
export function hazardRolls(s: GameState, unitId: string, weapon: Weapon, n: number) {
  if (!hasAbility(weapon, "peligrosa") || n <= 0) return;
  const u = s.units.find((x) => x.id === unitId);
  if (!u) return;
  const big = DATASHEETS[u.datasheet].type === "vehiculo" || DATASHEETS[u.datasheet].type === "monstruo";
  const [dice, rng] = rollDice(s.rng, n, 6);
  s.rng = rng;
  const fails = dice.filter((v) => v <= 2).length;
  if (fails) mortalWounds(s, unitId, fails * (big ? 3 : 1), `${weapon.name}: peligro`);
}

/**
 * Chequeo de moral forzado (Grito de muerte, Espectáculo horrendo, Cúpula de fuerza): 2D6 (3D6 en
 * sinapsis) + `mod` contra el Liderazgo. Si falla, queda desmoralizada. Devuelve si lo supera.
 */
export function battleShockTest(s: GameState, unitId: string, mod: number, why: string): boolean {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || !unitModels(s, unitId).length) return true;
  const n = inSynapse(s, unitId) ? 3 : 2;
  const [dice, rng] = rollDice(s.rng, n, 6);
  s.rng = rng;
  const total = dice.reduce((a, b) => a + b, 0) + mod;
  // 11.ª: basta con igualar o superar el liderazgo de alguna miniatura de la unidad unida; si
  // falla, queda desmoralizada toda la unidad
  const group = formation(s, unitId);
  const need = Math.min(...group.map((id) => unitLd(s, id)));
  const ok = total >= need;
  if (!ok) for (const id of group) s.units.find((x) => x.id === id)!.shocked = true;
  note(s, "moral", `${unitName(s, unitId)} chequea moral (${why}): ${n}D6${mod ? ` ${mod > 0 ? "+" : "−"}${Math.abs(mod)}` : ""} = ${total} (necesita ${need}) — ${ok ? "aguanta" : "desmoralizada"}`);
  return ok;
}

/** Índice del turno en curso (ronda·2 + jugador), para efectos «hasta tu siguiente turno». */
/** Índice del turno en curso (crece de turno en turno, empiece quien empiece la ronda). */
export const turnIndex = (s: GameState) => s.turn * 2 + (s.active === (s.first ?? 0) ? 0 : 1);

/** Cúpula de fuerza: al empezar el movimiento, cada psíquico tira 1D6 (1: su formación, desmoralizada). */
export function forceDomes(s: GameState) {
  for (const u of s.units) {
    if (u.faction !== factionAt(s, s.active) || !DATASHEETS[u.datasheet].abilities.includes("cupula") || u.shocked) continue;
    if (!unitModels(s, u.id).length) continue;
    const [[d], rng] = rollDice(s.rng, 1, 6);
    s.rng = rng;
    const group = formation(s, u.id);
    if (d === 1) {
      for (const id of group) s.units.find((x) => x.id === id)!.shocked = true;
      note(s, "moral", `${unitName(s, u.id)}: la Cúpula de fuerza falla (1) y su formación queda desmoralizada`, s.active);
    } else {
      for (const id of group) s.units.find((x) => x.id === id)!.domeUntil = turnIndex(s) + 2;
      note(s, "turno", `${unitName(s, u.id)} levanta la Cúpula de fuerza (${d}): invulnerable 4+ hasta su siguiente turno`, s.active);
    }
  }
}

/** Muerte flotante: radio al que revientan las minas. */
export const MINE_RANGE = 3;
/** Cada mina a 3" o menos de un enemigo revienta contra él. Muta `s`. */
export function floatingDeath(s: GameState) {
  for (let guard = 0; guard < 40; guard++) {
    const mine = s.pieces.find((p) => {
      const u = p.unit ? s.units.find((x) => x.id === p.unit) : undefined;
      return !!u && DATASHEETS[u.datasheet].abilities.includes("minaFlotante") && s.pieces.some((q) => q.faction !== p.faction && q.unit && edge(p, q) <= MINE_RANGE + 1e-6);
    });
    if (!mine) return;
    const victim = s.pieces.filter((q) => q.faction !== mine.faction && q.unit).sort((a, b) => edge(mine, a) - edge(mine, b))[0];
    s.pieces = s.pieces.filter((q) => q !== mine);
    recordCasualties(s, (1 - seatOf(s, mine.faction)) as 0 | 1, mine.unit!, 1);
    const [[d], rng] = rollDice(s.rng, 1, 6);
    s.rng = rng;
    const n = d === 1 ? 0 : d === 6 ? roll(s, "D3") : 1;
    note(s, "baja", `Una mina revienta junto a ${unitName(s, victim.unit!)} (${d})${n ? "" : ": sin efecto"}`);
    recordDamage(s, null, mine.unit!, 1, 1);
    if (n) mortalWounds(s, victim.unit!, n, "Muerte flotante", 0, mine.unit!);
  }
}

// --- Reglas de ejército y destacamentos (11.ª) ------------------------------------------------

// Doctrinas, hiperadaptaciones y mejoras: detachments.ts (fase 37)
export { DOCTRINES, DOCTRINE_ORDER, selectDoctrine, doctrine } from "./detachments";
export type { DoctrineId } from "./detachments";

/**
 * Sombra en la disformidad (Enjambre, 11.ª, una vez por partida): en la fase de mando de cualquiera de los
 * dos, si le queda en la mesa una unidad con la habilidad (las sinápticas), cada unidad enemiga chequea
 * moral (−1 a 6" de una sináptica). La IA la usa al empezar su mando de la ronda 2.
 */
export const SHADOW_ROUND = 2;
/** ¿Por qué no se puede desatar ahora? (null = se puede) */
export function shadowBlocked(s: GameState): string | null {
  if (!s.rulesMode || s.gameOver) return "Solo en modo reglas.";
  if (s.shadowUsed) return "Ya se ha usado en esta partida.";
  if (s.phase !== "mando") return "Solo en una fase de mando.";
  if (!s.units.some((u) => u.faction === "swarm" && unitModels(s, u.id).length && DATASHEETS[u.datasheet].abilities.includes("sinaptico"))) return "No queda ninguna unidad sináptica en la mesa.";
  return null;
}
export function shadowInTheWarp(s: GameState) {
  if (shadowBlocked(s)) return;
  const syn = s.units.filter((u) => u.faction === "swarm" && unitModels(s, u.id).length && DATASHEETS[u.datasheet].abilities.includes("sinaptico"));
  s.shadowUsed = true;
  const foe = opponentOf(s, "swarm");
  note(s, "moral", `El Enjambre desata la Sombra en la disformidad: ${FACTIONS[foe].name} chequea moral`, s.active);
  // Una tirada por formación (la escuadra con sus personajes chequea junta)
  for (const u of s.units.filter((x) => x.faction === foe && unitModels(s, x.id).length && formation(s, x.id)[0] === x.id)) {
    const group = formation(s, u.id);
    const near = syn.some((o) => unitModels(s, o.id).some((q) => group.some((id) => unitModels(s, id).some((p) => edge(p, q) <= 6 + 1e-6))));
    const ok = battleShockTest(s, u.id, near ? -1 : 0, "Sombra en la disformidad");
    if (!ok) for (const id of group) s.units.find((x) => x.id === id)!.shocked = true;
  }
}

/**
 * Huida desesperada (11.ª): una formación desmoralizada que se retira hace una tirada de peligro
 * por miniatura (1–2: 1 herida mortal; 3 si es vehículo o monstruo). Devuelve las bajas.
 */
export function desperateEscape(s: GameState, unitId: string): number {
  const group = formation(s, unitId);
  if (!group.some((id) => s.units.find((u) => u.id === id)?.shocked)) return 0;
  let dead = 0;
  note(s, "mover", `${unitName(s, unitId)} huye a la desesperada (desmoralizada): una tirada de peligro por miniatura`);
  for (const id of group) {
    const n = unitModels(s, id).length;
    if (!n) continue;
    const big = DATASHEETS[s.units.find((u) => u.id === id)!.datasheet].type === "vehiculo" || DATASHEETS[s.units.find((u) => u.id === id)!.datasheet].type === "monstruo";
    const [dice, rng] = rollDice(s.rng, n, 6);
    s.rng = rng;
    const fails = dice.filter((v) => v <= 2).length;
    if (fails) dead += mortalWounds(s, id, fails * (big ? 3 : 1), "huida desesperada").length;
  }
  return dead;
}

/** Liderazgo de una unidad (el Estandarte del Emperador ascendente lo mejora en 1). */
export function unitLd(s: GameState, unitId: string): number {
  const u = s.units.find((x) => x.id === unitId)!;
  return DATASHEETS[u.datasheet].profile.Ld - (u.enhancement === "estandarte" ? 1 : 0);
}
