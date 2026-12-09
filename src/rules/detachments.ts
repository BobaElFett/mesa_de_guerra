import { Faction, GameState, Piece, factionAt, playersOf, seatOf } from "../core/state";
import { DATASHEETS, Datasheet } from "./datasheets";
import { disc, gap } from "./geometry";
import { note } from "./history";
import { formation } from "./leaders";
import { unitModels } from "./movement";

// Destacamentos de la 11.ª (fase 37), con nombres propios:
//  - Legión: «Fuerza de tarea Gladius» → Disciplina del Códice: una de las tres doctrinas de combate
//    se puede elegir una vez más en la partida (cada una, normalmente, una sola vez).
//  - Enjambre: «Flota de invasión» → Hiperadaptaciones: al empezar la ronda 1 se elige una, que vale
//    toda la partida (Instintos de enjambre, Hiperagresión o Depredadores de la colmena).
// Mejoras: cada una como mucho una vez por ejército, solo para personajes.

// --- Doctrinas de combate (Legión) ---------------------------------------------------------

export const DOCTRINES = {
  devastador: { name: "Doctrina devastadora", text: "Las unidades de la Legión pueden disparar todas sus armas aunque hayan avanzado." },
  tactica: { name: "Doctrina táctica", text: "Las unidades de la Legión pueden disparar y cargar aunque se hayan retirado." },
  asalto: { name: "Doctrina de asalto", text: "Las unidades de la Legión pueden cargar aunque hayan avanzado." },
} as const;
export type DoctrineId = keyof typeof DOCTRINES;
export const DOCTRINE_IDS = Object.keys(DOCTRINES) as DoctrineId[];
/** Lo que elige la IA ronda a ronda (la devastadora, dos veces: Disciplina del Códice). */
export const DOCTRINE_ORDER: (DoctrineId | null)[] = ["devastador", "asalto", "tactica", "devastador", null];

const uses = (s: GameState) => s.doctrineUses ?? {};
/** ¿Se puede elegir esta doctrina ahora? (cada una una vez, y una sola de ellas dos veces) */
export function doctrineAvailable(s: GameState, d: DoctrineId): boolean {
  const u = { ...uses(s) };
  if (s.doctrineTurn === s.turn && s.doctrine) u[s.doctrine] = (u[s.doctrine] ?? 1) - 1;   // la de este mando se puede cambiar
  const n = u[d] ?? 0;
  if (n === 0) return true;
  return n === 1 && !DOCTRINE_IDS.some((x) => (u[x] ?? 0) >= 2);
}

/** Activa una doctrina para la Legión hasta su siguiente mando (muta `s`). */
export function setDoctrine(s: GameState, d: DoctrineId | null): boolean {
  if (factionAt(s, s.active) !== "legion" || s.phase !== "mando" || !s.rulesMode) return false;
  if (d && !doctrineAvailable(s, d)) return false;
  const u = { ...uses(s) };
  if (s.doctrineTurn === s.turn && s.doctrine) u[s.doctrine] = Math.max(0, (u[s.doctrine] ?? 1) - 1);
  if (d) u[d] = (u[d] ?? 0) + 1;
  s.doctrineUses = u;
  s.doctrine = d;
  s.doctrineTurn = s.turn;
  if (d) note(s, "turno", `${DOCTRINES[d].name}: ${DOCTRINES[d].text}`, s.active);
  return true;
}

/** Al empezar el mando de la Legión: la doctrina por defecto (la IA, o lo que el jugador cambie). */
export function selectDoctrine(s: GameState) {
  if (factionAt(s, s.active) !== "legion") return;
  s.doctrine = null;
  s.doctrineTurn = undefined;
  // Estrategia adaptativa: las doctrinas de unidad duran hasta este mando
  s.unitDoctrines = {};
  const want = DOCTRINE_ORDER[s.turn - 1] ?? null;
  const pick = want && doctrineAvailable(s, want) ? want : DOCTRINE_IDS.find((d) => doctrineAvailable(s, d)) ?? null;
  if (pick && s.turn <= DOCTRINE_ORDER.length && DOCTRINE_ORDER[s.turn - 1] !== null) setDoctrine(s, pick);
}

