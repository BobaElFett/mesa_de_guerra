import { BASE_RADIUS, BOARD, DEPLOY_DEPTH, GameState, Piece, PLAYERS, TerrainPiece } from "../core/state";
import { DATASHEETS } from "./datasheets";
import { disc, gap, insideTerrain } from "./geometry";
import { note, unitName } from "./history";
import { formation } from "./leaders";
import { controller, Objective, OBJECTIVE_RADIUS, OBJECTIVE_RANGE } from "./missions";
import { isEngaged, unitModels } from "./movement";
import { seen } from "./shooting";

// Acciones y marcadores de operación de la 11.ª (sección 16 y mazo de misiones 2026-27).
//
// Una acción la empieza una unidad en la fase de disparo de su bando, si está en la mesa, no está
// desmoralizada, tiene CO, no está trabada, no ha avanzado ni se ha retirado este turno y no ha
// empezado otra acción este turno. Hasta acabar el turno no puede disparar ni declarar una carga.
// Si mueve (salvo agruparse y consolidar) o sale de la mesa, no la completa. Cada misión primaria
// dice cuándo se completa (al momento o al acabar tu turno, si la unidad controla el objetivo) y
// qué hace: marcar un objetivo, poner un marcador de operación…
//
// Los marcadores de operación solo se quitan como diga la carta que los usa.

export type ActionId = "trampa" | "senuelo" | "barridoSensores" | "triangular" | "vigilar" | "extraer"
  | "asegurarActivo" | "mantenerControl" | "vanguardia" | "sabotaje";

export type MarkerKind = "trampa" | "senuelo" | "triangulado" | "localizar" | "inteligencia" | "enlace";

export interface OpMarker {
  id: string;
  player: 0 | 1;
  kind: MarkerKind;
  x: number;
  z: number;
  /** Objetivo o área (id de escenografía, u «obj:O3» si el área es el propio objetivo). */
  objective?: string;
  area?: string;
}

/** Una acción empezada este turno. */
export interface ActionRun {
  unit: string;
  id: ActionId;
  /** Objetivo, área o unidad enemiga elegida. */
  objective?: string;
  area?: string;
  target?: string;
  /** Hecha (efecto aplicado), fallida (movió o cayó) o en curso. */
  state: "curso" | "hecha" | "fallida";
  player: 0 | 1;
}

/** Lo que se elige al empezar una acción. */
export interface ActionChoice { objective?: string; area?: string; target?: string; label: string }

interface ActionDef {
  name: string;
  text: string;
  /** Desde esta ronda. */
  fromRound?: number;
  /** Una vez por turno (si no, sin límite). */
  once?: boolean;
  /** Si no hay límite: cada unidad que la empieza en la fase, en un objetivo / área distinto. */
  distinct?: "objective" | "area";
  /** Se completa al momento (si no, al acabar tu turno). */
  now?: boolean;
  /** Qué puede elegir esta unidad. */
  choices: (s: GameState, unitId: string, p: 0 | 1) => ActionChoice[];
  /** Al acabar tu turno: ¿se completa? */
  completes?: (s: GameState, run: ActionRun) => boolean;
  /** Efecto al completarse. */
  effect?: (s: GameState, run: ActionRun) => void;
}

// --- Geometría de la misión ------------------------------------------------------------

/** Áreas de escenografía en las que se puede estar (no los contenedores, el búnker ni las barricadas). */
const AREA_KINDS = new Set(["ruina", "ruinaGrande", "crater", "bosque", "colina"]);
export const terrainAreas = (s: GameState) => s.terrain.filter((t) => AREA_KINDS.has(t.kind));

/** ¿Está la miniatura dentro del área? */
const pieceIn = (t: TerrainPiece, p: Piece) => insideTerrain(t, p.x, p.z);
/** Áreas en las que está la unidad (alguna miniatura dentro). */
export function areasOf(s: GameState, unitId: string): string[] {
  const ms = unitModels(s, unitId);
  return terrainAreas(s).filter((t) => ms.some((p) => pieceIn(t, p))).map((t) => t.id);
}
/** ¿Hay alguna miniatura de la unidad / del bando dentro del área (o a alcance, si es un objetivo)? */
export function inArea(s: GameState, area: string, unitId: string): boolean {
  if (area.startsWith("obj:")) {
    const o = (s.objectives ?? []).find((x) => x.id === area.slice(4));
    return !!o && unitInRange(s, unitId, o);
  }
  return areasOf(s, unitId).includes(area);
}
export const unitsInArea = (s: GameState, area: string, faction: "legion" | "swarm") =>
  s.units.filter((u) => u.faction === faction && unitModels(s, u.id).length && inArea(s, area, u.id)).map((u) => u.id);

