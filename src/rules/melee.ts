import { recordCasualties } from "./missions";
import { performing } from "./operations";
import { meleeWeaponIds, pieceWeaponIds } from "./datasheets";
import { note, unitName } from "./history";
import { onForbiddenTerrain } from "./geometry";
import { hasStrat } from "./stratagems";
import { attachedName, formation, formationModels, isGuarded } from "./leaders";
import { attackTarget, targetModelsLeft } from "./shooting";
import { BASE_RADIUS, cloneState, GameState, Piece, factionAt, seatOf } from "../core/state";
import { rollDice } from "../core/rng";
import { resolveOverlaps } from "../core/placement";
import { DATASHEETS, WEAPONS } from "./datasheets";
import { disc, engaged, gap, ENGAGEMENT } from "./geometry";
import { canChargeAfter, isEngaged, unitModels } from "./movement";
import { performAttack, AttackLogEntry } from "./shooting";
import { applyImpact } from "./special";
import { battleShockTest, doctrine } from "./eleventh";
import { inSynapse } from "./morale";

// Fases de carga y combate del reglamento.
//  - Carga: a 12" o menos de un enemigo, 2D6; si alcanza para quedar trabada (a 2"), la unidad entra en contacto.
//  - Combate (11.ª): se alternan, primero las que golpean primero; agruparse 3", golpear, consolidar 3".
// Todo se resuelve dentro del estado con el RNG con semilla.

export const CHARGE_RANGE = 12;
export const PILE_IN = 3;
const CONTACT = 0.05;          // separación al quedar «en contacto» de peana

export interface ChargeRecord { target: string; roll: number; need: number; success: boolean }

const nearestGap = (a: Piece[], b: Piece[]) => Math.min(...a.flatMap((p) => b.map((q) => gap(disc(p), disc(q)))));

function foesOf(s: GameState, unitId: string): Piece[] {
  const u = s.units.find((x) => x.id === unitId);
  return u ? s.pieces.filter((p) => p.faction !== u.faction) : [];
}

// --- Carga ----------------------------------------------------------------------

export interface ChargeTarget { unit: string; name: string; distance: number; need: number; blocked?: string }
export interface ChargeOptions { blocked?: string; targets: ChargeTarget[]; done?: ChargeRecord }

export function chargeOptions(s: GameState, unitId: string): ChargeOptions {
  const unit = s.units.find((u) => u.id === unitId);
  if (!unit) return { blocked: "Unidad desconocida.", targets: [] };
  const models = formationModels(s, unitId);
  if (!models.length) return { blocked: "La unidad ha sido destruida.", targets: [] };
  const done = s.turnLog.charges?.[unitId];
  if (done) return { targets: [], done };
  if (unit.faction !== factionAt(s, s.active)) return { blocked: "No es su turno.", targets: [] };
  const ds = DATASHEETS[unit.datasheet];
  const move = s.turnLog.moves[unitId];
  let blocked: string | undefined;
  if (performing(s, unitId)) blocked = "Está haciendo una acción: este turno no carga.";
  else if (s.turnLog.noCharge?.includes(unitId)) blocked = "Ha desembarcado (rápido, de combate o de emergencia): este turno no carga.";
  else if (engaged(models, foesOf(s, unitId))) blocked = "Ya está trabada.";
  else if (!canChargeAfter(move, ds.abilities.includes("rapidez") || doctrine(s, unitId, "asalto"))
    && !(move?.kind === "retirarse" && (ds.abilities.includes("depredadores") || doctrine(s, unitId, "tactica"))))
    blocked = move?.kind === "retirarse" ? "Se ha retirado este turno." : "Ha avanzado: no puede cargar.";
  const targets: ChargeTarget[] = s.units
    .filter((u) => u.faction !== unit.faction && unitModels(s, u.id).length && !isGuarded(s, u.id))   // 11.ª: la unidad unida, entera
    .map((u) => {
      const d = nearestGap(models, formationModels(s, u.id));
      const t: ChargeTarget = { unit: u.id, name: attachedName(s, u.id), distance: d, need: Math.max(2, Math.ceil(d - ENGAGEMENT - 1e-6)) };
      if (d > CHARGE_RANGE + 1e-6) t.blocked = `A más de ${CHARGE_RANGE}"`;
      return t;
    })
    .sort((a, b) => a.distance - b.distance);
  return { blocked, targets };
}

