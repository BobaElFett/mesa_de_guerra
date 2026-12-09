import type { PieceMove } from "../core/commands";
import { BASE_RADIUS, BOARD, GameState, Piece, factionAt, seatOf } from "../core/state";
import { rollDice } from "../core/rng";
import { avgDice, DATASHEETS, Datasheet, pieceWeaponIds, WEAPONS } from "./datasheets";
import { disc, ENGAGEMENT, gap, onForbiddenTerrain } from "./geometry";
import { formation, formationModels } from "./leaders";
import { note, unitName } from "./history";
import { recordCasualties } from "./missions";
import { mortalWounds } from "./eleventh";
import type { ArmyList } from "./armies";

// Transportes (11.ª, sección 18). Una unidad embarcada está fuera de la mesa, guardada como las
// reservas (`s.reserves`, `unit.reserve`) y con `unit.embarkedIn`: así nada la cuenta para los
// objetivos, no se la puede elegir como blanco y no hace nada hasta que desembarca.
//   · Embarcar (18.02): tras un movimiento normal, de avance o de retirada, con todas sus
//     miniaturas a 3" o menos del transporte, si no se ha colocado en la mesa este turno y cabe.
//   · Desembarcar (18.03–18.04), en el movimiento de su bando, si el transporte no ha avanzado ni
//     se ha retirado esta fase y la unidad no ha embarcado en ella:
//       – rápido (el transporte ha movido): a 3"; luego no mueve ni carga este turno;
//       – táctico (el transporte está quieto): a 3"; luego hace su movimiento normal o de avance;
//       – de combate (no cabe sin trabarse): a 6", tirada de peligro, puede quedar trabada con lo
//         que traba al transporte; acobardada y sin cargar este turno.
//   · Desembarco de emergencia (18.05): al caer el transporte, cada unidad hace una tirada de
//     peligro y se coloca a 6" o menos, lo más cerca posible; las que no caben, caen. Acobardada
//     y sin cargar este turno.

export const EMBARK_RANGE = 3;
export const DISEMBARK_RANGE = 3;
export const COMBAT_DISEMBARK_RANGE = 6;

export type DisembarkMode = "rapido" | "tactico" | "combate";
export const DISEMBARK_NAME: Record<DisembarkMode, string> = { rapido: "rápido", tactico: "táctico", combate: "de combate" };

/** ¿Puede subir a este tipo de transporte? (11.ª: infantería de la Legión, sin armadura pesada, retrorreactores ni de abordaje) */
export function canRide(ds: Datasheet, tds?: Datasheet): boolean {
  const ts = tds ? [tds] : Object.values(DATASHEETS).filter((t) => t.transport && t.faction === ds.faction);
  return ts.some((t) => rides(ds, t));
}

/** Si esta hoja puede subir a ese transporte: los de `riders` (y personajes de infantería si admite) o, sin lista, la infantería de la Legión sin armadura pesada. */
function rides(ds: Datasheet, t: Datasheet): boolean {
  const tr = t.transport;
  if (!tr || t.faction !== ds.faction) return false;
  if (!tr.riders) return ds.type === "infanteria" && !["pesado", "exterminador", "saltador"].includes(ds.model);
  return tr.riders.includes(ds.id) || (!!tr.characters && !!ds.character && ds.type === "infanteria");
}

const isTransportSheet = (ds: Datasheet | undefined) => !!ds?.transport;

// --- En la lista -------------------------------------------------------------------------

/** Miniaturas que suben con esta entrada (la escuadra y sus personajes unidos). */
function entryModels(list: ArmyList, i: number): number {
  return list.units[i].models + list.units.reduce((n, u) => n + (u.leads === i ? u.models : 0), 0);
}