/** ¿Tiene la unidad alguna miniatura a alcance de este objetivo? */
export function unitInRange(s: GameState, unitId: string, o: Objective): boolean {
  const m = { x: o.x, z: o.z, r: OBJECTIVE_RADIUS };
  return unitModels(s, unitId).some((p) => gap(disc(p), m) <= OBJECTIVE_RANGE + 1e-6);
}
/** ¿«Controla» la unidad el objetivo? (tiene CO a alcance y su bando lo controla) */
export function unitControls(s: GameState, unitId: string, o: Objective): boolean {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || u.shocked || DATASHEETS[u.datasheet].profile.OC <= 0) return false;
  return controller(s, o) === PLAYERS.indexOf(u.faction) && unitInRange(s, unitId, o);
}
/** Zona de despliegue de cada bando (la Legión en z > 0). */
export function inDeployZone(faction: "legion" | "swarm", z: number): boolean {
  const D = BOARD.d / 2;
  return faction === "legion" ? z > D - DEPLOY_DEPTH : z < -D + DEPLOY_DEPTH;
}
/** Territorio: la mitad de la mesa de cada bando. */
export const inTerritory = (faction: "legion" | "swarm", z: number) => (faction === "legion" ? z > 0 : z < 0);

const objs = (s: GameState) => (s.objectives ?? []).filter((o) => !o.relic);
const isHome = (o: Objective, p: 0 | 1) => o.role === "home" && o.home === p;
export const markerNear = (m: OpMarker, o: Objective) => Math.hypot(m.x - o.x, m.z - o.z) <= OBJECTIVE_RANGE + OBJECTIVE_RADIUS + 1e-6;
const markers = (s: GameState) => s.opMarkers ?? [];

/** Pone un marcador de operación (muta `s`). */
export function placeMarker(s: GameState, m: Omit<OpMarker, "id">) {
  s.opMarkers = [...markers(s), { ...m, id: `M${(s.opMarkers?.length ?? 0) + 1}-${s.turn}${s.active}${Math.round(m.x * 10)}` }];
}
export function removeMarker(s: GameState, id: string) {
  s.opMarkers = markers(s).filter((m) => m.id !== id);
}

/** Dónde poner un marcador junto a un objetivo, sin pisar otros. */
function spotNear(s: GameState, o: Objective, p: 0 | 1): [number, number] {
  const n = markers(s).filter((m) => m.objective === o.id).length;
  const a = (p === 0 ? 0.6 : 3.7) + n * 0.9;
  return [o.x + Math.cos(a) * 1.6, o.z + Math.sin(a) * 1.6];
}
function objMarker(s: GameState, run: ActionRun, kind: MarkerKind) {
  const o = objs(s).find((x) => x.id === run.objective)!;
  const [x, z] = spotNear(s, o, run.player);
  placeMarker(s, { player: run.player, kind, x, z, objective: o.id, area: `obj:${o.id}` });
}

// --- Las acciones ------------------------------------------------------------------------

/** Objetivos (sin contar el de casa) a alcance de la unidad. */
const reachable = (s: GameState, unitId: string, p: 0 | 1, f: (o: Objective) => boolean = () => true) =>
  objs(s).filter((o) => !isHome(o, p) && unitInRange(s, unitId, o) && f(o)).map((o) => ({ objective: o.id, label: o.name }));
const controlsIt = (s: GameState, run: ActionRun) => {
  const o = objs(s).find((x) => x.id === run.objective);
  return !!o && formation(s, run.unit).some((id) => unitControls(s, id, o));
};

