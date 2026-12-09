import type { DatasheetId } from "../rules/datasheets";
import type { Phase } from "../rules/turn";
import type { TurnLog } from "../rules/movement";
import type { AttackLogEntry } from "../rules/shooting";
import type { MoraleEntry } from "../rules/morale";
import type { KillEntry, MissionId, Objective, VpEntry } from "../rules/missions";
import type { ForceDisposition, PrimaryId, PrimaryState } from "../rules/primaries";
import type { OpMarker } from "../rules/operations";

// Estado de la partida: todo lo que hay en la mesa, serializable a JSON.
// La vista Three.js solo lo lee; nada lo cambia salvo applyCommand (commands.ts).
// Unidades: 1 = 1 pulgada. Origen en el centro del tapete, +z hacia el jugador 1 (Legión).

export const BOARD = { w: 60, d: 44 } as const;   // tapete de 60" × 44"
export const DEPLOY_DEPTH = 10;                   // zona de despliegue desde cada borde largo

export type Faction = "legion" | "swarm" | "necrons";
export type ModelKind = "legionario" | "garra" | "capitan" | "pesado" | "andador" | "tirano" | "nodo" | "escupidor" | "exterminador" | "acechador" | "moto" | "carnifice" | "psiquico" | "mente" | "francotirador" | "gargola" | "saltador" | "medico" | "biomortero" | "reventador"
  | "tanque" | "estandarte" | "guardiana" | "devorador" | "transporte"
  | "guardia" | "ingeniero" | "aguijon" | "lictor"
  // Necrones (fase 54)
  | "necron" | "inmortal" | "lychguard" | "desollado" | "marcamuerte" | "overlord" | "cripteko"
  | "skorpekh" | "ofidio" | "lokhust" | "espectro" | "escarabajo" | "arca" | "arcaFantasma";

/** Radio de la peana en pulgadas: 32 mm para la Legión, 25 mm para las Garras. */
export const BASE_RADIUS: Record<ModelKind, number> = {
  legionario: 0.63, pesado: 0.63, capitan: 0.79, andador: 1.6,     // 32 mm, 32 mm, 40 mm, 90 mm
  garra: 0.49, escupidor: 0.49, nodo: 0.79, tirano: 1.18,          // 25 mm, 25 mm, 40 mm, 60 mm
  exterminador: 0.79, acechador: 0.79,                             // 40 mm (#57)
  moto: 1.0, carnifice: 1.6, psiquico: 0.63, mente: 0.79,
  francotirador: 0.63, gargola: 0.49,
  saltador: 0.63, medico: 0.63, biomortero: 0.98, reventador: 0.49,
  tanque: 2.2, transporte: 2.0, estandarte: 0.63, guardiana: 1.6, devorador: 1.6,
  guardia: 0.79, ingeniero: 0.63, aguijon: 0.49, lictor: 0.98,
  // Necrones (fase 54): 32 mm; 40 mm los personajes y los escarabajos; 50 mm skorpekh, ofidios y espectros;
  // 60 mm los Lokhust pesados; las arcas, como un casco de 3"
  necron: 0.63, inmortal: 0.63, lychguard: 0.63, desollado: 0.63, marcamuerte: 0.63, overlord: 0.79, cripteko: 0.79,
  skorpekh: 0.98, ofidio: 0.98, lokhust: 1.18, espectro: 0.98, escarabajo: 0.79, arca: 1.6, arcaFantasma: 1.6,           // 40, 32, 25 y 50 mm (#119-#122)         // óvalo grande, 32 mm, 80 mm (#115-#118)      // 32, 32, 50 y 25 mm (#111-#114)                              // 32 mm y 25 mm (#103, #104)                                       // peana de moto y 105 mm (#62)
};

/**
 * Registro de facciones (fase 53). Para añadir una: su id en `Faction`, su entrada aquí, sus hojas en
 * datasheets.ts (con `faction`), su destacamento en detachments.ts y stratagems.ts, y sus modelos.
 * Ver docs/FACCIONES.md.
 */
