import { rollDice } from "../core/rng";
import { necronOc } from "./necrons54";
import { attachedGroup } from "./leaders";
import { onUnitDestroyed } from "./primaries";
import { ledBy } from "./leaders";
import { unitCost } from "./datasheets";
import { note } from "./history";
import { BASE_RADIUS, Faction, GameState, factionAt, seatOf, FACTIONS } from "../core/state";
import { DATASHEETS, unitPoints } from "./datasheets";
import { gap } from "./geometry";

// Misiones (#33–#35): objetivos en la mesa, quién los controla y los puntos de victoria (PV).
//  - Control: cada miniatura a 3" o menos del marcador (borde con borde) suma el CO de su unidad
//    (0 si está desmoralizada). Lo controla el bando que sume más; con empate, nadie.
//  - Se puntúa al final del turno de cada jugador desde la ronda 2, según la misión.
//  - Tras la ronda 5 gana quien tenga más PV.

export type MissionId = "disposicion" | "tomar" | "corazon" | "caza" | "reliquia" | "asalto" | "serpiente";

export const OBJECTIVE_RADIUS = 0.79;   // marcador de 40 mm
export const OBJECTIVE_RANGE = 3;

export interface Objective {
  id: string;
  x: number;
  z: number;
  /** PV que da controlarlo al final del turno. */
  vp: number;
  /** Nombre corto (A, B…; «Corazón»). */
  name: string;
  /** Misión Reliquia (#64): se puede recoger y llevar. */
  relic?: boolean;
  /** Unidad que la lleva. */
  carrier?: string | null;
  /** Asegurado por este jugador (Alzar el estandarte, 11.ª). */
  secured?: 0 | 1;
  /**
   * 11.ª: quién lo controla, decidido al acabar cada fase y cada turno (null = nadie). Sin
   * decidir aún (al empezar la batalla) no es de nadie.
   */
  ctrl?: 0 | 1 | null;
  /** Papel en las misiones de la 11.ª: el objetivo de casa de un jugador, central o de expansión. */
  role?: "central" | "expansion" | "home";
  /** De quién es el objetivo de casa. */
  home?: 0 | 1;
}

export interface VpEntry {
  turn: number;
  player: 0 | 1;
  vp: number;
  why: string;
}

export interface KillEntry {
  turn: number;
  /** Jugador que la destruyó. */
  by: 0 | 1;
  unit: string;
  /** Jugador activo cuando cayó (para saber si fue en el turno de quien la destruyó). */
  during?: 0 | 1;
  /** Unidad que la destruyó (si fue una unidad) y si estaba a alcance de un objetivo. */
  killer?: string;
  killerOnObjective?: boolean;
  /** Parte de una unidad unida destruida (la entrada principal es la de su escolta): no cuenta aparte. */
  part?: boolean;
}

export interface Mission {
  id: MissionId;
  name: string;
  summary: string;
  /** Objetivos (la mitad; el resto es su simétrico respecto al centro, salvo los del centro). */
  objectives: { x: number; z: number; vp: number; name: string; relic?: boolean; role?: Objective["role"]; home?: 0 | 1 }[];
  /** Tope de PV por objetivos en cada turno. */
  capPerTurn: number;
  /** PV por bajas: 1 por cada `per` puntos de miniaturas enemigas eliminadas (cada una vale lo que cuesta su unidad entre sus miniaturas). */
  killVp?: { per: number };
  /** Cuándo puntúan los objetivos: al empezar tu turno (tras la moral), al acabarlo, o según la misión primaria (11.ª). */
  scoreAt: "inicio" | "final" | "primaria";
  /**
   * Misión asimétrica (#90): un bando defiende (lo decide la semilla de la partida). Los
   * objetivos están escritos para un defensor en la mitad del Enjambre (z < 0) y se reflejan si
   * defiende la Legión. Cada objetivo da `attacker` PV al atacante y `defender` al defensor.
   */
  asym?: { attacker: number; defender: number; defenderCap: number };
  /** PV por destruir cada personaje enemigo (#106). */
  characterVp?: number;
}

export const FIRST_SCORING_ROUND = 2;

