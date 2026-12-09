import { onForbiddenTerrain } from "./geometry";
import { BASE_RADIUS, BOARD, DEPLOY_DEPTH, Faction, GameState, Piece, factionDefAt, capitalize } from "../core/state";
import { DATASHEETS } from "./datasheets";
import { PieceMove } from "../core/commands";
import { resolveOverlaps } from "../core/placement";
import { factionAt, FACTIONS, seatOf } from "../core/state";
import { rollDice } from "../core/rng";
import { formation, formationModels } from "./leaders";
import { note, unitName } from "./history";

// Fase de despliegue: cada bando recoloca sus miniaturas dentro de su zona, sin solapes.

/** Franja de z donde puede estar el centro de una peana de radio `r` del asiento `seat` (el 0, en z > 0). */
export function zoneBand(seat: 0 | 1, r: number): [number, number] {
  const edge = BOARD.d / 2;
  return seat === 0 ? [edge - DEPLOY_DEPTH + r, edge - r] : [-edge + r, -edge + DEPLOY_DEPTH - r];
}

/** Infiltradores (#103): pueden desplegar en su mitad, a más de esto de la línea central. */
export const INFILTRATE_LINE = 6;

const infiltrates = (s: GameState, unit?: string) => {
  const u = unit ? s.units.find((x) => x.id === unit) : undefined;
  return !!u && DATASHEETS[u.datasheet].abilities.includes("infiltrador");
};

/** Franja de z donde puede desplegar esta miniatura (la de su zona o, si se infiltra, su mitad). */
export function pieceBand(s: GameState, p: { faction: Faction; model: Piece["model"]; unit?: string }): [number, number] {
  const r = BASE_RADIUS[p.model];
  const seat = seatOf(s, p.faction);
  if (!infiltrates(s, p.unit)) return zoneBand(seat, r);
  const edge = BOARD.d / 2;
  return seat === 0 ? [INFILTRATE_LINE + r, edge - r] : [-edge + r, -INFILTRATE_LINE - r];
}

export function clampToZone(seat: 0 | 1, r: number, z: number): number {
  const [lo, hi] = zoneBand(seat, r);
  return Math.min(hi, Math.max(lo, z));
}

/** Coloca las miniaturas soltadas: dentro de su zona y sin solapes; las que no caben vuelven. */
export function checkDeploy(s: GameState, moves: PieceMove[]): { moves: PieceMove[]; rejected: string[]; message: string | null } {
  const byId = new Map(s.pieces.map((p) => [p.id, p]));
  const minis = moves.filter((m) => byId.has(m.id));
  let clamped = false;
  const wanted = minis.map((m) => {
    const p = byId.get(m.id)!;
    const [lo, hi] = pieceBand(s, p);
    const z = Math.min(hi, Math.max(lo, m.z));
    if (Math.abs(z - m.z) > 0.01) clamped = true;
    return { ...m, z };
  });
  const rejected: string[] = [];
  const placed = resolveOverlaps(s.pieces, wanted, {
    zBand: (id) => pieceBand(s, byId.get(id)!),
    blocked: (x, z, r) => onForbiddenTerrain(s.terrain, x, z, r + 0.05) !== null,
    rejected,
  });
  const out = placed.filter((m) => !rejected.includes(m.id));
  let message: string | null = null;
  if (rejected.length) message = `No hay sitio en la zona de despliegue (${rejected.length === 1 ? "1 miniatura vuelve" : `${rejected.length} vuelven`} a su sitio).`;
  else if (clamped) message = "Solo dentro de tu zona de despliegue (la franja de tu color); los infiltradores, en tu mitad a más de 6\" del centro.";
  return { moves: out, rejected, message };
}

// --- Despliegue alterno (11.ª, pasos 5 y 8) ---

/** Unidades de este jugador que aún tiene que colocar (la primera de cada formación; sin las de reserva). */
export function pendingDeploy(s: GameState, player: 0 | 1): string[] {
  if (!s.deploy) return [];
  const f = factionAt(s, player);
  return s.units.filter((u) => u.faction === f && !u.reserve && formation(s, u.id)[0] === u.id
    && !s.deploy!.done.includes(u.id) && s.pieces.some((p) => p.unit === u.id)).map((u) => u.id);
}

/**
 * Empieza el despliegue alterno. Atacante y defensor (paso 5): en las misiones asimétricas ya los
 * fija la misión; en las demás se tira 1D6 cada uno (los empates se repiten) y quien gana elige si
 * ataca o defiende (`chooseRole`). Coloca primero el defensor (paso 8).
 */
export function startAlternateDeploy(s: GameState) {
  delete s.roleChoice;
  if (s.defender !== undefined) { beginDeploy(s); return; }
  let winner: 0 | 1 = 0;
  for (let g = 0; g < 20; g++) {
    const [[a, b], rng] = rollDice(s.rng, 2, 6);
    s.rng = rng;
    if (a === b) continue;
    winner = a > b ? 0 : 1;
    note(s, "turno", `Tirada de atacante: ${factionDefAt(s, 0).short} ${a}, ${factionDefAt(s, 1).short} ${b}. Elige ${factionDefAt(s, winner).the} si ataca o defiende`, winner);
    break;
  }
  s.roleChoice = winner;
  s.deploy = { next: null, done: [] };
}

