import { GameState, Piece, factionAt, seatOf } from "../core/state";
import { DATASHEETS, pieceWeaponIds, WEAPONS } from "./datasheets";
import { disc, gap } from "./geometry";
import { note, unitName } from "./history";
import { formation } from "./leaders";
import { isEngaged, unitModels } from "./movement";
import { inEnemyZone } from "./reserves";

// Fidelidad a la 11.ª, fase 49: las habilidades que piden colocar algo fuera de su momento.
//  - Enjambre alado (Gargoyles): tras disparar, un movimiento normal de hasta 6" (y ya no cargan).
//  - Sembrar minas (Biovores): en vez de disparar, una unidad nueva de Spore Mines a 48" y a más de 8" de enemigos.
//  - Baliza de teletransporte (Terminator Squad): al empezar la batalla, una ficha; con Llegada rápida y 1 PM
//    más, llegan a 3" de ella. Se quita si un enemigo acaba un movimiento a 1".
//  - Munición y ópticas especiales (Eliminator Squad): ignorar la cobertura, o marcar al objetivo (+6" de detección).

const abil = (s: GameState, unitId: string) => DATASHEETS[s.units.find((u) => u.id === unitId)!.datasheet].abilities as string[];

// --- Enjambre alado ---------------------------------------------------------------------------------

/** Distancia del movimiento de Enjambre alado. */
export const WINGED_MOVE = 6;

export function wingedBlocked(s: GameState, unitId: string): string | null {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || !s.rulesMode || s.gameOver) return "Solo en modo reglas.";
  if (!abil(s, unitId).includes("enjambreAlado")) return "No tiene Enjambre alado.";
  if (u.faction !== factionAt(s, s.active) || s.phase !== "disparo") return "En tu fase de disparo.";
  if (!unitModels(s, unitId).length) return "No está en la mesa.";
  if (!(s.turnLog.shot?.[unitId] ?? []).length) return "Primero tiene que disparar.";
  if ((s.turnLog.winged ?? []).includes(unitId)) return "Ya lo ha hecho este turno.";
  if (formation(s, unitId).some((id) => isEngaged(s, id))) return "Trabada en combate.";
  return null;
}

/**
 * Empieza el movimiento de Enjambre alado: la unidad puede moverse a mano hasta 6" desde donde está
 * (mientras dure la fase de disparo) y ya no puede cargar este turno. Muta `s`.
 */
export function startWinged(s: GameState, unitId: string): boolean {
  if (wingedBlocked(s, unitId)) return false;
  s.turnLog.winged = [...(s.turnLog.winged ?? []), unitId];
  s.turnLog.wingedNow = unitId;
  for (const p of unitModels(s, unitId)) s.turnLog.origins[p.id] = [p.x, p.z];
  s.turnLog.noCharge = [...(s.turnLog.noCharge ?? []), unitId];
  note(s, "mover", `${unitName(s, unitId)}: Enjambre alado, se recolocan hasta ${WINGED_MOVE}" (ya no cargan este turno)`, s.active);
  return true;
}

/** ¿Está esta unidad haciendo ahora su movimiento de Enjambre alado? */
export const wingedNow = (s: GameState, unitId: string) => s.rulesMode && s.phase === "disparo" && s.turnLog.wingedNow === unitId;

// --- Sembrar minas ------------------------------------------------------------------------------------

/** Distancia máxima de las minas nuevas a los Biovores. */
export const SEED_RANGE = 48;

export function seedBlocked(s: GameState, unitId: string): string | null {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || !s.rulesMode || s.gameOver) return "Solo en modo reglas.";
  if (!abil(s, unitId).includes("sembrarMinas")) return "No siembra minas.";
  if (u.faction !== factionAt(s, s.active) || s.phase !== "disparo") return "En tu fase de disparo.";
  if (!unitModels(s, unitId).length) return "No está en la mesa.";
  if ((s.turnLog.shot?.[unitId] ?? []).length) return "Ya ha disparado.";
  if (s.turnLog.seeded) return "Una vez por turno.";
  if (s.pendingIngress) return "Antes, coloca lo que está pendiente.";
  return null;
}