/** Errores de transportes en una lista (11.ª, 18.01): cabe, puede subir y cada transporte lleva a alguien. */
export function transportErrors(list: ArmyList): string[] {
  const errs: string[] = [];
  const load = new Map<number, number>();
  list.units.forEach((u, i) => {
    if (u.embark === undefined) return;
    const ds = DATASHEETS[u.datasheet], t = list.units[u.embark];
    const tds = t && DATASHEETS[t.datasheet];
    if (!ds) return;
    if (u.leads !== undefined) { errs.push(`${ds.name}: un personaje unido sube con su escuadra.`); return; }
    if (!t || !isTransportSheet(tds)) { errs.push(`${ds.name}: ese transporte no existe.`); return; }
    if (!canRide(ds, tds) || list.units.some((c) => c.leads === i && !canRide(DATASHEETS[c.datasheet], tds))) { errs.push(`${ds.name} no cabe en un ${tds!.name}.`); return; }
    if (u.reserve || t.reserve) errs.push(`${ds.name}: una unidad embarcada no empieza en reserva (ni su transporte).`);
    load.set(u.embark, (load.get(u.embark) ?? 0) + entryModels(list, i));
  });
  list.units.forEach((t, i) => {
    const tds = DATASHEETS[t.datasheet];
    if (!isTransportSheet(tds)) return;
    const n = load.get(i) ?? 0;
    if (n > tds.transport!.capacity) errs.push(`${tds.name}: lleva ${n} miniaturas y caben ${tds.transport!.capacity}.`);
    if (!n) errs.push(`${tds.name}: un transporte tiene que empezar con alguna unidad dentro.`);
  });
  return errs;
}

// --- En la partida ------------------------------------------------------------------------

export const isTransport = (s: GameState, unitId: string) => isTransportSheet(DATASHEETS[s.units.find((u) => u.id === unitId)?.datasheet ?? "capitan"]) && !!s.units.find((u) => u.id === unitId);
export const embarkedIn = (s: GameState, unitId: string) => s.units.find((u) => u.id === unitId)?.embarkedIn;

/** Unidades dentro de este transporte (la primera de cada formación). */
export function passengers(s: GameState, transportId: string): string[] {
  return s.units.filter((u) => u.embarkedIn === transportId && !(u.attachedTo && s.units.find((x) => x.id === u.attachedTo)?.embarkedIn === transportId)).map((u) => u.id);
}

/** Miniaturas que lleva dentro. */
export const load = (s: GameState, transportId: string) =>
  (s.reserves ?? []).filter((p) => p.unit && s.units.find((u) => u.id === p.unit)?.embarkedIn === transportId).length;

export const capacityOf = (s: GameState, transportId: string) => DATASHEETS[s.units.find((u) => u.id === transportId)!.datasheet].transport?.capacity ?? 0;

/** La formación entera (escuadra y personajes) de una unidad embarcada. */
function embarkedGroup(s: GameState, unitId: string): string[] {
  const u = s.units.find((x) => x.id === unitId)!;
  const root = u.attachedTo && s.units.find((x) => x.id === u.attachedTo)?.embarkedIn === u.embarkedIn ? u.attachedTo : unitId;
  return [root, ...s.units.filter((x) => x.attachedTo === root && x.embarkedIn === u.embarkedIn).map((x) => x.id)];
}

/** Al preparar la partida: estas unidades (con sus personajes) empiezan dentro del transporte. */
export function embarkAtStart(s: GameState, unitIds: string[], transportId: string) {
  const set = new Set(unitIds.flatMap((id) => [id, ...s.units.filter((u) => u.attachedTo === id).map((u) => u.id)]));
  const out = s.pieces.filter((p) => p.unit && set.has(p.unit));
  s.pieces = s.pieces.filter((p) => !p.unit || !set.has(p.unit));
  s.reserves = [...(s.reserves ?? []), ...out];
  for (const u of s.units) if (set.has(u.id)) { u.reserve = true; u.embarkedIn = transportId; }
}

