import { BASE_RADIUS, GameState, factionAt, seatOf } from "../core/state";
import { rollDice } from "../core/rng";
import { resolveOverlaps } from "../core/placement";
import { DATASHEETS, UnitAbility } from "./datasheets";
import { disc, ENGAGEMENT, gap, onForbiddenTerrain } from "./geometry";
import { note, unitName } from "./history";
import { formation, formationModels } from "./leaders";
import { isEngaged, unitModels } from "./movement";
import { surgeBlocked, surgeMove } from "./surge";

// Habilidades de hoja del Enjambre en la 11.ª (fase 48) que piden un momento propio de la partida:
//  - Líder bestial agresivo (Tyranid Prime) y Asalto abrasador (Carnifexes): oleada tras el disparo rival.
//  - Horrores acechantes (Termagants): se apartan D6" cuando un enemigo acaba un movimiento a 8".
//  - Muerte desde abajo (Raveners): al acabar el turno rival vuelven a la reserva estratégica.
//  - Biocampo de minas (Spore Mines): nadie empieza ni acaba un avance a 6" de ellas.

const has = (s: GameState, unitId: string, a: UnitAbility) =>
  formation(s, unitId).some((id) => DATASHEETS[s.units.find((u) => u.id === id)!.datasheet].abilities.includes(a));

/** Reacciones opcionales: ¿ha dicho el jugador que esta unidad (o su formación) no reaccione sola? */
export const restrained = (s: GameState, unitId: string) => formation(s, unitId).some((id) => s.units.find((u) => u.id === id)?.restrain);

/** ¿Tiene la unidad alguna reacción que se haga sola? */
export const hasAutoReaction = (s: GameState, unitId: string) =>
  has(s, unitId, "liderBestia") || has(s, unitId, "asaltoAbrasador") || has(s, unitId, "horroresAcechantes");

/** Activa o desactiva las reacciones automáticas de la unidad. */
export function setRestrain(s: GameState, unitId: string, on: boolean): boolean {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || !hasAutoReaction(s, unitId)) return false;
  for (const id of formation(s, unitId)) { const x = s.units.find((q) => q.id === id)!; x.restrain = on || undefined; }
  return true;
}

// --- Oleadas tras el disparo rival ----------------------------------------------------------------

export interface ShotSnapshot { [unitId: string]: { models: number; wounds: number } }

/** Antes de que dispare una unidad: cuántas miniaturas y heridas tiene cada unidad que podría reaccionar. */
export function snapshotReactive(s: GameState): ShotSnapshot {
  const out: ShotSnapshot = {};
  if (!s.rulesMode || s.phase !== "disparo") return out;
  for (const u of s.units) {
    if (u.faction === factionAt(s, s.active) || formation(s, u.id)[0] !== u.id) continue;
    if (!has(s, u.id, "liderBestia") && !has(s, u.id, "asaltoAbrasador")) continue;
    if (restrained(s, u.id)) continue;
    const ms = formationModels(s, u.id);
    out[u.id] = { models: ms.length, wounds: ms.reduce((a, p) => a + (p.damage ?? 0), 0) };
  }
  return out;
}

/**
 * Tras disparar una unidad del jugador activo: el Tyranid Prime (si ha caído alguna miniatura de su
 * unidad) se lanza D6" y los Carnifexes (si alguno ha perdido heridas) D6+2", en oleada hacia el enemigo
 * más cercano. Se hace sola, como el resto de reacciones automáticas. Muta `s`.
 */
export function reactAfterShot(s: GameState, before: ShotSnapshot) {
  for (const [id, b] of Object.entries(before)) {
    const ms = formationModels(s, id);
    if (!ms.length) continue;
    const lostModel = ms.length < b.models;
    const wounds = ms.reduce((a, p) => a + (p.damage ?? 0), 0);
    const lostWound = lostModel || wounds > b.wounds;
    const leader = has(s, id, "liderBestia") && lostModel;
    const fex = has(s, id, "asaltoAbrasador") && lostWound;
    if (!leader && !fex) continue;
    if (surgeBlocked(s, id)) continue;
    const [[d], rng] = rollDice(s.rng, 1, 6);
    s.rng = rng;
    const max = fex ? d + 2 : d;
    note(s, "mover", `${unitName(s, id)}: ${fex ? `Asalto abrasador (D6+2 = ${max}")` : `Líder bestial agresivo (D6 = ${max}")`}`, seatOf(s, s.units.find((u) => u.id === id)!.faction) as 0 | 1);
    surgeMove(s, id, max);
  }
}

// --- Horrores acechantes ------------------------------------------------------------------------

/** Alcance al que un enemigo que acaba un movimiento hace reaccionar a los Termagants. */
export const SKULK_RANGE = 8;

/**
 * Horrores acechantes: al acabar el movimiento del rival, cada unidad de Termagants (no trabada) con
 * una unidad enemiga que ha movido esta fase a 8" o menos se aparta de ella hasta D6" (movimiento
 * normal, sin acercarse a nadie a menos de 1"). Una vez por fase. Muta `s`.
 */