/** Declara y resuelve una carga (muta `s`). Devuelve el registro, o null si no es válida. */
export function applyCharge(s: GameState, unitId: string, targetId: string): ChargeRecord | null {
  const o = chargeOptions(s, unitId);
  const t = o.targets.find((x) => x.unit === attackTarget(s, targetId));
  if (o.blocked || o.done || !t || t.blocked) return null;
  targetId = t.unit;
  let [dice, rng] = rollDice(s.rng, 2, 6);
  s.rng = rng;
  const bonus = 0;
  let roll = dice[0] + dice[1] + bonus;
  s.rolls.push({ player: s.active, turn: s.turn, sides: 6, results: dice });
  let success = roll >= t.distance - ENGAGEMENT;
  if (!success && hasStrat(s, "repeticion", unitId)) {      // Repetición de mando: se repite la tirada fallada
    [dice, rng] = rollDice(s.rng, 2, 6);
    s.rng = rng;
    roll = dice[0] + dice[1] + bonus;
    s.rolls.push({ player: s.active, turn: s.turn, sides: 6, results: dice });
    success = roll >= t.distance - ENGAGEMENT;
  }
  // Perfectamente adaptado (Flota de invasión): una vez por turno, el portador repite la tirada de carga fallada
  const bearer = formation(s, unitId).find((id) => s.units.find((u) => u.id === id)?.enhancement === "adaptado" && !(s.turnLog.adapted ?? []).includes(id));
  if (!success && bearer) {
    [dice, rng] = rollDice(s.rng, 2, 6);
    s.rng = rng;
    roll = dice[0] + dice[1] + bonus;
    s.rolls.push({ player: s.active, turn: s.turn, sides: 6, results: dice });
    success = roll >= t.distance - ENGAGEMENT;
    s.turnLog.adapted = [...(s.turnLog.adapted ?? []), bearer];
    note(s, "carga", `Perfectamente adaptado: repite la carga`);
  }
  const rec: ChargeRecord = { target: targetId, roll, need: t.need, success };
  note(s, "carga", `${unitName(s, unitId)} carga a ${unitName(s, targetId)}: 2D6 = ${roll} (necesita ${t.need}) — ${success ? "llega" : "no llega"}${hasStrat(s, "repeticion", unitId) ? " · con Repetición de mando" : ""}`);
  s.turnLog.charges = { ...(s.turnLog.charges ?? {}) };
  for (const u of formation(s, unitId)) s.turnLog.charges[u] = rec;     // el líder carga con su escuadra
  if (success) chargeInto(s, unitId, targetId, roll);
  return rec;
}

/** Movimiento de carga con éxito: la formación entra en contacto y resuelve el Martillo de ira. */
export function chargeInto(s: GameState, unitId: string, targetId: string, roll: number) {
  advanceInto(s, unitId, targetId, roll, false, true);
  applyImpact(s, unitId, targetId);
}

/**
 * Mueve cada miniatura de la unidad hacia la miniatura enemiga más cercana del objetivo,
 * como mucho `max` pulgadas, parando en contacto de peana. Sin solapes.
 */