/** Transportes a los que puede subir ahora esta unidad (y por qué no, si no hay ninguno). */
export function embarkOptions(s: GameState, unitId: string): { transports: string[]; blocked?: string } {
  const root = formation(s, unitId)[0];
  const u = s.units.find((x) => x.id === root);
  if (!u || !s.rulesMode || s.gameOver) return { transports: [], blocked: "Solo en modo reglas." };
  if (u.faction !== factionAt(s, s.active) || s.phase !== "movimiento") return { transports: [], blocked: "Se embarca en el movimiento de su bando." };
  if (s.turn < 1) return { transports: [], blocked: "Desde la ronda 1." };
  const ids = formation(s, root);
  if (ids.some((id) => !canRide(DATASHEETS[s.units.find((x) => x.id === id)!.datasheet]))) return { transports: [], blocked: "No cabe en un transporte." };
  const mv = s.turnLog.moves[root];
  if (!mv || !["normal", "avanzar", "retirarse"].includes(mv.kind)) return { transports: [], blocked: "Antes tiene que moverse (normal, de avance o retirada)." };
  if (mv.arrived || s.turnLog.disembarked?.[root]) return { transports: [], blocked: "Se ha colocado en la mesa este turno." };
  const ms = formationModels(s, root);
  const n = ms.length;
  const out = s.units.filter((t) => t.faction === u.faction && isTransportSheet(DATASHEETS[t.datasheet]) && s.pieces.some((p) => p.unit === t.id)
    && ids.every((id) => canRide(DATASHEETS[s.units.find((x) => x.id === id)!.datasheet], DATASHEETS[t.datasheet]))
    && capacityOf(s, t.id) - load(s, t.id) >= n
    && ms.every((m) => s.pieces.filter((p) => p.unit === t.id).some((tp) => gap(disc(m), disc(tp)) <= EMBARK_RANGE + 1e-6)))
    .map((t) => t.id);
  return out.length ? { transports: out } : { transports: [], blocked: `Toda la unidad a ${EMBARK_RANGE}" o menos de un transporte con sitio.` };
}

/** Sube la unidad (con sus personajes) al transporte. */
export function embark(s: GameState, unitId: string, transportId: string): boolean {
  if (!embarkOptions(s, unitId).transports.includes(transportId)) return false;
  const root = formation(s, unitId)[0];
  const ids = formation(s, root);
  const set = new Set(ids);
  const out = s.pieces.filter((p) => p.unit && set.has(p.unit));
  s.pieces = s.pieces.filter((p) => !p.unit || !set.has(p.unit));
  s.reserves = [...(s.reserves ?? []), ...out.map((p) => ({ ...p }))];
  for (const id of ids) { const u = s.units.find((x) => x.id === id)!; u.reserve = true; u.embarkedIn = transportId; }
  s.turnLog.embarked = [...(s.turnLog.embarked ?? []), root];
  note(s, "mover", `${unitName(s, root)} embarca en ${unitName(s, transportId)}`);
  return true;
}

/** Cómo desembarcaría ahora (o por qué no puede). */
export function disembarkMode(s: GameState, unitId: string): { mode?: DisembarkMode; blocked?: string } {
  const u = s.units.find((x) => x.id === unitId);
  const t = u?.embarkedIn;
  if (!u || !t) return { blocked: "No está embarcada." };
  if (!s.rulesMode || s.gameOver) return { blocked: "Solo en modo reglas." };
  if (u.faction !== factionAt(s, s.active) || s.phase !== "movimiento") return { blocked: "Se desembarca en el movimiento de su bando." };
  if (!s.pieces.some((p) => p.unit === t)) return { blocked: "El transporte no está en la mesa." };
  if ((s.turnLog.embarked ?? []).includes(embarkedGroup(s, unitId)[0])) return { blocked: "Ha embarcado en esta fase." };
  const tm = s.turnLog.moves[t];
  if (tm && (tm.kind === "avanzar" || tm.kind === "retirarse")) return { blocked: "El transporte ha avanzado o se ha retirado: este turno no se baja." };
  if (tm && (tm.kind === "normal" || tm.arrived)) return { mode: "rapido" };
  // Quieto: táctico si cabe a 3" sin trabarse; si no, de combate
  return { mode: canFitUnengaged(s, unitId) ? "tactico" : "combate" };
}