export interface FactionDef {
  /** Nombre corto, con artículo si lo lleva («El Enjambre»). */
  name: string;
  /** «de la Legión Astral», «del Enjambre»: para «turno de…». */
  of: string;
  /** Con artículo en minúscula: «la Legión Astral», «el Enjambre». */
  the: string;
  /** «a la Legión Astral», «al Enjambre». */
  to: string;
  /** Nombre corto sin artículo: «Legión», «Enjambre». */
  short: string;
  /** Color del bando (zonas, peanas, textos). */
  color: string;
  /** Letra de los ids de sus miniaturas (L1, E1…). Distinta en cada facción. */
  prefix: string;
  /** Cómo se llama el jefe de escuadra (sargento, alfa…). */
  leaderName: string;
  /** Estilo de efectos y sonidos: «tech» (bólter, chispas) o «bio» (ácido, garras). */
  fx: "tech" | "bio";
  /** En desarrollo: no sale en los menús ni en el Códice (las reglas y las pruebas sí la usan). */
  hidden?: boolean;
}
export const FACTIONS: Record<Faction, FactionDef> = {
  legion: { name: "Legión Astral", of: "de la Legión Astral", the: "la Legión Astral", to: "a la Legión Astral", short: "Legión", color: "#3d6fd8", prefix: "L", leaderName: "sargento", fx: "tech" },
  swarm: { name: "El Enjambre", of: "del Enjambre", the: "el Enjambre", to: "al Enjambre", short: "Enjambre", color: "#a24fc4", prefix: "E", leaderName: "alfa", fx: "bio" },
  necrons: { name: "Los Necrones", of: "de los Necrones", the: "los Necrones", to: "a los Necrones", short: "Necrones", color: "#3fbf6a", prefix: "N", leaderName: "jefe", fx: "tech", hidden: true },
};
/** Todas las facciones, en el orden en que se ofrecen. */
export const FACTION_IDS = Object.keys(FACTIONS) as Faction[];
/** Las que se pueden elegir en los menús (sin las que están en desarrollo). */
export const PLAYABLE_FACTIONS = FACTION_IDS.filter((f) => !FACTIONS[f].hidden);

export interface Piece {
  id: string;
  faction: Faction;
  model: ModelKind;
  x: number;
  z: number;
  rot: number;      // radianes; 0 = mirando hacia +z
  /** Variante de pose del modelo (0–2). */
  pose?: number;
  /** Sargento de la escuadra / alfa del enjambre. */
  leader?: boolean;
  /** Unidad a la que pertenece (ver GameState.units). */
  unit?: string;
  /** Heridas perdidas; la miniatura cae cuando llegan a su H. */
  damage?: number;
  /** Muerte digna / Frenesí mortal: ya ha caído, pero sigue en la mesa hasta combatir. */
  doomed?: boolean;
  /** Armas propias (equipo opcional, #63); si no, las de su hoja de datos. */
  weapons?: string[];
  /** Heridas de más por equipo (Escudo de reliquia, 11.ª). */
  bonusW?: number;
  /** Invulnerable de su equipo (Escudo de dispersión de los Lychguard: 4+). */
  invuln?: number;
}

/** Una unidad del reglamento: varias miniaturas con la misma hoja de datos. */
export interface Unit {
  id: string;
  datasheet: DatasheetId;
  faction: Faction;
  /** Miniaturas con las que empezó (para la moral: «por debajo de la mitad»). */
  startingModels: number;
  /** Desmoralizada hasta su siguiente fase de mando (CO 0, sin PM). */
  shocked?: boolean;
  /** Personaje unido a esta escuadra (id de la unidad que lidera). */
  attachedTo?: string;
  /** Fuera de la mesa, en reserva (#56): sus miniaturas están en `GameState.reserves`. */
  reserve?: boolean;
  /** Embarcada en este transporte (11.ª): fuera de la mesa, como las reservas (`reserve` también). */
  embarkedIn?: string;
  /** Coste total con el equipo opcional (#66); sin él, el de su tamaño inicial. */
  points?: number;
  /** Veterana de una batalla anterior de la campaña (#71): repite los 1 al herir. */
  veteran?: boolean;
  /** Índice de su entrada en la lista de ejército (campaña, #70). */
  entry?: number;
  /** Último turno (ronda·2 + jugador) en que disparó: no puede estar oculta ese turno ni el siguiente (11.ª). */
  shotAt?: number;
  /** Habilidades de una vez por partida ya gastadas (Hora gloriosa…) y armas de un solo uso usadas. */
  spent?: string[];
  /** Cúpula de fuerza (11.ª): invulnerable 4+ hasta el comienzo del turno indicado (ronda·2 + jugador). */
  domeUntil?: number;
  /** Munición y ópticas especiales (11.ª, Eliminators): marcar al objetivo en vez de ignorar la cobertura. */
  opticsMark?: boolean;
  /** Señor de la guerra (11.ª). */
  warlord?: boolean;
  /** El jugador no quiere que haga sola sus reacciones (oleadas, Horrores acechantes). */
  restrain?: boolean;
  /** Muerte desde abajo (11.ª, Raveners): vuelve a la reserva al acabar el turno del rival. */
  burrow?: boolean;
  /** Bendiciones del Omnissiah (11.ª): hasta este turno (índice) ignora los modificadores negativos. */
  blessedUntil?: number;
  /** Mejora del destacamento que lleva (11.ª). */
  enhancement?: "estandarte" | "laureles" | "adepto" | "artesanal" | "astucia" | "adaptado" | "enlace" | "biologia";
}