export const ACTIONS: Record<ActionId, ActionDef> = {
  trampa: {
    name: "Trampa explosiva",
    text: "Al momento: el área de escenografía en la que está (fuera de tu zona) o el objetivo a su alcance queda con trampa y pones un marcador.",
    distinct: "area", now: true,
    choices: (s, unitId, p) => {
      const f = PLAYERS[p];
      const done = new Set(markers(s).filter((m) => m.player === p && m.kind === "trampa").map((m) => m.area));
      const areas = areasOf(s, unitId).map((id) => s.terrain.find((t) => t.id === id)!)
        .filter((t) => !inDeployZone(f, t.z) && !done.has(t.id)).map((t) => ({ area: t.id, label: `${TERRAIN_NAME(t)}` }));
      const ob = reachable(s, unitId, p, (o) => !done.has(`obj:${o.id}`) && !areaWithObjective(s, o)).map((c) => ({ area: `obj:${c.objective}`, label: c.label }));
      return [...areas, ...ob];
    },
    effect: (s, run) => {
      const [x, z] = areaCenter(s, run.area!);
      placeMarker(s, { player: run.player, kind: "trampa", x, z, area: run.area });
    },
  },
  senuelo: {
    name: "Señuelo",
    text: "Al acabar tu turno, si la unidad controla el objetivo: queda con señuelo y pones un marcador.",
    distinct: "objective",
    choices: (s, unitId, p) => reachable(s, unitId, p, (o) => !markers(s).some((m) => m.kind === "senuelo" && m.player === p && m.objective === o.id)),
    completes: controlsIt,
    effect: (s, run) => objMarker(s, run, "senuelo"),
  },
  barridoSensores: {
    name: "Barrido de sensores",
    text: "Al acabar tu turno, si la unidad controla el objetivo central: quita un marcador de operación de la mesa. No se puede empezar si solo queda uno.",
    once: true,
    choices: (s, unitId) => markers(s).length <= 1 ? [] : objs(s).filter((o) => o.role === "central" && unitInRange(s, unitId, o)).map((o) => ({ objective: o.id, label: o.name })),
    completes: controlsIt,
    effect: (s, run) => sweep(s, run.player),
  },
  triangular: {
    name: "Triangular",
    text: "Desde la ronda 2. Al acabar tu turno, si la unidad controla el objetivo: queda triangulado y pones un marcador.",
    fromRound: 2, once: true,
    choices: (s, unitId, p) => reachable(s, unitId, p, (o) => !markers(s).some((m) => m.kind === "triangulado" && m.player === p && m.objective === o.id)),
    completes: controlsIt,
    effect: (s, run) => objMarker(s, run, "triangulado"),
  },
  vigilar: {
    name: "Vigilar",
    text: "Al momento: una unidad enemiga a 18\" o menos y visible queda vigilada hasta acabar el turno.",
    now: true,
    choices: (s, unitId) => {
      const mine = unitModels(s, unitId);
      const done = new Set(s.turnLog.surveilled ?? []);
      return s.units.filter((u) => u.faction !== s.units.find((x) => x.id === unitId)!.faction && !done.has(u.id) && unitModels(s, u.id).length)
        .filter((u) => unitModels(s, u.id).some((b) => mine.some((a) => gap(disc(a), disc(b)) <= 18 + 1e-6 && seen(s, a, b, u.id) !== "oculta")))
        .map((u) => ({ target: u.id, label: DATASHEETS[u.datasheet].name }));
    },
    effect: (s, run) => { s.turnLog.surveilled = [...(s.turnLog.surveilled ?? []), run.target!]; },
  },
  extraer: {
    name: "Extraer información",
    text: "Desde la ronda 2, en un objetivo sin marcador tuyo. Al acabar tu turno, si la unidad lo controla: pones un marcador.",
    fromRound: 2, distinct: "objective",
    choices: (s, unitId, p) => reachable(s, unitId, p, (o) => !markers(s).some((m) => m.player === p && markerNear(m, o))),
    completes: controlsIt,
    effect: (s, run) => objMarker(s, run, "inteligencia"),
  },
  asegurarActivo: {
    name: "Asegurar el activo",
    text: "Al acabar tu turno, si la unidad controla el objetivo: asegura el activo.",
    once: true,
    choices: (s, unitId, p) => reachable(s, unitId, p),
    completes: controlsIt,
  },
  mantenerControl: {
    name: "Mantener el control",
    text: "Al acabar tu turno, si la unidad controla el objetivo central: pones un marcador.",
    once: true,
    choices: (s, unitId) => objs(s).filter((o) => o.role === "central" && unitInRange(s, unitId, o)).map((o) => ({ objective: o.id, label: o.name })),
    completes: controlsIt,
    effect: (s, run) => objMarker(s, run, "enlace"),
  },
  vanguardia: {
    name: "Operación de vanguardia",
    text: "En un área de escenografía del territorio rival. Al acabar tu turno, si no hay enemigos en ella: hecha.",
    once: true,
    choices: (s, unitId, p) => areasOf(s, unitId).map((id) => s.terrain.find((t) => t.id === id)!)
      .filter((t) => inTerritory(PLAYERS[1 - p], t.z)).map((t) => ({ area: t.id, label: TERRAIN_NAME(t) })),
    completes: (s, run) => inArea(s, run.area!, run.unit) && !unitsInArea(s, run.area!, PLAYERS[1 - run.player]).length,
  },
  sabotaje: {
    name: "Sabotaje",
    text: "Al acabar tu turno, si la unidad controla el objetivo: comete sabotaje.",
    distinct: "objective",
    choices: (s, unitId, p) => reachable(s, unitId, p),
    completes: controlsIt,
  },
};