/**
 * Sembrar minas: en vez de disparar, crea una unidad nueva de Spore Mines (una mina por Biovore) que
 * espera a que se coloque, como una llegada (a 48" de los Biovores y a más de 8" de los enemigos).
 */
export function seedMines(s: GameState, unitId: string): string | null {
  if (seedBlocked(s, unitId)) return null;
  const u = s.units.find((x) => x.id === unitId)!;
  const n = unitModels(s, unitId).length;
  const ds = DATASHEETS.reventadores;
  const num = (id: string) => Number(id.replace(/\D/g, "")) || 0;
  const newId = `U${s.units.reduce((m, x) => Math.max(m, num(x.id)), 0) + 1}`;
  let next = [...s.pieces, ...(s.reserves ?? [])].reduce((m, p) => Math.max(m, num(p.id)), 0);
  const prefix = s.pieces.find((p) => p.faction === u.faction)?.id.replace(/\d+$/, "") ?? "E";
  const fresh: Piece[] = Array.from({ length: n }, (_, i) => ({ id: `${prefix}${++next}`, faction: u.faction, model: ds.model, x: 0, z: 0, rot: 0, pose: i % 3, unit: newId, ...(i === 0 ? { leader: true } : {}) }));
  s.units = [...s.units, { id: newId, datasheet: "reventadores", faction: u.faction, startingModels: n, reserve: true, points: 0 }];
  s.reserves = [...(s.reserves ?? []), ...fresh];
  // En vez de disparar: sus armas a distancia cuentan como usadas
  const ranged = [...new Set(unitModels(s, unitId).flatMap((p) => pieceWeaponIds(DATASHEETS[u.datasheet], p)))].filter((id) => WEAPONS[id]?.range !== "CC");
  s.turnLog.shot = { ...(s.turnLog.shot ?? {}), [unitId]: ranged };
  s.turnLog.seeded = true;
  s.pendingIngress = { unit: newId, from: unitId, kind: "semillas" };
  note(s, "disparo", `${unitName(s, unitId)} siembra ${n} mina${n === 1 ? "" : "s"} de esporas: hay que colocarlas a ${SEED_RANGE}" o menos y a más de 8" de los enemigos`, s.active);
  return newId;
}

/** Renuncia a colocar las minas sembradas: la unidad nueva desaparece. */
export function cancelSeed(s: GameState) {
  const pi = s.pendingIngress;
  if (!pi || pi.kind !== "semillas") return;
  s.reserves = (s.reserves ?? []).filter((p) => p.unit !== pi.unit);
  s.units = s.units.filter((u) => u.id !== pi.unit);
  delete s.pendingIngress;
}

// --- Baliza de teletransporte ---------------------------------------------------------------------------

/** Radio de la baliza y distancia a la que llegan los Terminators. */
export const HOMER_R = 0.6, HOMER_RANGE = 3;

export function homerBlocked(s: GameState, unitId: string, x?: number, z?: number): string | null {
  const u = s.units.find((q) => q.id === unitId);
  if (!u || !s.rulesMode) return "Solo en modo reglas.";
  if (!abil(s, unitId).includes("baliza")) return "No tiene baliza.";
  if (s.phase !== "despliegue") return "Se coloca al empezar la batalla (en el despliegue).";
  if (x !== undefined && z !== undefined && inEnemyZone(seatOf(s, u.faction), z, HOMER_R)) return "Fuera de la zona de despliegue rival.";
  return null;
}

/** Coloca (o mueve) la baliza de la unidad. */
export function setHomer(s: GameState, unitId: string, x: number, z: number): boolean {
  if (homerBlocked(s, unitId, x, z)) return false;
  const u = s.units.find((q) => q.id === unitId)!;
  s.homers = [...(s.homers ?? []).filter((h) => h.unit !== unitId), { unit: unitId, x, z, player: seatOf(s, u.faction) as 0 | 1 }];
  return true;
}