export type TerrainKind = "ruina" | "ruinaGrande" | "cajas" | "crater" | "bunker" | "barricada" | "bosque" | "colina";

/** Huella de cada pieza de escenografía (ancho en x × fondo en z, en pulgadas, sin girar). */
export const TERRAIN: Record<TerrainKind, { name: string; w: number; d: number }> = {
  ruina: { name: "Ruina", w: 6, d: 4 },
  ruinaGrande: { name: "Ruina grande", w: 8, d: 6 },
  cajas: { name: "Contenedores", w: 4, d: 3 },
  crater: { name: "Cráter", w: 5, d: 5 },
  bunker: { name: "Búnker", w: 6, d: 4 },
  barricada: { name: "Barricada", w: 4, d: 1 },
  bosque: { name: "Bosque", w: 7, d: 5 },
  colina: { name: "Colina", w: 9, d: 7 },
};

export interface TerrainPiece {
  id: string;
  kind: TerrainKind;
  x: number;
  z: number;
  rot: number;
}

export interface RollRecord {
  player: number;   // 0 o 1
  turn: number;
  sides: number;
  results: number[];
  /** Índices de los dados que se han vuelto a tirar. */
  rerolled?: number[];
}

export interface GameState {
  /** Facción de cada asiento (fase 53); sin ella, `DEFAULT_PLAYERS`. */
  players?: [Faction, Faction];
  version: 1;
  seed: number;
  rng: number;               // estado actual del generador
  turn: number;              // ronda de batalla, desde 1
  active: 0 | 1;             // jugador que mueve: 0 = Legión, 1 = Enjambre
  phase: Phase;              // fase del turno del jugador activo
  cp: [number, number];      // puntos de mando de cada jugador
  rulesMode: boolean;        // true: modo reglas (el juego guía las fases); false: mesa libre
  gameOver: boolean;         // se acabó la ronda 5
  turnLog: TurnLog;          // lo hecho en el turno en curso (tipo de movimiento, orígenes…)
  combatLog: AttackLogEntry[]; // ataques resueltos, el último al final
  moraleLog: MoraleEntry[];  // chequeos de moral hechos
  pieces: Piece[];
  units: Unit[];
  terrain: TerrainPiece[];
  nextTerrainId: number;     // para dar ids nuevos (T1, T2…) sin repetir
  rolls: RollRecord[];       // últimas tiradas, la más reciente al final
  /** Misión en juego (null: ninguna, mesa libre). */
  mission?: MissionId | null;
  objectives?: Objective[];
  vp?: [number, number];     // puntos de victoria de cada jugador
  vpLog?: VpEntry[];
  kills?: KillEntry[];       // unidades destruidas, en orden
  /** Misión asimétrica (#90): quién defiende. */
  defender?: 0 | 1;
  /**
   * Despliegue alterno (11.ª, paso 8): a quién le toca colocar una unidad (null: ya están todas) y las
   * unidades ya colocadas (la primera de cada formación). Sin valor, se despliega como antes, a la vez.
   */
  deploy?: { next: 0 | 1 | null; done: string[] };
  /** Llegada rápida (11.ª, 15.07): unidad que tiene que llegar ya, al acabar el movimiento del rival. */
  pendingIngress?: {
    unit: string;
    /** Sembrar minas (11.ª): minas nuevas de estos Biovores (no es una llegada rápida). */
    kind?: "semillas"; from?: string;
    /** Llegada rápida junto a la baliza de teletransporte (+1 PM). */
    homer?: boolean;
    /** PM pagados (se devuelven al renunciar). */
    cost?: number;
  };
  /** Astucia alienígena (11.ª): redespliegue tras el despliegue (hasta 3 unidades). */
  redeploy?: { player: 0 | 1; units: string[]; closed?: boolean };
  /** Balizas de teletransporte (11.ª, Terminator Squad). */
  homers?: { unit: string; x: number; z: number; player: 0 | 1 }[];
  /** 11.ª, paso 5: quien ganó la tirada y aún tiene que elegir si ataca o defiende (sin valor: ya está). */
  roleChoice?: 0 | 1;
  /** Quién juega el primer turno de cada ronda (11.ª: tirada tras desplegar; sin valor, la Legión). */
  first?: 0 | 1;
  /** Se tira quién empieza al acabar el despliegue (las partidas normales; tutoriales y pruebas, la Legión). */
  firstTurnRoll?: boolean;
  /** Batalla de la campaña que se juega (1-3, #70). */
  campaignBattle?: number;
  /** Condiciones de batalla (#68). */
  conditions?: "noche" | "tormenta";
  /** Estadísticas por unidad (#65). */
  stats?: Record<string, { dmg: number; kills: number; pts: number; taken: number; lost: number }>;
  killPts?: [number, number];
  /** Ronda en la que el Enjambre ya usó la Voluntad de la colmena (11.ª). */
  hiveWillRound?: number;
  /** Doctrina de combate activa de la Legión (11.ª, Fuerza de tarea Gladius). */
  doctrine?: "devastador" | "tactica" | "asalto" | null;
  /** Disciplina del Códice: veces que se ha elegido cada doctrina y en qué ronda la de ahora. */
  doctrineUses?: Partial<Record<"devastador" | "tactica" | "asalto", number>>;
  doctrineTurn?: number;
  /** Estrategia adaptativa: doctrina propia de cada unidad hasta el siguiente mando de la Legión. */
  unitDoctrines?: Record<string, "devastador" | "tactica" | "asalto">;
  /** Hiperadaptación del Enjambre (Flota de invasión) y las de cada unidad (Imperativo depredador). */
  adaptation?: "instintos" | "hiperagresion" | "depredadores";
  unitAdaptations?: Record<string, "instintos" | "hiperagresion" | "depredadores">;
  /** Ventana de reacción abierta en el turno del rival (11.ª): quién decide y en qué momento. */
  reaction?: {
    kind: "finMovimiento" | "inicioDisparo" | "finCarga" | "objetivo"; player: 0 | 1;
    /** Ventana «objetivo»: la unidad atacada, la atacante y la orden de ataque que espera. */
    target?: string; attacker?: string; pending?: import("./commands").Command;
  } | null;
  /** Estratagemas de una vez por partida ya usadas por cada jugador. */
  oncePerBattle?: [string[], string[]];
  /** Movimientos de oleada hechos (ronda|jugador|fase|unidad): uno por fase. */
  surged?: string[];
  /** 11.ª: disposición de fuerzas de cada jugador y su misión primaria. */
  dispositions?: [ForceDisposition, ForceDisposition];
  primaries?: [PrimaryId, PrimaryId];
  primaryState?: PrimaryState;
  /** Foto al empezar el turno: quién controlaba cada objetivo y qué unidades estaban en uno. */
  turnStart?: { ctrl: Record<string, 0 | 1 | null>; onObjective: string[]; onCentral?: string[]; areas?: Record<string, string[]> };
  /** 11.ª: marcadores de operación en la mesa. */
  opMarkers?: OpMarker[];
  /** El Enjambre ya ha desatado la Sombra en la disformidad. */
  shadowUsed?: boolean;
  /** Rastro de feromonas (11.ª): ronda en que se usó. */
  pheromoneRound?: number;
  /** Objetivos secundarios (#97). */
  secondaries?: import("../rules/secondaries").SecondaryState;
  /** Miniaturas de las unidades en reserva, fuera de la mesa (#56). */
  reserves?: Piece[];
  /** Registro de la batalla (#53). */
  history?: import("../rules/history").HistoryEntry[];
  /** Carga declarada esperando a que el defensor decida si hace fuego defensivo. */
  pendingCharge?: { unit: string; target: string; defender: 0 | 1 } | null; // puntos de miniaturas enemigas eliminadas por cada jugador (Caza de presas)
}