function advanceInto(s: GameState, unitId: string, targetId: string, max: number, onlyFree = false, whole = false) {
  const targets = targetModelsLeft(s, targetId);
  if (!targets.length) return;
  const models = (whole ? formationModels(s, unitId) : unitModels(s, unitId))
    .map((p) => ({ p, d: Math.min(...targets.map((q) => gap(disc(p), disc(q)))) }))
    .sort((a, b) => a.d - b.d || (a.p.id < b.p.id ? -1 : 1));
  const moves = [];
  for (const { p, d } of models) {
    if (onlyFree && d <= CONTACT + 0.01) continue;        // ya en contacto: no se mueve
    const q = targets.reduce((best, x) => (gap(disc(p), disc(x)) < gap(disc(p), disc(best)) ? x : best), targets[0]);
    const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz) || 1;
    const travel = Math.min(max, Math.max(0, d - CONTACT));
    moves.push({ id: p.id, x: p.x + (dx / len) * travel, z: p.z + (dz / len) * travel });
  }
  if (!moves.length) return;
  const fixed = resolveOverlaps(s.pieces, moves, { blocked: (x, z, r) => onForbiddenTerrain(s.terrain, x, z, r + 0.05) !== null });
  const byId = new Map(fixed.map((m) => [m.id, m]));
  for (const p of s.pieces) {
    const m = byId.get(p.id);
    if (m) { p.x = m.x; p.z = m.z; }
  }
}

// --- Combate --------------------------------------------------------------------

export interface FightOptions {
  blocked?: string;
  /** Unidades enemigas trabadas con esta. */
  targets: { unit: string; name: string }[];
  /** Combate arrollador (11.ª, 12.06): no está trabada; se agrupa 3" hacia el objetivo y golpea si llega. */
  overrun?: boolean;
  fought: boolean;
}

/** Unidades que deben combatir antes: las que cargaron con éxito este turno y aún no han combatido. */
export function pendingChargers(s: GameState): string[] {
  return s.units.filter((u) => fightsFirst(s, u.id) && canStillFight(s, u.id)).map((u) => u.id);
}

/**
 * Unidades que aún tienen que combatir esta fase (11.ª: todas las que pueden lo hacen, de los dos
 * bandos): trabadas, sin haber combatido y con algún enemigo al que golpear. Mientras quede alguna,
 * la fase de combate no se cierra.
 */
export function unfought(s: GameState): string[] {
  if (!s.rulesMode || s.phase !== "combate") return [];
  return s.units.filter((u) => canStillFight(s, u.id) && fightOptions(s, u.id).targets.length > 0).map((u) => u.id);
}

/** Golpea primero (11.ª): ha cargado este turno o tiene la habilidad. */
export function fightsFirst(s: GameState, unitId: string): boolean {
  const u = s.units.find((x) => x.id === unitId);
  return !!u && (!!s.turnLog.charges?.[unitId]?.success || DATASHEETS[u.datasheet].abilities.includes("contraataque"));
}

/** ¿Puede combatir aún esta fase? (no ha combatido y está trabada) */
/** Alcance del combate arrollador: agruparse 3" y quedar trabada (2"). */
export const OVERRUN_REACH = 5;

/** Unidades trabadas ahora mismo (al empezar el combate se apuntan: 11.ª, 12.04). */
export function engagedUnits(s: GameState): string[] {
  return s.units.filter((u) => { const ms = unitModels(s, u.id); return ms.length > 0 && engaged(ms, foesOf(s, u.id)); }).map((u) => u.id);
}

/**
 * ¿Puede combatir aún (11.ª, 12.04)? Sin haber combatido, y trabada, o trabada al empezar la fase,
 * o que ha cargado este turno. Si ya no está trabada, combate arrollador (12.06): se agrupa 3"
 * hacia un enemigo a 5" o menos y golpea; si no hay ninguno, no puede.
 */
function canStillFight(s: GameState, unitId: string): boolean {
  if ((s.turnLog.fought ?? []).includes(unitId)) return false;
  const ms = unitModels(s, unitId);
  if (!ms.length) return false;
  if (engaged(ms, foesOf(s, unitId))) return true;
  return overrunEligible(s, unitId) && overrunTargets(s, unitId).length > 0;
}

/** Podía combatir aunque ya no esté trabada: lo estaba al empezar la fase o ha cargado este turno. */
function overrunEligible(s: GameState, unitId: string): boolean {
  return formation(s, unitId).some((id) => (s.turnLog.engagedAtFight ?? []).includes(id) || !!s.turnLog.charges?.[id]?.success);
}