/** La baliza de la unidad, si sigue en la mesa. */
export const homerOf = (s: GameState, unitId: string) => (s.homers ?? []).find((h) => h.unit === unitId);

/** Cada baliza con un enemigo a 1" o menos se quita (tras cada orden, como la Muerte flotante). */
export function homerSweep(s: GameState) {
  if (!s.homers?.length || s.phase === "despliegue") return;
  for (const h of [...s.homers]) {
    const f = factionAt(s, h.player);
    if (s.pieces.some((p) => p.faction !== f && p.unit && gap(disc(p), { x: h.x, z: h.z, r: HOMER_R }) <= 1 + 1e-6)) {
      s.homers = s.homers.filter((x) => x !== h);
      note(s, "mover", `El enemigo encuentra la baliza de teletransporte de ${unitName(s, h.unit)} y la destruye`, h.player);
    }
  }
}

/** Llegada rápida junto a la baliza: 1 PM más. Muta `s`. */
export function useHomer(s: GameState): boolean {
  const pi = s.pendingIngress;
  if (!pi || pi.kind || pi.homer) return false;
  const u = s.units.find((x) => x.id === pi.unit)!;
  const me = seatOf(s, u.faction) as 0 | 1;
  if (!homerOf(s, pi.unit) || s.cp[me] < 1) return false;
  s.cp = [...s.cp] as [number, number];
  s.cp[me] -= 1;
  pi.homer = true;
  pi.cost = (pi.cost ?? 1) + 1;
  note(s, "estratagema", `${unitName(s, pi.unit)} usará la baliza de teletransporte (+1 PM): llega a ${HOMER_RANGE}" de ella`, me);
  return true;
}

/** ¿Vale este centro para la llegada pendiente? (minas a 48" de los Biovores, Terminators a 3" de la baliza) */
export function ingressAnchorError(s: GameState, unitId: string, x: number, z: number, r: number): string | null {
  const pi = s.pendingIngress;
  if (!pi) return null;
  const root = s.units.find((u) => u.id === unitId)?.attachedTo ?? unitId;
  if (pi.unit !== unitId && pi.unit !== root) return null;
  if (pi.kind === "semillas" && pi.from) {
    const src = unitModels(s, pi.from);
    if (!src.some((b) => gap({ x, z, r }, disc(b)) + 2 * r <= SEED_RANGE + 1e-6)) return `Entera a ${SEED_RANGE}" o menos de los Biovores.`;
  }
  if (pi.homer) {
    const h = homerOf(s, pi.unit);
    if (!h || gap({ x, z, r }, { x: h.x, z: h.z, r: HOMER_R }) > HOMER_RANGE + 1e-6) return `A ${HOMER_RANGE}" o menos de la baliza.`;
  }
  return null;
}

// --- Munición y ópticas especiales ------------------------------------------------------------------

/** Alcance para marcar al objetivo, y detección que gana. */
export const MARK_RANGE = 24, MARK_DETECTION = 6;

/** Cambia el modo de las ópticas de los Eliminators (ignorar la cobertura o marcar). */
export function setOptics(s: GameState, unitId: string, mark: boolean): boolean {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || !abil(s, unitId).includes("opticasEspeciales")) return false;
  u.opticsMark = mark || undefined;
  return true;
}

/** Detección de más que tiene la miniatura `a` contra la unidad `targetId` (Eliminators marcando, a 24"). */
export function markBonus(s: GameState, a: Piece, targetId: string): number {
  const u = a.unit ? s.units.find((x) => x.id === a.unit) : undefined;
  if (!u?.opticsMark || !abil(s, u.id).includes("opticasEspeciales")) return 0;
  const mine = unitModels(s, u.id);
  return unitModels(s, targetId).some((b) => mine.some((m) => gap(disc(m), disc(b)) <= MARK_RANGE + 1e-6)) ? MARK_DETECTION : 0;
}