export const MISSIONS: Record<MissionId, Mission> = {
  disposicion: {
    id: "disposicion", name: "Disposición de fuerzas (11.ª)",
    summary: "Como en la 11.ª: cada bando elige en secreto una disposición de fuerzas y la de su rival le dice su misión primaria. Un objetivo de casa en cada zona de despliegue, dos de expansión en los flancos y uno central (dos, separados 12\", con un 6 en un D6). El control se decide al acabar cada fase y cada turno. Misión primaria: hasta 45 PV, 15 por ronda. Algunas primarias tienen una acción (en la fase de disparo, a cambio de no disparar ni cargar ese turno) y marcadores de operación.",
    objectives: [
      { x: 0, z: 0, vp: 5, name: "Centro", role: "central" },
      { x: -20, z: 5, vp: 5, name: "Flanco oeste", role: "expansion" }, { x: 20, z: -5, vp: 5, name: "Flanco este", role: "expansion" },
      { x: -10, z: 16, vp: 5, name: "Casa Legión", role: "home", home: 0 }, { x: 10, z: -16, vp: 5, name: "Casa Enjambre", role: "home", home: 1 },
    ],
    // vp: lo que vale cada objetivo para la IA (los PV los da la misión primaria)
    capPerTurn: 15, scoreAt: "primaria",
  },
  tomar: {
    id: "tomar", name: "Toma y mantén",
    summary: "Cinco objetivos: uno en cada zona de despliegue, dos en los flancos y el búnker del centro. Al empezar tu turno (desde la ronda 2): 5 PV por cada objetivo que controles, hasta 15. Hay que aguantarlos durante el turno rival.",
    objectives: [
      { x: 0, z: 0, vp: 5, name: "Centro" },
      { x: -20, z: 5, vp: 5, name: "Flanco oeste" }, { x: 20, z: -5, vp: 5, name: "Flanco este" },
      { x: -10, z: 16, vp: 5, name: "Base Legión" }, { x: 10, z: -16, vp: 5, name: "Base Enjambre" },
    ],
    capPerTurn: 15, scoreAt: "inicio",
  },
  corazon: {
    id: "corazon", name: "Corazón del frente",
    summary: "Tres objetivos en la línea central; el búnker del centro vale el doble. Al empezar tu turno (desde la ronda 2): 4 PV por cada flanco y 8 por el Corazón.",
    objectives: [
      { x: 0, z: 0, vp: 8, name: "Corazón" },
      { x: -20, z: 0, vp: 4, name: "Flanco oeste" }, { x: 20, z: 0, vp: 4, name: "Flanco este" },
    ],
    capPerTurn: 16, scoreAt: "inicio",
  },
  caza: {
    id: "caza", name: "Caza de presas",
    summary: "Lo que cuenta son las bajas: 1 PV por cada 20 puntos de miniaturas enemigas eliminadas (cada miniatura vale lo que cuesta su unidad entre sus miniaturas). Además, cuatro objetivos en tierra de nadie dan 3 PV cada uno al final de tu turno (desde la ronda 2, hasta 9).",
    objectives: [
      { x: -12, z: 4, vp: 3, name: "A" }, { x: 12, z: -4, vp: 3, name: "B" },
      { x: -4, z: -6, vp: 3, name: "C" }, { x: 4, z: 6, vp: 3, name: "D" },
    ],
    capPerTurn: 9, scoreAt: "final",
    killVp: { per: 20 },
  },
  reliquia: {
    id: "reliquia", name: "Reliquia",
    summary: "Una reliquia en el centro. La recoge la unidad que acabe con una miniatura a 1\" de ella (sin enemigos tan cerca); las bestias y vehículos grandes no pueden. Si su portador muere, cae donde estaba. Al acabar tu turno (desde la ronda 2): 6 PV si la llevas, y 2 PV por cada uno de los dos objetivos de los flancos.",
    objectives: [
      { x: 0, z: 0, vp: 6, name: "Reliquia", relic: true },
      { x: -18, z: 0, vp: 2, name: "Flanco oeste" }, { x: 18, z: 0, vp: 2, name: "Flanco este" },
    ],
    capPerTurn: 10, scoreAt: "final",
  },
  asalto: {
    id: "asalto", name: "Asalto",
    summary: "Un bando defiende su posición y el otro ataca (se sortea al empezar). Tres objetivos justo delante de la zona del defensor. Al acabar cada turno (desde la ronda 2), el atacante gana 4 PV por cada objetivo que controle y el defensor, 1 por cada uno que conserve (hasta 3).",
    objectives: [
      { x: -14, z: -6, vp: 5, name: "Puesto oeste" }, { x: 0, z: -7, vp: 5, name: "Puesto central" }, { x: 14, z: -6, vp: 5, name: "Puesto este" },
    ],
    capPerTurn: 15, scoreAt: "final",
    asym: { attacker: 4, defender: 1, defenderCap: 3 },
  },
  serpiente: {
    id: "serpiente", name: "Cabeza de la serpiente",
    summary: "Caza a sus líderes. Cada personaje enemigo destruido da 4 PV a quien lo destruya. Además, cinco objetivos repartidos por el centro de la mesa dan 2 PV cada uno al final de tu turno (desde la ronda 2, hasta 8).",
    objectives: [
      { x: 0, z: 0, vp: 2, name: "Centro" },
      { x: -18, z: 4, vp: 2, name: "A" }, { x: 18, z: -4, vp: 2, name: "B" },
      { x: -8, z: -8, vp: 2, name: "C" }, { x: 8, z: 8, vp: 2, name: "D" },
    ],
    capPerTurn: 8, scoreAt: "final",
    characterVp: 4,
  },
};