const enemiesOf = (s: GameState, unitId: string) => {
  const f = s.units.find((u) => u.id === unitId)!.faction;
  return s.pieces.filter((p) => p.faction !== f);
};

/** ¿Hay sitio a 3" del transporte, fuera del alcance de trabamiento de los enemigos? */
function canFitUnengaged(s: GameState, unitId: string): boolean {
  const t = s.pieces.find((p) => p.unit === embarkedIn(s, unitId));
  if (!t) return false;
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2, d = BASE_RADIUS[t.model] + 2;
    if (disembarkPlacement(s, unitId, t.x + Math.sin(ang) * d, t.z + Math.cos(ang) * d, "tactico")) return true;
  }
  return false;
}

/**
 * Huecos alrededor del casco para `models`: en anillos (de dentro afuera) hasta `range` del transporte,
 * los más cercanos a (x, z) primero; sin solapes, dentro de la mesa, fuera de la escenografía sólida y,
 * si `avoidFoes`, fuera del alcance de trabamiento de los enemigos. Devuelve los que encuentra.
 */
function ringSlots(s: GameState, models: Piece[], hull: { x: number; z: number; r: number }, range: number, x: number, z: number, foes: Piece[] | null): PieceMove[] {
  const r = Math.max(...models.map((p) => BASE_RADIUS[p.model]));
  const step = 2 * r + 0.15;
  const slots: { x: number; z: number; d: number }[] = [];
  for (let k = 0; ; k++) {
    const rad = hull.r + r + 0.1 + k * step;
    if (rad - r - hull.r > range + 1e-6) break;
    const n = Math.max(6, Math.floor((2 * Math.PI * rad) / step));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k * 0.37;
      const sx = hull.x + Math.sin(a) * rad, sz = hull.z + Math.cos(a) * rad;
      slots.push({ x: sx, z: sz, d: Math.hypot(sx - x, sz - z) });
    }
  }
  slots.sort((a, b) => a.d - b.d);
  const taken: { x: number; z: number; r: number }[] = [];
  const others = s.pieces.map(disc);
  const out: PieceMove[] = [];
  for (const m of models) {
    const mr = BASE_RADIUS[m.model];
    const slot = slots.find((q) => {
      const d = { x: q.x, z: q.z, r: mr };
      if (Math.abs(q.x) > BOARD.w / 2 - mr || Math.abs(q.z) > BOARD.d / 2 - mr) return false;
      if (gap(d, hull) > range + 1e-6) return false;
      if (onForbiddenTerrain(s.terrain, q.x, q.z, mr + 0.05)) return false;
      if (others.some((o) => gap(d, o) < 0.02) || taken.some((o) => gap(d, o) < 0.02)) return false;
      if (foes && foes.some((f) => gap(d, disc(f)) <= ENGAGEMENT + 1e-6)) return false;
      return true;
    });
    if (!slot) continue;
    taken.push({ x: slot.x, z: slot.z, r: mr });
    out.push({ id: m.id, x: slot.x, z: slot.z });
  }
  return out;
}

/**
 * Dónde quedarían las miniaturas si desembarca hacia (x, z): alrededor del casco, enteras a 3"
 * (6" de combate) o menos, sin solapes ni escenografía y, salvo de combate, fuera del alcance de
 * trabamiento de los enemigos; las más cercanas al punto elegido. null si no caben todas.
 */
export function disembarkPlacement(s: GameState, unitId: string, x: number, z: number, mode: DisembarkMode): PieceMove[] | null {
  const group = new Set(embarkedGroup(s, unitId));
  const models = (s.reserves ?? []).filter((p) => p.unit && group.has(p.unit));
  const tp = s.pieces.find((p) => p.unit === embarkedIn(s, unitId));
  if (!models.length || !tp) return null;
  const range = mode === "combate" ? COMBAT_DISEMBARK_RANGE : DISEMBARK_RANGE;
  // De combate: solo puede quedar trabada con lo que traba al transporte
  const ok = mode === "combate" ? engagedWithTransport(s, unitId) : new Set<string>();
  const placed = ringSlots(s, models, disc(tp), range, x, z, enemiesOf(s, unitId).filter((e) => !ok.has(e.unit!)));
  return placed.length === models.length ? placed : null;
}