const TERRAIN_NAME = (t: TerrainPiece) => ({ ruina: "Ruina", ruinaGrande: "Ruina grande", crater: "Cráter", bosque: "Bosque", colina: "Colina" } as Record<string, string>)[t.kind] ?? t.kind;
function areaCenter(s: GameState, area: string): [number, number] {
  if (area.startsWith("obj:")) { const o = objs(s).find((x) => x.id === area.slice(4))!; return [o.x + 1.2, o.z + 1.2]; }
  const t = s.terrain.find((x) => x.id === area)!;
  return [t.x, t.z];
}
/** ¿Está el objetivo dentro de un área de escenografía? (entonces su área es esa) */
function areaWithObjective(s: GameState, o: Objective) {
  return terrainAreas(s).some((t) => insideTerrain(t, o.x, o.z));
}
/** Nombre del área para los textos. */
export function areaName(s: GameState, area: string): string {
  if (area.startsWith("obj:")) return objs(s).find((x) => x.id === area.slice(4))?.name ?? area;
  const t = s.terrain.find((x) => x.id === area);
  return t ? TERRAIN_NAME(t) : area;
}
/** ¿Es objetivo el área? (pseudoárea de un objetivo, o un área con un objetivo dentro) */
export function areaIsObjective(s: GameState, area: string): boolean {
  if (area.startsWith("obj:")) return true;
  const t = s.terrain.find((x) => x.id === area);
  return !!t && objs(s).some((o) => insideTerrain(t, o.x, o.z));
}

/**
 * Barrido de sensores: quita un marcador. Con Localizar y negar quieres quedarte con UNO de los
 * tuyos (el del área donde mejor estás); con Extraer la reliquia, con uno solo del rival.
 */
function sweep(s: GameState, p: 0 | 1) {
  const ms = markers(s);
  if (ms.length <= 1) return;
  const mine = PLAYERS[p], theirs = PLAYERS[1 - p];
  const own = ms.filter((m) => m.player === p && m.kind === "localizar");
  const pool = own.length > 1 ? own : ms.filter((m) => m.player !== p).length > 1 ? ms.filter((m) => m.player !== p) : ms;
  // Lo bueno de un marcador: unidades propias en su área y ninguna enemiga; se quita el peor
  const worth = (m: OpMarker) => {
    if (!m.area) return 0;
    return unitsInArea(s, m.area, mine).length * 2 - unitsInArea(s, m.area, theirs).length * 3 - nearest(s, m, mine) / 12;
  };
  const worst = [...pool].sort((a, b) => worth(a) - worth(b))[0];
  removeMarker(s, worst.id);
  note(s, "pv", `Barrido de sensores: se retira un marcador ${worst.player === p ? "propio" : "rival"}${worst.area ? ` (${areaName(s, worst.area)})` : ""}`, p);
  if (s.turnLog.swept === undefined) s.turnLog.swept = [];
  s.turnLog.swept.push(p);
}
function nearest(s: GameState, m: OpMarker, f: "legion" | "swarm") {
  const d = s.pieces.filter((q) => q.faction === f && q.unit).map((q) => Math.hypot(q.x - m.x, q.z - m.z));
  return d.length ? Math.min(...d) : 99;
}