/** Perspicacia estratégica (11.ª, Captain): ¿por qué no puede elegir ahora una doctrina propia? */
export function acumenBlocked(s: GameState, unitId: string): string | null {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || !s.rulesMode || s.gameOver) return "Solo en modo reglas.";
  if (!DATASHEETS[u.datasheet].abilities.includes("acumen")) return "No tiene Perspicacia estratégica.";
  if (factionAt(s, s.active) !== u.faction || s.phase !== "mando") return "Solo en tu fase de mando.";
  if (!unitModels(s, unitId).length) return "No está en la mesa.";
  return null;
}

/** Perspicacia estratégica: activa una doctrina para su unidad hasta su siguiente mando (muta `s`). */
export function setAcumen(s: GameState, unitId: string, d: DoctrineId | null): boolean {
  if (acumenBlocked(s, unitId)) return false;
  const all = { ...(s.unitDoctrines ?? {}) };
  if (d) all[unitId] = d; else delete all[unitId];
  s.unitDoctrines = all;
  if (d) note(s, "turno", `${DATASHEETS[s.units.find((x) => x.id === unitId)!.datasheet].name}: Perspicacia estratégica, ${DOCTRINES[d].name.toLowerCase()} para su unidad`, s.active);
  return true;
}

/** ¿Tiene esta unidad de la Legión activa la doctrina? (la del ejército, la suya o Adepto del Códice) */
export function doctrine(s: GameState, unitId: string, d: DoctrineId): boolean {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || u.faction !== "legion") return false;
  if (s.doctrine === d) return true;
  const group = formation(s, unitId);
  if (group.some((id) => s.unitDoctrines?.[id] === d)) return true;
  return d === "tactica" && group.some((id) => enhancementOf(s, id) === "adepto");
}

// --- Hiperadaptaciones (Enjambre) ------------------------------------------------------------

export const ADAPTATIONS = {
  instintos: { name: "Instintos de enjambre", text: "Los ataques contra infantería y enjambres ganan Sostenida 1." },
  hiperagresion: { name: "Hiperagresión", text: "Los ataques contra monstruos y vehículos ganan Letal." },
  depredadores: { name: "Depredadores de la colmena", text: "Los ataques contra unidades con personaje ganan Precisión si hay algún impacto crítico." },
} as const;
export type AdaptationId = keyof typeof ADAPTATIONS;
export const ADAPTATION_IDS = Object.keys(ADAPTATIONS) as AdaptationId[];

/** La que mejor viene contra el ejército rival (la IA; y la que se propone al jugador). */
export function bestAdaptation(s: GameState, faction: Faction = "swarm"): AdaptationId {
  let inf = 0, big = 0;
  for (const u of s.units.filter((x) => x.faction !== faction)) {
    const t = DATASHEETS[u.datasheet].type;
    const pts = u.points ?? 0;
    if (t === "monstruo" || t === "vehiculo") big += pts; else inf += pts;
  }
  return big > inf * 0.6 ? "hiperagresion" : "instintos";
}

/** Se puede cambiar durante la ronda 1 hasta que acaba el mando del Enjambre. */
/** En la ronda 1, hasta que acaba el primer mando del Enjambre. */
export const adaptationOpen = (s: GameState) => {
  const seat = playersOf(s).indexOf("swarm");
  return seat >= 0 && !!s.rulesMode && s.turn === 1 && (s.active === seat ? s.phase === "mando" : (s.first ?? 0) !== seat);
};

export function setAdaptation(s: GameState, a: AdaptationId): boolean {
  if (!adaptationOpen(s)) return false;
  s.adaptation = a;
  note(s, "turno", `Hiperadaptación del Enjambre: ${ADAPTATIONS[a].name} (${ADAPTATIONS[a].text})`, seatOf(s, "swarm"));
  return true;
}

/** La hiperadaptación de una unidad del Enjambre (la suya, por Imperativo depredador, o la del ejército). */
export function adaptationOf(s: GameState, unitId: string): AdaptationId | null {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || u.faction !== "swarm" || !s.rulesMode) return null;
  return s.unitAdaptations?.[unitId] ?? s.adaptation ?? null;
}

// --- Mejoras ------------------------------------------------------------------------------

export type EnhancementId = "estandarte" | "laureles" | "adepto" | "artesanal" | "astucia" | "adaptado" | "enlace" | "biologia";

export interface Enhancement {
  id: EnhancementId; name: string; faction: Faction; points: number; text: string;
  /** Quién puede llevarla. */
  who: (ds: Datasheet) => boolean;
  whoText: string;
}