/** Misión por defecto del motor (las pruebas); la interfaz propone la de la 11.ª (ver settings). */
export const DEFAULT_MISSION: MissionId = "tomar";

/** Coloca los objetivos de la misión y pone los PV a cero (muta `s`). */
export function setupMission(s: GameState, id: MissionId) {
  const m = MISSIONS[id] ?? MISSIONS[DEFAULT_MISSION];
  s.mission = m.id;
  s.objectives = m.objectives.map((o, i) => ({ id: `O${i + 1}`, ...o, ...(o.relic ? { carrier: null } : {}),
    ...(o.home !== undefined && o.name.startsWith("Casa ") ? { name: `Casa ${FACTIONS[factionAt(s, o.home)].short}` } : {}) }));
  if (m.scoreAt === "primaria") {
    // Con un 6 en un D6, dos objetivos centrales a 6" a cada lado del centro
    const [[d], rng] = rollDice(s.rng, 1, 6);
    s.rng = rng;
    if (d === 6) s.objectives = [
      { id: "O1", x: -6, z: 0, vp: 5, name: "Centro oeste", role: "central" }, { id: "O6", x: 6, z: 0, vp: 5, name: "Centro este", role: "central" },
      ...s.objectives.filter((o) => o.role !== "central"),
    ];
  }
  if (m.asym) {
    // Quién defiende: lo dice la semilla (así es igual en los dos ordenadores y al repetir)
    s.defender = ((s.rng >>> 3) & 1) as 0 | 1;
    if (s.defender === 0) s.objectives = s.objectives.map((o) => ({ ...o, x: -o.x, z: -o.z }));
  } else delete s.defender;
  delete s.dispositions; delete s.primaries; delete s.primaryState; delete s.turnStart;
  s.vp = [0, 0];
  s.vpLog = [];
  s.kills = [];
  s.stats = {};
  s.killPts = [0, 0];
}

/** CO de cada bando sobre un objetivo y quién lo controla. */
export function objectiveStatus(s: GameState, o: Objective): { oc: [number, number]; holder: 0 | 1 | null } {
  const oc: [number, number] = [0, 0];
  if (o.relic) {
    // La reliquia es de quien la lleva; tirada en el suelo, de nadie
    const u = o.carrier ? s.units.find((x) => x.id === o.carrier) : null;
    return { oc, holder: u ? (seatOf(s, u.faction) as 0 | 1) : null };
  }
  const marker = { x: o.x, z: o.z, r: OBJECTIVE_RADIUS };
  const banner = new Map<string, boolean>(), ocOf = new Map<string, number>();
  for (const p of s.pieces) {
    if (!p.unit) continue;
    const u = s.units.find((x) => x.id === p.unit);
    if (!u || u.shocked) continue;
    if (gap({ x: p.x, z: p.z, r: BASE_RADIUS[p.model] }, marker) > OBJECTIVE_RANGE + 1e-6) continue;
    if (!banner.has(u.id)) banner.set(u.id, ledBy(s, u.id, "estandarte"));   // Honor de la compañía (11.ª)
    if (!ocOf.has(u.id)) ocOf.set(u.id, necronOc(s, u.id, DATASHEETS[u.datasheet].profile.OC));   // Enjambre chirriante
    oc[seatOf(s, p.faction)] += ocOf.get(u.id)! + (banner.get(u.id) ? 1 : 0) + (u.enhancement === "estandarte" ? 1 : 0);
  }
  let holder: 0 | 1 | null = oc[0] > oc[1] ? 0 : oc[1] > oc[0] ? 1 : null;
  if (holder === null && o.secured !== undefined) holder = o.secured;   // asegurado (Alzar el estandarte)
  return { oc, holder };
}