// --- Empezar, cancelar, completar ---------------------------------------------------

export const runs = (s: GameState) => s.turnLog.actions ?? [];
/** ¿Está la unidad (o su formación) haciendo una acción este turno? */
export const performing = (s: GameState, unitId: string) =>
  runs(s).some((r) => r.state !== "fallida" && formation(s, unitId).includes(r.unit));

/** ¿Por qué no puede la unidad empezar ahora esta acción? (null = puede) */
export function actionBlocked(s: GameState, unitId: string, id: ActionId): string | null {
  const u = s.units.find((x) => x.id === unitId);
  if (!u) return "Unidad desconocida.";
  const p = PLAYERS.indexOf(u.faction) as 0 | 1;
  if (!s.rulesMode || s.gameOver) return "Solo en modo reglas.";
  if (p !== s.active) return "No es su turno.";
  if (s.phase !== "disparo") return "Las acciones se empiezan en la fase de disparo.";
  const def = ACTIONS[id];
  if (def.fromRound && s.turn < def.fromRound) return `Desde la ronda ${def.fromRound}.`;
  if (!unitModels(s, unitId).length) return "No está en la mesa.";
  // Pilar táctico (11.ª, Intercessor Squad): trabada o desmoralizada, puede empezar la acción igual
  const mainstay = formation(s, unitId).some((id) => DATASHEETS[s.units.find((x) => x.id === id)!.datasheet].abilities.includes("pilar"));
  if (u.shocked && !mainstay) return "Desmoralizada.";
  if (DATASHEETS[u.datasheet].profile.OC <= 0) return "Sin CO.";
  if (isEngaged(s, unitId) && !mainstay) return "Trabada en combate.";
  const mv = s.turnLog.moves[unitId];
  if (mv?.kind === "avanzar" || mv?.kind === "retirarse") return mv.kind === "avanzar" ? "Ha avanzado este turno." : "Se ha retirado este turno.";
  if (runs(s).some((r) => formation(s, unitId).includes(r.unit))) return "Ya ha empezado una acción este turno.";
  if (def.once && runs(s).some((r) => r.id === id && r.player === p)) return "Una vez por turno.";
  if (!def.choices(s, unitId, p).length) return "No tiene dónde hacerla.";
  return null;
}

/** Opciones que puede elegir ahora (sin las que ya usa otra unidad en esta fase, si deben ser distintas). */
export function actionChoices(s: GameState, unitId: string, id: ActionId): ActionChoice[] {
  const u = s.units.find((x) => x.id === unitId)!;
  const p = PLAYERS.indexOf(u.faction) as 0 | 1;
  const def = ACTIONS[id];
  const used = runs(s).filter((r) => r.id === id && r.player === p);
  return def.choices(s, unitId, p).filter((c) =>
    def.distinct === "objective" ? !used.some((r) => r.objective === c.objective)
      : def.distinct === "area" ? !used.some((r) => r.area === c.area) : true);
}

/** Empieza la acción (muta `s`). Devuelve false si no podía. */
export function startAction(s: GameState, unitId: string, id: ActionId, choice?: Partial<ActionChoice>): boolean {
  if (actionBlocked(s, unitId, id)) return false;
  const opts = actionChoices(s, unitId, id);
  const c = opts.find((o) => (!choice?.objective || o.objective === choice.objective) && (!choice?.area || o.area === choice.area) && (!choice?.target || o.target === choice.target)) ?? (choice ? undefined : opts[0]);
  if (!c) return false;
  const p = PLAYERS.indexOf(s.units.find((x) => x.id === unitId)!.faction) as 0 | 1;
  const run: ActionRun = { unit: unitId, id, objective: c.objective, area: c.area, target: c.target, state: "curso", player: p };
  s.turnLog.actions = [...runs(s), run];
  const mainstay = formation(s, unitId).some((x) => DATASHEETS[s.units.find((y) => y.id === x)!.datasheet].abilities.includes("pilar"));
  note(s, "pv", `${unitName(s, unitId)} empieza la acción ${ACTIONS[id].name}${c.label ? ` (${c.label})` : ""}: ${mainstay ? "este turno no carga (Pilar táctico: puede disparar)" : "este turno no dispara ni carga"}`, p);
  if (ACTIONS[id].now) finish(s, run);
  return true;
}