/** Quien ganó la tirada elige: atacar (despliega segundo) o defender (despliega primero). */
export function chooseRole(s: GameState, attack: boolean) {
  if (s.roleChoice === undefined || s.phase !== "despliegue") return;
  const w = s.roleChoice;
  s.defender = attack ? (1 - w) as 0 | 1 : w;
  delete s.roleChoice;
  note(s, "turno", `${capitalize(factionDefAt(s, w).the)} elige ${attack ? "atacar" : "defender"}: despliega primero ${factionDefAt(s, s.defender!).the}`, w);
  beginDeploy(s);
}

function beginDeploy(s: GameState) {
  s.deploy = { next: s.defender!, done: [] };
  advanceDeploy(s, s.defender!);
}

/** A quién le toca: al otro si le quedan unidades; si no, al mismo; si no queda nadie, null. */
function advanceDeploy(s: GameState, prefer: 0 | 1) {
  const d = s.deploy!;
  d.next = pendingDeploy(s, prefer).length ? prefer : pendingDeploy(s, (1 - prefer) as 0 | 1).length ? (1 - prefer) as 0 | 1 : null;
  if (d.next === null) startRedeploy(s);
}

// --- Astucia alienígena (Flota de invasión, 11.ª) ----------------------------------------------------

/** Cuántas unidades puede redesplegar. */
export const CUNNING_UNITS = 3;

/** Tras el despliegue: si un bando lleva Astucia alienígena, puede redesplegar hasta 3 unidades. */
export function startRedeploy(s: GameState) {
  if (s.redeploy !== undefined || !s.rulesMode) return;
  const u = s.units.find((x) => x.enhancement === "astucia");
  if (!u) return;
  const player = seatOf(s, u.faction) as 0 | 1;
  s.redeploy = { player, units: [] };
  note(s, "turno", `Astucia alienígena: ${FACTIONS[u.faction].name} puede redesplegar hasta ${CUNNING_UNITS} unidades (en su zona o a la reserva estratégica)`, player);
}

/** ¿Por qué no puede redesplegar ahora esta unidad? (null = puede) */
export function redeployBlocked(s: GameState, unitId: string): string | null {
  const r = s.redeploy, u = s.units.find((x) => x.id === unitId);
  if (!r || !u || s.phase !== "despliegue" || r.closed) return "Solo tras el despliegue, con Astucia alienígena.";
  if (factionAt(s, r.player) !== u.faction) return "Esa unidad es del rival.";
  const root = formation(s, unitId)[0];
  if (!r.units.includes(root) && r.units.length >= CUNNING_UNITS) return `Ya ha redesplegado ${CUNNING_UNITS} unidades.`;
  return null;
}

/** Anota que la unidad se ha redesplegado (al moverla). */
export function noteRedeploy(s: GameState, unitId: string) {
  if (redeployBlocked(s, unitId)) return;
  const root = formation(s, unitId)[0];
  if (!s.redeploy!.units.includes(root)) s.redeploy!.units.push(root);
}

/** Redespliega la unidad (con su líder) a la reserva estratégica, sin contar el límite de reservas. */
export function redeployToReserve(s: GameState, unitId: string): boolean {
  if (redeployBlocked(s, unitId)) return false;
  const ids = formation(s, unitId);
  if (!s.pieces.some((p) => p.unit && ids.includes(p.unit))) return false;
  noteRedeploy(s, unitId);
  const set = new Set(ids);
  const out = s.pieces.filter((p) => p.unit && set.has(p.unit));
  s.pieces = s.pieces.filter((p) => !p.unit || !set.has(p.unit));
  s.reserves = [...(s.reserves ?? []), ...out];
  for (const u of s.units) if (set.has(u.id)) u.reserve = true;
  note(s, "turno", `Astucia alienígena: ${unitName(s, ids[0])} pasa a la reserva estratégica`, s.redeploy!.player);
  return true;
}

/** ¿Por qué no se puede dar por colocada esta unidad? (null = se puede) */
export function deployUnitBlocked(s: GameState, unitId: string): string | null {
  const d = s.deploy;
  if (!d || s.phase !== "despliegue" || s.gameOver) return "No hay despliegue alterno en curso.";
  if (s.roleChoice !== undefined) return "Antes se elige quién ataca y quién defiende.";
  if (d.next === null) return "Ya están todas desplegadas.";
  const root = formation(s, unitId)[0];
  if (d.done.includes(root)) return "Esa unidad ya está desplegada.";
  if (!pendingDeploy(s, d.next).includes(root)) return `Le toca desplegar ${factionDefAt(s, d.next).to}.`;
  const out = formationModels(s, root).find((p) => { const [lo, hi] = pieceBand(s, p); return p.z < lo - 0.01 || p.z > hi + 0.01; });
  return out ? "Alguna miniatura está fuera de su zona de despliegue." : null;
}

/** Da por colocada la unidad (con su líder) y pasa el turno de despliegue. */
export function deployUnit(s: GameState, unitId: string) {
  if (deployUnitBlocked(s, unitId)) return;
  const root = formation(s, unitId)[0];
  const who = s.deploy!.next!;
  s.deploy!.done.push(root);
  note(s, "turno", `Despliega ${unitName(s, root)}`, who);
  advanceDeploy(s, (1 - who) as 0 | 1);
}