/** ¿Tiene la unidad alguna miniatura a alcance de un marcador de objetivo? */
export function objectiveInRange(s: GameState, unitId: string): boolean {
  const ms = s.pieces.filter((p) => p.unit === unitId);
  return (s.objectives ?? []).some((o) => !o.relic && ms.some((p) => gap({ x: p.x, z: p.z, r: BASE_RADIUS[p.model] }, { x: o.x, z: o.z, r: OBJECTIVE_RADIUS }) <= OBJECTIVE_RANGE + 1e-6));
}

/**
 * Alzar el estandarte (11.ª): al acabar el movimiento del jugador activo, los objetivos que controla
 * una formación con portaestandarte quedan asegurados. Un objetivo asegurado deja de estarlo en
 * cuanto el rival lo controla. Muta `s`.
 */
export function updateSecured(s: GameState, raise: boolean) {
  for (const o of s.objectives ?? []) {
    if (o.relic) continue;
    const st = objectiveStatus(s, o);
    if (o.secured !== undefined && st.oc[1 - o.secured] > st.oc[o.secured]) delete o.secured;
    if (!raise) continue;
    const marker = { x: o.x, z: o.z, r: OBJECTIVE_RADIUS };
    const banner = s.units.some((u) => u.faction === factionAt(s, s.active) && ledBy(s, u.id, "alzarEstandarte")
      && s.pieces.some((p) => p.unit === u.id && gap({ x: p.x, z: p.z, r: BASE_RADIUS[p.model] }, marker) <= OBJECTIVE_RANGE + 1e-6));
    if (banner && st.holder === s.active && o.secured !== s.active) {
      o.secured = s.active;
      o.ctrl = s.active;
      note(s, "pv", `${o.name} queda asegurado (Alzar el estandarte)`, s.active);
    }
  }
}

/**
 * 11.ª (14): al acabar cada fase y cada turno, lo primero, se decide quién controla cada objetivo:
 * el que suma más CO a alcance; con empate, nadie (salvo que esté asegurado). Un objetivo
 * asegurado sigue siendo de quien lo aseguró hasta que, al acabar una fase, el rival suma más CO.
 * Entre una comprobación y otra el control no cambia. Muta `s`.
 */
export function determineControl(s: GameState) {
  if (!s.rulesMode) return;
  for (const o of s.objectives ?? []) {
    if (o.relic) continue;
    const { oc } = objectiveStatus(s, o);
    if (o.secured !== undefined && oc[1 - o.secured] > oc[o.secured]) delete o.secured;
    const before = o.ctrl ?? null;
    o.ctrl = oc[0] > oc[1] ? 0 : oc[1] > oc[0] ? 1 : (o.secured ?? null);
    if (o.ctrl !== before && o.ctrl !== null) note(s, "pv", `${FACTIONS[factionAt(s, o.ctrl)].name} toma ${o.name}`, o.ctrl);
    else if (o.ctrl !== before) note(s, "pv", `${o.name} queda sin control`);
  }
}

/** Quién controla el objetivo: con reglas, lo decidido al acabar la última fase; en mesa libre, ahora. */
export function controller(s: GameState, o: Objective): 0 | 1 | null {
  if (o.relic || !s.rulesMode) return objectiveStatus(s, o).holder;
  return o.ctrl ?? null;
}

export function controlledBy(s: GameState, player: 0 | 1): Objective[] {
  return (s.objectives ?? []).filter((o) => controller(s, o) === player);
}

export function addVp(s: GameState, player: 0 | 1, vp: number, why: string) {
  if (vp <= 0) return;
  s.vp = [s.vp?.[0] ?? 0, s.vp?.[1] ?? 0];
  s.vp[player] += vp;
  s.vpLog = [...(s.vpLog ?? []), { turn: s.turn, player, vp, why }];
  note(s, "pv", `+${vp} PV: ${why}`, player);
}