function finish(s: GameState, run: ActionRun) {
  run.state = "hecha";
  ACTIONS[run.id].effect?.(s, run);
  note(s, "pv", `${unitName(s, run.unit)} completa ${ACTIONS[run.id].name}`, run.player);
}

/** La unidad ha movido (o ha caído): sus acciones en curso fallan. */
export function cancelActions(s: GameState, unitIds: string[]) {
  for (const r of runs(s)) if (r.state === "curso" && unitIds.includes(r.unit)) {
    r.state = "fallida";
    note(s, "pv", `${unitName(s, r.unit)} no completa ${ACTIONS[r.id].name}`, r.player);
  }
}

/** Al acabar el turno (con el control ya decidido): se completan las que se cumplan. */
export function completeActions(s: GameState) {
  for (const r of runs(s)) {
    if (r.state !== "curso") continue;
    if (!unitModels(s, r.unit).length) { r.state = "fallida"; continue; }
    if (ACTIONS[r.id].completes?.(s, r) ?? true) finish(s, r);
    else { r.state = "fallida"; note(s, "pv", `${unitName(s, r.unit)} no completa ${ACTIONS[r.id].name}`, r.player); }
  }
}

/** Acciones completadas este turno (por el jugador y tipo). */
export const completed = (s: GameState, p: 0 | 1, id: ActionId) => runs(s).filter((r) => r.player === p && r.id === id && r.state === "hecha");

/** Localizar y negar: al empezar la batalla, marcadores en 5 áreas fuera de tu zona (las más cercanas a ella). */
export function placeLocateMarkers(s: GameState, p: 0 | 1) {
  const f = PLAYERS[p];
  const homeZ = f === "legion" ? BOARD.d / 2 : -BOARD.d / 2;
  const areas = terrainAreas(s).filter((t) => !inDeployZone(f, t.z)).sort((a, b) => Math.abs(a.z - homeZ) - Math.abs(b.z - homeZ)).slice(0, 5);
  for (const t of areas) placeMarker(s, { player: p, kind: "localizar", x: t.x + (p === 0 ? 0.8 : -0.8), z: t.z, area: t.id });
  if (areas.length) note(s, "pv", `Localizar y negar: ${areas.length} marcadores en ${areas.map((t) => TERRAIN_NAME(t)).join(", ")}`, p);
}

/** Vigilar al enemigo (pasiva): una unidad que acaba de mover a alcance de un objetivo con marcadores rivales los quita. */
export function surveilSweep(s: GameState, p: 0 | 1, moved: string[]) {
  for (const id of moved) for (const o of objs(s)) {
    if (!unitInRange(s, id, o)) continue;
    const gone = markers(s).filter((m) => m.player !== p && markerNear(m, o));
    for (const m of gone) removeMarker(s, m.id);
    if (gone.length) note(s, "pv", `${unitName(s, id)} retira ${gone.length === 1 ? "un marcador rival" : `${gone.length} marcadores rivales`} de ${o.name}`, p);
  }
}

/** ¿Está la unidad entera dentro de un cuarto de mesa, y a más de 6" del centro? Devuelve el cuarto (0–3) o null. */
export function quarterOf(s: GameState, unitId: string): number | null {
  const ms = unitModels(s, unitId);
  if (!ms.length) return null;
  const q = (p: Piece) => (p.x - BASE_RADIUS[p.model] > 0 ? 1 : p.x + BASE_RADIUS[p.model] < 0 ? 0 : -9) + (p.z - BASE_RADIUS[p.model] > 0 ? 2 : p.z + BASE_RADIUS[p.model] < 0 ? 0 : -9);
  const qs = new Set(ms.map(q));
  if (qs.size !== 1) return null;
  const v = [...qs][0];
  if (v < 0) return null;
  if (ms.some((p) => Math.hypot(p.x, p.z) - BASE_RADIUS[p.model] <= 6)) return null;
  return v;
}