/**
 * Tiradas de peligro (11.ª, 06.03): cada una es 1D6 y falla con 1–2: 1 herida mortal a la unidad (3
 * si son todo vehículos o monstruos). Los desembarcos de combate y de emergencia piden una por
 * miniatura (18.04, 18.05), todas a la vez.
 */
export function hazardRoll(s: GameState, unitId: string, why: string, rolls = 1) {
  const ids = formation(s, unitId);
  const big = ids.every((id) => ["vehiculo", "monstruo"].includes(DATASHEETS[s.units.find((u) => u.id === id)!.datasheet].type));
  const [ds, rng] = rollDice(s.rng, rolls, 6);
  s.rng = rng;
  s.rolls.push({ player: seatOf(s, s.units.find((u) => u.id === unitId)!.faction) as 0 | 1, turn: s.turn, sides: 6, results: ds });
  const failed = ds.filter((d) => d <= 2).length;
  const shown = ds.length > 8 ? `${ds.length} dados` : ds.join(", ");
  if (!failed) { note(s, "mover", `${unitName(s, unitId)}: ${rolls > 1 ? "tiradas" : "tirada"} de peligro (${why}) superadas (${shown})`); return; }
  mortalWounds(s, unitId, failed * (big ? 3 : 1), `${rolls > 1 ? `${failed} de ${rolls} tiradas` : "tirada"} de peligro, ${why}: ${shown}`);
}

/** Enemigos con los que está trabado el transporte (con ellos sí puede quedar trabado un desembarco de combate). */
function engagedWithTransport(s: GameState, unitId: string): Set<string> {
  const tp = s.pieces.filter((p) => p.unit === embarkedIn(s, unitId));
  return new Set(enemiesOf(s, unitId).filter((e) => tp.some((t) => gap(disc(e), disc(t)) <= ENGAGEMENT + 1e-6)).map((e) => e.unit!));
}

/** Pone en la mesa las miniaturas embarcadas en `moves` y quita la marca de embarcadas. */
function landGroup(s: GameState, ids: string[], moves: PieceMove[]) {
  const at = new Map(moves.map((m) => [m.id, m]));
  const set = new Set(ids);
  const landing = (s.reserves ?? []).filter((p) => p.unit && set.has(p.unit) && at.has(p.id)).map((p) => ({ ...p, x: at.get(p.id)!.x, z: at.get(p.id)!.z }));
  const lost = (s.reserves ?? []).filter((p) => p.unit && set.has(p.unit) && !at.has(p.id));
  s.reserves = (s.reserves ?? []).filter((p) => !p.unit || !set.has(p.unit));
  s.pieces = [...s.pieces, ...landing];
  for (const id of ids) { const u = s.units.find((x) => x.id === id)!; u.reserve = false; delete u.embarkedIn; }
  for (const p of landing) s.turnLog.origins[p.id] = [p.x, p.z];
  return { landing, lost };
}

/** Desembarca con centro en (x, z). Devuelve false si no se puede. */
export function disembark(s: GameState, unitId: string, x: number, z: number): boolean {
  const { mode } = disembarkMode(s, unitId);
  if (!mode) return false;
  const moves = disembarkPlacement(s, unitId, x, z, mode);
  if (!moves) return false;
  const ids = embarkedGroup(s, unitId), root = ids[0], t = embarkedIn(s, unitId)!;
  landGroup(s, ids, moves);
  s.turnLog.disembarked = { ...(s.turnLog.disembarked ?? {}), [root]: mode };
  note(s, "mover", `${unitName(s, root)} desembarca de ${unitName(s, t)} (${DISEMBARK_NAME[mode]})`);
  if (mode === "tactico") return true;                     // luego hace su movimiento normal o de avance
  // Rápido y de combate: ya ha movido este turno y no carga
  for (const id of ids) s.turnLog.moves[id] = { kind: "normal" };
  s.turnLog.noCharge = [...(s.turnLog.noCharge ?? []), ...ids];
  if (mode === "combate") {
    hazardRoll(s, root, "desembarco de combate", formationModels(s, root).length);
    for (const id of ids) s.units.find((u) => u.id === id)!.shocked = true;
  }
  return true;
}