/** Enemigos a los que llega un combate arrollador (a 5" o menos). */
function overrunTargets(s: GameState, unitId: string): string[] {
  const me = s.units.find((u) => u.id === unitId)!, mine = unitModels(s, unitId);
  return s.units.filter((u) => u.faction !== me.faction && unitModels(s, u.id).length && !isGuarded(s, u.id)
    && nearestGap(mine, formationModels(s, u.id)) <= OVERRUN_REACH + 1e-6).map((u) => u.id);
}

/** ¿Combatiría arrollando (sin estar trabada)? */
export function isOverrun(s: GameState, unitId: string): boolean {
  const ms = unitModels(s, unitId);
  return ms.length > 0 && !engaged(ms, foesOf(s, unitId)) && overrunEligible(s, unitId);
}

/**
 * A quién le toca elegir la siguiente unidad que combate (11.ª): empieza el jugador activo y se
 * alternan, primero con las unidades que golpean primero y luego con el resto. Si al que le toca
 * no le queda ninguna, elige el otro.
 */
export function fightPicker(s: GameState): 0 | 1 | null {
  const c = s.turnLog.counter;
  if (c && canStillFight(s, c)) return seatOf(s, s.units.find((u) => u.id === c)!.faction) as 0 | 1;   // Contraofensiva
  const p = (s.turnLog.fightPick ?? s.active) as 0 | 1, o = (1 - p) as 0 | 1;
  const of = (pl: 0 | 1, ff: boolean) => s.units.some((u) => u.faction === factionAt(s, pl) && canStillFight(s, u.id) && (!ff || fightsFirst(s, u.id)));
  if (of(p, true)) return p;
  if (of(o, true)) return o;
  if (of(p, false)) return p;
  if (of(o, false)) return o;
  return null;
}

export function fightOptions(s: GameState, unitId: string): FightOptions {
  const unit = s.units.find((u) => u.id === unitId);
  if (!unit) return { blocked: "Unidad desconocida.", targets: [], fought: false };
  const models = unitModels(s, unitId);
  const fought = (s.turnLog.fought ?? []).includes(unitId);
  if (!models.length) return { blocked: "La unidad ha sido destruida.", targets: [], fought };
  // 11.ª: una unidad unida es un solo objetivo (la escolta con sus personajes)
  // Combate arrollador (12.06): sin estar trabada, a cualquier enemigo a 5" o menos
  const overrun = !fought && isOverrun(s, unitId);
  const targets = (overrun ? overrunTargets(s, unitId) : s.units
    .filter((u) => u.faction !== unit.faction && unitModels(s, u.id).length && !isGuarded(s, u.id) && withinReach(models, formationModels(s, u.id))).map((u) => u.id))
    .map((id) => ({ unit: id, name: attachedName(s, id) }));
  let blocked: string | undefined;
  if (fought) blocked = "Ya ha combatido esta fase.";
  else if (!targets.length) blocked = "No está trabada.";
  else {
    const pick = fightPicker(s);
    const first = pendingChargers(s);
    const c = s.turnLog.counter && canStillFight(s, s.turnLog.counter) ? s.turnLog.counter : null;
    if (c && c !== unitId) blocked = "Contraofensiva: combate antes la unidad elegida.";
    else if (c === unitId) blocked = undefined;
    else if (pick !== null && factionAt(s, pick) !== unit.faction) blocked = "Le toca elegir al rival: se alternan.";
    else if (first.length && !first.includes(unitId)) blocked = "Primero combaten las unidades que golpean primero (han cargado o tienen Golpea primero).";
  }
  return { blocked, targets, fought, ...(overrun ? { overrun: true } : {}) };
}

/** Trabada, o lo bastante cerca como para entrar al agruparse (3" + 2"). */
function withinReach(a: Piece[], b: Piece[]): boolean {
  return nearestGap(a, b) <= ENGAGEMENT + 1e-6;
}

/** Consolidación (11.ª): distancia máxima y alcance para buscar enemigos u objetivos. */
export const CONSOLIDATE = 3;
/** Arrollar (Flota de invasión): movimiento normal en sinapsis si ya no hay a quién trabarse. */
export const OVERRUN_MOVE = 6;
const BASE_CONSOLIDATE = CONSOLIDATE;