export function skulkingHorrors(s: GameState) {
  if (!s.rulesMode || s.phase !== "movimiento") return;
  const moved = new Set(Object.keys(s.turnLog.moves));
  const movers = s.pieces.filter((p) => p.unit && moved.has(p.unit) && p.faction === factionAt(s, s.active));
  if (!movers.length) return;
  for (const u of s.units) {
    if (u.faction === factionAt(s, s.active) || !DATASHEETS[u.datasheet].abilities.includes("horroresAcechantes")) continue;
    const mine = formationModels(s, u.id);
    if (!mine.length || formation(s, u.id)[0] !== u.id || formation(s, u.id).some((id) => isEngaged(s, id))) continue;
    if ((s.turnLog.skulked ?? []).includes(u.id) || restrained(s, u.id)) continue;
    const near = movers.filter((e) => mine.some((p) => gap(disc(p), disc(e)) <= SKULK_RANGE + 1e-6));
    if (!near.length) continue;
    const [[d], rng] = rollDice(s.rng, 1, 6);
    s.rng = rng;
    // Lejos del centro de los enemigos cercanos
    const ex = near.reduce((a, e) => a + e.x, 0) / near.length, ez = near.reduce((a, e) => a + e.z, 0) / near.length;
    const cx = mine.reduce((a, p) => a + p.x, 0) / mine.length, cz = mine.reduce((a, p) => a + p.z, 0) / mine.length;
    const len = Math.hypot(cx - ex, cz - ez) || 1;
    const dx = (cx - ex) / len, dz = (cz - ez) / len;
    const enemies = s.pieces.filter((q) => q.faction !== u.faction && q.unit).map((q) => ({ x: q.x, z: q.z, r: BASE_RADIUS[q.model] + ENGAGEMENT }));
    // Lo que no cabe se queda donde estaba; las demás se recolocan contando con ellas
    let want = mine.map((p) => ({ id: p.id, x: p.x + dx * d, z: p.z + dz * d }));
    let placed: { id: string; x: number; z: number }[] = [];
    for (let guard = 0; guard < 10; guard++) {
      const rejected: string[] = [];
      placed = resolveOverlaps(s.pieces, want, {
        avoid: () => enemies,
        blocked: (x, z, r) => onForbiddenTerrain(s.terrain, x, z, r + 0.05) !== null,
        limit: (id) => { const p = mine.find((m) => m.id === id)!; return { x: p.x, z: p.z, max: d }; },
        rejected,
      });
      if (!rejected.length) break;
      want = want.filter((m) => !rejected.includes(m.id));
      placed = [];
    }
    const at = new Map(placed.map((m) => [m.id, m]));
    for (const p of mine) { const m = at.get(p.id); if (m) { p.x = m.x; p.z = m.z; } }
    s.turnLog.skulked = [...(s.turnLog.skulked ?? []), u.id];
    note(s, "mover", `${unitName(s, u.id)}: Horrores acechantes, se apartan hasta ${d}" del enemigo`, seatOf(s, u.faction) as 0 | 1);
  }
}

// --- Muerte desde abajo ---------------------------------------------------------------------------

/** ¿Por qué no se puede marcar ahora para volver a la reserva? (null = se puede) */
export function burrowBlocked(s: GameState, unitId: string): string | null {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || !s.rulesMode || s.gameOver) return "Solo en modo reglas.";
  if (!DATASHEETS[u.datasheet].abilities.includes("muerteDesdeAbajo")) return "No tiene Muerte desde abajo.";
  if (!unitModels(s, unitId).length) return "No está en la mesa.";
  return null;
}

/** Marca (o desmarca) la unidad para volver a la reserva al acabar el turno del rival. */
export function setBurrow(s: GameState, unitId: string, on: boolean): boolean {
  if (burrowBlocked(s, unitId)) return false;
  s.units.find((x) => x.id === unitId)!.burrow = on || undefined;
  return true;
}

/** Al acabar el turno del jugador activo: las unidades rivales marcadas que no estén trabadas, a la reserva. */
export function deathFromBelow(s: GameState) {
  for (const u of s.units) {
    if (!u.burrow || u.faction === factionAt(s, s.active)) continue;
    delete u.burrow;
    if (!s.rulesMode || formation(s, u.id).some((id) => isEngaged(s, id))) continue;
    const ids = new Set(formation(s, u.id));
    const out = s.pieces.filter((p) => p.unit && ids.has(p.unit));
    if (!out.length) continue;
    s.pieces = s.pieces.filter((p) => !p.unit || !ids.has(p.unit));
    s.reserves = [...(s.reserves ?? []), ...out.map((p) => ({ ...p }))];
    for (const id of ids) s.units.find((x) => x.id === id)!.reserve = true;
    note(s, "mover", `${unitName(s, u.id)}: Muerte desde abajo, se hunde en sus túneles y vuelve a la reserva`, seatOf(s, u.faction) as 0 | 1);
  }
}

// --- Biocampo de minas: en movement.ts (lo usa la comprobación de movimientos) ---------------------
export { MINEFIELD_RANGE, minefieldPieces, inMinefield } from "./movement";