/**
 * Desembarco de emergencia (11.ª, 18.05): al caer el transporte (`at`, ya fuera de la mesa), cada
 * unidad embarcada hace una tirada de peligro y se coloca a 6" o menos, lo más cerca posible (si no
 * cabe sin trabarse, trabada); las miniaturas que no caben, caen. Acobardada y sin cargar este turno.
 */
export function emergencyDisembark(s: GameState, transportId: string, at: Piece) {
  for (const root of passengers(s, transportId)) {
    const ids = embarkedGroup(s, root);
    const models = (s.reserves ?? []).filter((p) => p.unit && ids.includes(p.unit));
    const hull = disc(at);
    let placed = ringSlots(s, models, hull, COMBAT_DISEMBARK_RANGE, at.x, at.z, enemiesOf(s, root));
    if (placed.length < models.length) {
      const more = ringSlots(s, models, hull, COMBAT_DISEMBARK_RANGE, at.x, at.z, null);
      if (more.length > placed.length) placed = more;
    }
    const { lost } = landGroup(s, ids, placed);
    note(s, "baja", `${unitName(s, root)} sale a la fuerza de ${unitName(s, transportId)}, que ha caído${lost.length ? `: ${lost.length} no caben y caen` : ""}`);
    const opp = (1 - seatOf(s, s.units.find((u) => u.id === root)!.faction)) as 0 | 1;
    for (const id of ids) { const n = lost.filter((p) => p.unit === id).length; if (n) recordCasualties(s, opp, id, n); }
    s.turnLog.noCharge = [...(s.turnLog.noCharge ?? []), ...ids];
    if (formationModels(s, root).length) {
      hazardRoll(s, root, "desembarco de emergencia", models.length);   // una por cada una que iba dentro
      for (const id of ids) s.units.find((u) => u.id === id)!.shocked = true;
    }
  }
}

// --- Plataforma de tiro (11.ª, 24.14) --------------------------------------------------
// Cuando el transporte dispara con alguien dentro, hasta X miniaturas embarcadas le prestan una
// arma a distancia cada una (aquí, la mejor de cada una y las X mejores): el transporte las
// tiene además de las suyas, con el alcance y la línea de visión del casco. Las embarcadas no
// disparan este turno (dentro no pueden de todas formas).

/** Valor aproximado de un arma a distancia para elegir cuáles presta (ataques × daño × fuerza y FP). */
const weaponValue = (id: string) => {
  const w = WEAPONS[id];
  if (!w || w.range === "CC") return 0;
  return avgDice(w.attacks) * avgDice(w.damage) * (w.strength / 4) * (1 + Math.max(0, -w.ap) * 0.3) * Math.min(1, (w.range as number) / 24);
};

/** Las armas que prestan los de dentro (ids, repetidos si hay varias iguales). */
export function firingDeckWeapons(s: GameState, transportId: string): string[] {
  const t = s.units.find((u) => u.id === transportId);
  const x = t ? DATASHEETS[t.datasheet].transport?.firingDeck ?? 0 : 0;
  if (!x) return [];
  const inside = new Set(s.units.filter((u) => u.embarkedIn === transportId).map((u) => u.id));
  const best = (s.reserves ?? []).filter((p) => p.unit && inside.has(p.unit)).map((p) => {
    const ds = DATASHEETS[s.units.find((u) => u.id === p.unit)!.datasheet];
    const ids = pieceWeaponIds(ds, p).filter((id) => WEAPONS[id] && WEAPONS[id].range !== "CC");
    return ids.sort((a, b) => weaponValue(b) - weaponValue(a))[0];
  }).filter((id): id is string => !!id);
  return best.sort((a, b) => weaponValue(b) - weaponValue(a)).slice(0, x);
}