/**
 * Consolidación (11.ª), 3": si sigue trabada, hacia el enemigo más cercano; si no, hacia un enemigo
 * a 3" (que queda trabado y podrá combatir); si no, hacia un objetivo a 3". Muta `s`.
 */
export function consolidate(s: GameState, unitId: string) {
  const mine = unitModels(s, unitId);
  if (!mine.length) return;
  // Arrollar (Flota de invasión): 3" más si acaba trabada
  const CONSOLIDATE = BASE_CONSOLIDATE + (hasStrat(s, "arrollar", unitId) ? 3 : 0);
  const foes = s.units.filter((u) => u.faction !== s.units.find((x) => x.id === unitId)!.faction && unitModels(s, u.id).length)
    .map((u) => ({ id: u.id, d: nearestGap(mine, unitModels(s, u.id)) })).sort((a, b) => a.d - b.d);
  const near = foes[0];
  if (near && near.d <= CONSOLIDATE + 1e-6) { advanceInto(s, unitId, near.id, CONSOLIDATE, true); return; }
  // Arrollar (Flota de invasión): en sinapsis y sin enemigos a los que trabarse, un movimiento normal de 6"
  // (hacia el objetivo más cercano si está a tiro; si no, hacia el enemigo más cercano, sin trabarse)
  if (hasStrat(s, "arrollar", unitId) && inSynapse(s, unitId) && !formation(s, unitId).some((id) => isEngaged(s, id))) {
    const cx = mine.reduce((a, p) => a + p.x, 0) / mine.length, cz = mine.reduce((a, p) => a + p.z, 0) / mine.length;
    const o = (s.objectives ?? []).filter((x) => !x.relic).sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))[0];
    const e = near ? unitModels(s, near.id)[0] : undefined;
    const goal = o && Math.hypot(o.x - cx, o.z - cz) <= OVERRUN_MOVE + 3 ? { x: o.x, z: o.z, stop: 2.5 } : e ? { x: e.x, z: e.z, stop: 0 } : o ? { x: o.x, z: o.z, stop: 2.5 } : null;
    if (goal) {
      const moves = mine.map((p) => {
        const dx = goal.x - p.x, dz = goal.z - p.z, len = Math.hypot(dx, dz) || 1;
        const travel = Math.min(OVERRUN_MOVE, Math.max(0, len - goal.stop));
        return { id: p.id, x: p.x + (dx / len) * travel, z: p.z + (dz / len) * travel };
      });
      const enemies = s.pieces.filter((p) => p.faction !== mine[0].faction).map((q) => ({ x: q.x, z: q.z, r: BASE_RADIUS[q.model] + ENGAGEMENT }));
      const fixed = resolveOverlaps(s.pieces, moves, { avoid: () => enemies, blocked: (x, z, r) => onForbiddenTerrain(s.terrain, x, z, r + 0.05) !== null,
        limit: (id) => { const p = mine.find((m) => m.id === id)!; return { x: p.x, z: p.z, max: OVERRUN_MOVE }; } });
      const byId = new Map(fixed.map((m) => [m.id, m]));
      for (const p of s.pieces) { const m = byId.get(p.id); if (m) { p.x = m.x; p.z = m.z; } }
      note(s, "combate", `${unitName(s, unitId)}: Arrollar, movimiento normal de ${OVERRUN_MOVE}" en sinapsis`);
      return;
    }
  }
  // Hacia un objetivo: cada miniatura se acerca al marcador hasta quedar a su alcance
  const obj = (s.objectives ?? []).filter((o) => !o.relic)
    .map((o) => ({ o, d: Math.min(...mine.map((p) => Math.hypot(p.x - o.x, p.z - o.z))) }))
    .filter((x) => x.d <= BASE_CONSOLIDATE + 3 + 1) .sort((a, b) => a.d - b.d)[0];
  if (!obj) return;
  const moves = mine.map((p) => {
    const dx = obj.o.x - p.x, dz = obj.o.z - p.z, len = Math.hypot(dx, dz) || 1;
    const travel = Math.min(BASE_CONSOLIDATE, Math.max(0, len - 2.5));
    return { id: p.id, x: p.x + (dx / len) * travel, z: p.z + (dz / len) * travel };
  });
  const enemies = s.pieces.filter((p) => p.faction !== mine[0].faction).map((e) => ({ x: e.x, z: e.z, r: BASE_RADIUS[e.model] + ENGAGEMENT }));
  const fixed = resolveOverlaps(s.pieces, moves, { avoid: () => enemies, blocked: (x, z, r) => onForbiddenTerrain(s.terrain, x, z, r + 0.05) !== null });
  const byId = new Map(fixed.map((m) => [m.id, m]));
  for (const p of s.pieces) { const m = byId.get(p.id); if (m) { p.x = m.x; p.z = m.z; } }
}