const anyChar = (ds: Datasheet) => !!ds.character;
export const ENHANCEMENTS: Record<EnhancementId, Enhancement> = {
  estandarte: { id: "estandarte", name: "Estandarte del Emperador ascendente", faction: "legion", points: 25, whoText: "Ancient",
    who: (ds) => ds.id === "portaestandarte",
    text: "+1 CO y +1 al Liderazgo; No hay dolor 5+. Una vez por partida, cuando su unidad combate, sus ataques de combate ganan +1 A esa fase." },
  laureles: { id: "laureles", name: "Laureles del triunfo", faction: "legion", points: 20, whoText: "personaje de la Legión", who: anyChar,
    text: "Sus ataques de combate ganan +1 F y +1 FP (+2 y +2 con la Doctrina de asalto activa para su unidad)." },
  adepto: { id: "adepto", name: "Adepto del Códice", faction: "legion", points: 20, whoText: "Captain",
    who: (ds) => ds.id === "capitan",
    text: "La Doctrina táctica está activa para su unidad, además de cualquier otra." },
  artesanal: { id: "artesanal", name: "Armadura artesanal", faction: "legion", points: 15, whoText: "personaje de la Legión", who: anyChar,
    text: "Salvación 2+ y No hay dolor 5+." },
  astucia: { id: "astucia", name: "Astucia alienígena", faction: "swarm", points: 30, whoText: "personaje del Enjambre", who: anyChar,
    text: "Tras el despliegue, puedes redesplegar hasta 3 unidades del Enjambre: recolocarlas en tu zona o pasarlas a la reserva estratégica aunque se pase del límite." },
  adaptado: { id: "adaptado", name: "Perfectamente adaptado", faction: "swarm", points: 15, whoText: "personaje del Enjambre", who: anyChar,
    text: "Una vez por turno repite una tirada: la primera para impactar fallada de sus ataques (o, si no falla ninguna, para herir), una salvación fallada suya, una carga fallada o un avance de 1 o 2." },
  enlace: { id: "enlace", name: "Enlace sináptico", faction: "swarm", points: 20, whoText: "personaje del Enjambre", who: anyChar,
    text: "Las unidades del Enjambre a 9\" o menos de él están en alcance de sinapsis." },
  biologia: { id: "biologia", name: "Biología adaptativa", faction: "swarm", points: 25, whoText: "personaje del Enjambre", who: anyChar,
    text: "No hay dolor 5+. Al empezar un turno en el que le falten heridas, pasa a No hay dolor 4+ el resto de la partida." },
};
export const ENHANCEMENT_IDS = Object.keys(ENHANCEMENTS) as EnhancementId[];

export const enhancementOf = (s: GameState, unitId: string): EnhancementId | undefined => s.units.find((u) => u.id === unitId)?.enhancement;

/** No hay dolor de una miniatura por mejoras (o undefined). */
export function enhancementFnp(s: GameState, p: Piece): number | undefined {
  const u = s.units.find((x) => x.id === p.unit);
  if (!u?.enhancement) return undefined;
  if (u.enhancement === "biologia") return u.spent?.includes("biologia4") ? 4 : 5;
  if (u.enhancement === "estandarte" || u.enhancement === "artesanal") return 5;
  return undefined;
}

/** Biología adaptativa: al empezar cada turno, si le faltan heridas, pasa a 4+ (muta `s`). */
export function adaptiveBiology(s: GameState) {
  for (const u of s.units.filter((x) => x.enhancement === "biologia" && !x.spent?.includes("biologia4"))) {
    const p = unitModels(s, u.id)[0];
    if (p && (p.damage ?? 0) > 0) {
      u.spent = [...(u.spent ?? []), "biologia4"];
      note(s, "turno", `${DATASHEETS[u.datasheet].name}: Biología adaptativa, ahora No hay dolor 4+`, seatOf(s, u.faction) as 0 | 1);
    }
  }
}

/** Enlace sináptico: ¿está la unidad a 9" de un portador? */
export const LINCHPIN_RANGE = 9;
export function nearLinchpin(s: GameState, unitId: string): boolean {
  const mine = unitModels(s, unitId);
  return s.units.some((b) => b.enhancement === "enlace" && b.faction === "swarm"
    && unitModels(s, b.id).some((q) => mine.some((p) => gap(disc(p), disc(q)) <= LINCHPIN_RANGE + 1e-6)));
}