/**
 * PV del jugador activo por los objetivos que controla (muta `s`). Se llama al empezar su turno
 * (después de la moral) y al acabarlo; solo puntúa en el momento que diga la misión.
 */
export function scoreObjectives(s: GameState, when: "inicio" | "final") {
  if (!s.rulesMode || !s.mission || s.turn < FIRST_SCORING_ROUND) return;
  const m = MISSIONS[s.mission];
  if (m.scoreAt !== when) return;
  const mine = controlledBy(s, s.active);
  const defending = m.asym && s.defender === s.active;
  const raw = mine.reduce((n, o) => n + (m.asym ? (defending ? m.asym.defender : m.asym.attacker) : o.vp), 0);
  const vp = Math.min(defending ? m.asym!.defenderCap : m.capPerTurn, raw);
  if (vp > 0) addVp(s, s.active, vp, `Objetivos: ${mine.map((o) => o.name).join(", ")}${raw > vp ? ` (tope ${m.capPerTurn})` : ""}`);
}

/**
 * Tras un ataque: `slain` miniaturas de `unitId` eliminadas por el jugador `by`. Apunta la unidad
 * si ha quedado destruida y, si la misión da PV por bajas, suma los que tocan (muta `s`).
 */
export function recordCasualties(s: GameState, by: 0 | 1, unitId: string, slain: number, killer?: string | null) {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || slain <= 0) return;
  const ds = DATASHEETS[u.datasheet];
  // 11.ª (19.02): una unidad unida cuenta como destruida cuando cae su última miniatura
  const group = attachedGroup(s, unitId);
  const standing = (id: string) => s.pieces.some((p) => p.unit === id) || (s.reserves ?? []).some((p) => p.unit === id);
  if (!group.some(standing) && !(s.kills ?? []).some((k) => k.unit === unitId)) {
    const onObj = killer ? objectiveInRange(s, killer) : false;
    for (const id of group) {
      if ((s.kills ?? []).some((k) => k.unit === id)) continue;
      const k: KillEntry = { turn: s.turn, by, unit: id, during: s.active };
      if (id !== group[0]) k.part = true;
      if (killer && s.units.find((x) => x.id === killer)?.faction !== u.faction) { k.killer = killer; k.killerOnObjective = onObj; }
      s.kills = [...(s.kills ?? []), k];
      if (!k.part) onUnitDestroyed(s, k);
    }
  }
  const m = s.mission ? MISSIONS[s.mission] : null;
  // Cabeza de la serpiente (#106): PV por cada personaje destruido
  if (m?.characterVp && s.rulesMode && ds.character && !s.pieces.some((p) => p.unit === unitId) && !(s.reserves ?? []).some((p) => p.unit === unitId)) {
    addVp(s, by, m.characterVp, `Personaje destruido: ${ds.name}`);
  }
  if (!m?.killVp || !s.rulesMode) return;
  const pts = (unitCost(u) / u.startingModels) * slain;
  const bank = [s.killPts?.[0] ?? 0, s.killPts?.[1] ?? 0] as [number, number];
  const before = Math.floor(bank[by] / m.killVp.per);
  bank[by] += pts;
  s.killPts = bank;
  const gained = Math.floor(bank[by] / m.killVp.per) - before;
  if (gained > 0) addVp(s, by, gained, `Bajas en ${ds.name}`);
}

export type Outcome = { winner: Faction | null; vp: [number, number] };

export function outcome(s: GameState): Outcome {
  const vp: [number, number] = [s.vp?.[0] ?? 0, s.vp?.[1] ?? 0];
  return { winner: vp[0] > vp[1] ? "legion" : vp[1] > vp[0] ? "swarm" : null, vp };
}

/** Puntos (del ejército) destruidos de cada bando: proporcional a las miniaturas que faltan. */
export function pointsLost(s: GameState, faction: Faction): number {
  let n = 0;
  for (const u of s.units) if (u.faction === faction) {
    const ds = DATASHEETS[u.datasheet];
    const pts = unitCost(u);
    const alive = s.pieces.filter((p) => p.unit === u.id).length + (s.reserves ?? []).filter((p) => p.unit === u.id).length;
    n += pts * (1 - alive / u.startingModels);
  }
  return Math.round(n);
}