/**
 * Los golpes que daría la unidad combatiendo contra `targetId` (#127): sobre una copia del
 * estado, tras agruparse, quién golpea y con qué arma. Para la vista previa del panel de ataque.
 */
export function fightSteps(s0: GameState, unitId: string, targetId: string) {
  const s = cloneState(s0);
  const o = fightOptions(s, unitId);
  if (o.blocked || !o.targets.some((t) => t.unit === targetId)) return { state: s, steps: [] };
  advanceInto(s, unitId, targetId, PILE_IN, true);
  const members = formation(s, unitId).filter((id) => !(s.turnLog.fought ?? []).includes(id));
  return { state: s, steps: members.flatMap((m) => [...fightGroups(s, m, targetId)].map(([wid, attackers]) => ({ kind: "combate" as const, unit: m, attackers, weapon: WEAPONS[wid], target: targetId }))) };
}

/** Miniaturas que golpean (las trabadas con el objetivo), agrupadas por su arma de combate. */
function fightGroups(s: GameState, unitId: string, targetId: string): Map<string, Piece[]> {
  const ds = DATASHEETS[s.units.find((u) => u.id === unitId)!.datasheet];
  const foes = targetModelsLeft(s, targetId);
  const mine = unitModels(s, unitId);
  // 11.ª: golpea cada miniatura trabada (a 2") con el objetivo
  const front = mine.filter((p) => foes.some((q) => gap(disc(p), disc(q)) <= ENGAGEMENT + 1e-6));
  const groups = new Map<string, Piece[]>();
  const tds = DATASHEETS[s.units.find((u) => u.id === targetId)!.datasheet];
  for (const p of front) for (const wid of meleeWeaponIds(ds, p, tds)) {
    if (!groups.has(wid)) groups.set(wid, []);
    groups.get(wid)!.push(p);
  }
  return groups;
}

/**
 * Combate de una unidad contra otra: agruparse, golpear con cada grupo de armas CC, consolidar.
 * Muta `s` y devuelve los ataques resueltos (uno por arma), o null si no es válido.
 */