/** Facciones de una partida si no se dice otra cosa: la Legión en el asiento 0 y el Enjambre en el 1. */
export const DEFAULT_PLAYERS: [Faction, Faction] = ["legion", "swarm"];
/**
 * Asientos y facciones (fase 53). Una partida tiene dos jugadores (asientos 0 y 1) y cada uno lleva una
 * facción (`s.players`). El asiento decide el lado de la mesa (el 0, en z > 0), el orden y los PM;
 * la facción, las hojas y las reglas propias. Las dos facciones de una partida son distintas: las
 * miniaturas y unidades se identifican por su facción.
 */
export const playersOf = (s: Pick<GameState, "players">): [Faction, Faction] => s.players ?? DEFAULT_PLAYERS;
/** Facción del asiento `seat`. */
export const factionAt = (s: Pick<GameState, "players">, seat: number): Faction => playersOf(s)[seat];
/** Asiento de la facción `f` en esta partida. */
export const seatOf = (s: Pick<GameState, "players">, f: Faction | undefined): 0 | 1 => (playersOf(s).indexOf(f as Faction) === 1 ? 1 : 0);
/** Datos de la facción del asiento `seat` (nombres, color…). */
export const factionDefAt = (s: Pick<GameState, "players">, seat: number): FactionDef => FACTIONS[factionAt(s, seat)];
/** «La Legión Astral», «El Enjambre»: con artículo y mayúscula, para empezar una frase. */
export const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** La facción rival de `f` en esta partida. */
export const opponentOf = (s: Pick<GameState, "players">, f: Faction): Faction => factionAt(s, 1 - seatOf(s, f));
/** Jugador del primer turno de cada ronda y el del segundo. */
export const firstPlayer = (s: Pick<GameState, "first">): 0 | 1 => s.first ?? 0;
export const secondPlayer = (s: Pick<GameState, "first">): 0 | 1 => (1 - (s.first ?? 0)) as 0 | 1;

/** Mesa inicial: una escuadra de la Legión y un enjambre de Garras desplegados. */
export function createInitialState(seed: number): GameState {
  const pieces: Piece[] = [];
  const zLeg = BOARD.d / 2 - 5, zSw = -BOARD.d / 2 + 5;
  for (let i = 0; i < 5; i++) {
    pieces.push({ id: `L${i + 1}`, faction: "legion", model: "legionario", x: (i - 2) * 2, z: zLeg, rot: Math.PI, pose: [1, 2, 0, 0, 1][i], leader: i === 2, unit: "U1" });
  }
  for (let i = 0; i < 10; i++) {
    const row = i < 5 ? 0 : 1;
    pieces.push({
      id: `E${i + 1}`, faction: "swarm", model: "garra",
      x: ((i % 5) - 2) * 1.8 + row * 0.9, z: zSw + row * 1.8, rot: 0, pose: (i * 2) % 3, leader: i === 2, unit: "U2",
    });
  }
  const terrain = exampleMap();
  const units: Unit[] = [
    { id: "U1", datasheet: "asalto", faction: "legion", startingModels: 5 },
    { id: "U2", datasheet: "garras", faction: "swarm", startingModels: 10 },
  ];
  return {
    version: 1, seed, rng: seed, turn: 1, active: 0, phase: "mando", cp: [1, 1], rulesMode: false, gameOver: false,
    turnLog: { moves: {}, origins: {} }, combatLog: [], moraleLog: [],
    pieces, units, terrain, nextTerrainId: terrain.length + 1, rolls: [],
    mission: null, objectives: [], vp: [0, 0], vpLog: [], kills: [],
  };
}

/** Mapa de ejemplo, simétrico respecto al centro del tapete: cada bando tiene lo mismo. */
export function exampleMap(): TerrainPiece[] {
  const half: [TerrainKind, number, number, number][] = [
    ["ruina", -14, -4, 0],
    ["ruinaGrande", -22, 7, Math.PI / 2],
    ["cajas", -6, 8, 0.3],
    ["crater", -6, -9.5, 0],
    ["barricada", -17, 13, 0],
  ];
  const out: TerrainPiece[] = [{ id: "T1", kind: "bunker", x: 0, z: 0, rot: 0 }];
  for (const [kind, x, z, rot] of half) {
    out.push({ id: `T${out.length + 1}`, kind, x, z, rot });
    out.push({ id: `T${out.length + 1}`, kind, x: -x, z: -z, rot: rot + Math.PI });
  }
  return out;
}

export function cloneState(s: GameState): GameState {
  return structuredClone(s);
}