export function applyFight(s: GameState, unitId: string, targetId: string): AttackLogEntry[] | null {
  const o = fightOptions(s, unitId);
  if (o.blocked || !o.targets.some((t) => t.unit === targetId)) return null;
  advanceInto(s, unitId, targetId, PILE_IN, true);                       // agruparse (o, arrollando, el agruparse de más)
  if (o.overrun) note(s, "combate", `${unitName(s, unitId)} arrolla hacia ${unitName(s, targetId)}${fightGroups(s, unitId, targetId).size ? "" : ", pero no llega"}`);

  // 11.ª: la unidad unida combate entera. Golpean las miniaturas trabadas con el objetivo, cada
  // unidad de la formación con sus armas de combate
  const members = formation(s, unitId).filter((id) => !(s.turnLog.fought ?? []).includes(id));
  const entries: AttackLogEntry[] = [];
  for (const m of members) {
    for (const [wid, group] of fightGroups(s, m, targetId)) {
      if (!targetModelsLeft(s, targetId).length) break;                 // el objetivo ya cayó
      const alive = group.filter((p) => s.pieces.includes(p));
      if (!alive.length) continue;
      entries.push(performAttack(s, "combate", m, alive, WEAPONS[wid], targetId));
      if (!unitModels(s, m).length) break;                              // una explosión acabó con ella
    }
    // Hora gloriosa: una vez por partida, se gasta la primera vez que combate
    const mu = s.units.find((u) => u.id === m)!;
    if (DATASHEETS[mu.datasheet].abilities.includes("horaGloriosa") && !(mu.spent ?? []).includes("horaGloriosa")) {
      mu.spent = [...(mu.spent ?? []), "horaGloriosa"];
      note(s, "combate", `${unitName(s, m)} vive su hora gloriosa`);
    }
  }
  const me = s.units.find((u) => u.id === unitId)!;
  // Espectáculo horrendo: si destruye la unidad, los enemigos a 6" chequean moral
  if (!targetModelsLeft(s, targetId).length && members.some((m) => DATASHEETS[s.units.find((u) => u.id === m)!.datasheet].abilities.includes("espectaculo"))) {
    const mine = unitModels(s, unitId);
    for (const e of s.units.filter((u) => u.faction !== me.faction && unitModels(s, u.id).some((p) => mine.some((q) => gap(disc(p), disc(q)) <= 6 + 1e-6))))
      battleShockTest(s, e.id, 0, "Espectáculo horrendo");
  }

  // Muerte digna: las que seguían en pie combatían con su unidad; ya se retiran
  releaseDoomed(s, members);
  // Frenesí mortal: las del objetivo que cayeron golpean ahora al atacante y luego se retiran
  const frenzied = formation(s, targetId).concat(s.units.filter((u) => s.turnLog.undying?.[u.id] === "frenesiMortal").map((u) => u.id));
  for (const id of [...new Set(frenzied)]) {
    if (s.turnLog.undying?.[id] !== "frenesiMortal") continue;
    const dead = s.pieces.filter((p) => p.unit === id && p.doomed);
    if (!dead.length) continue;
    const ds = DATASHEETS[s.units.find((u) => u.id === id)!.datasheet];
    const byWeapon = new Map<string, Piece[]>();
    for (const p of dead) for (const w of pieceWeaponIds(ds, p)) if (WEAPONS[w].range === "CC") byWeapon.set(w, [...(byWeapon.get(w) ?? []), p]);
    note(s, "combate", `${unitName(s, id)}: ${dead.length} caídas golpean antes de retirarse (Frenesí mortal)`);
    for (const [w, ps] of byWeapon) { if (!unitModels(s, unitId).length) break; entries.push(performAttack(s, "combate", id, ps, WEAPONS[w], unitId)); }
    releaseDoomed(s, [id]);
  }
  // Exhortación del Estandarte: se gasta la primera vez que combate su unidad
  for (const m of members) { const mu = s.units.find((u) => u.id === m)!; if (mu.enhancement === "estandarte" && !(mu.spent ?? []).includes("exhortacion")) mu.spent = [...(mu.spent ?? []), "exhortacion"]; }
  consolidate(s, unitId);
  s.turnLog.fought = [...(s.turnLog.fought ?? []), ...members.filter((m) => !(s.turnLog.fought ?? []).includes(m)), ...((s.turnLog.fought ?? []).includes(unitId) || members.includes(unitId) ? [] : [unitId])];
  s.turnLog.fightPick = (1 - seatOf(s, me.faction)) as 0 | 1;   // ahora elige el otro
  if (s.turnLog.counter === unitId) delete s.turnLog.counter;
  return entries;
}

/** Retira las miniaturas «caídas pero en pie» (Muerte digna, Frenesí mortal) de estas unidades. */
export function releaseDoomed(s: GameState, unitIds: string[]) {
  for (const id of unitIds) {
    const dead = s.pieces.filter((p) => p.unit === id && p.doomed);
    if (!dead.length) continue;
    s.pieces = s.pieces.filter((p) => !(p.unit === id && p.doomed));
    const u = s.units.find((x) => x.id === id)!;
    recordCasualties(s, (1 - seatOf(s, u.faction)) as 0 | 1, id, dead.length);
    note(s, "baja", `${unitName(s, id)}: se retiran ${dead.length} caída${dead.length === 1 ? "" : "s"}`);
  }
}
