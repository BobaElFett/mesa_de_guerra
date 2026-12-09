import { reserveUnits } from "./reserves";
import { performing } from "./operations";
import { note, unitName } from "./history";
import { BASE_RADIUS, BOARD, Faction, GameState, Piece, factionAt, seatOf } from "../core/state";
import type { Phase } from "./turn";
import { DATASHEETS, pieceWeaponIds, WEAPONS } from "./datasheets";
import { crossesSolid, disc, gap, sight, onForbiddenTerrain, ENGAGEMENT } from "./geometry";
import { isEngaged, unitModels, enemyModels } from "./movement";
import { performAttack, seen } from "./shooting";
import { formation, formationModels, isGuarded } from "./leaders";
import { mortalWounds } from "./eleventh";
import { chargeInto } from "./melee";
import { inSynapse } from "./morale";
import { resolveOverlaps } from "../core/placement";
import { rollDice } from "../core/rng";
import { respawn } from "./special";

// Estratagemas (#36; 11.ª desde la fase 32). Las básicas son las de la 11.ª edición; cada una
// dice en qué turno y fase se usa (algunas, en el turno del rival: ventanas de reacción). Cada
// jugador usa cada estratagema como mucho una vez por fase, y cada unidad recibe una sola por fase;
// nunca sobre una unidad desmoralizada (salvo Valor demente). Las de bando son las de los
// destacamentos de la 11.ª (fase 37): Fuerza de tarea Gladius y Flota de invasión, con nombres propios.

export type StratId = "repeticion" | "desafio" | "valor" | "granadas" | "impacto" | "fuegoDefensivo" | "humo"
  | "intervencion" | "contraofensiva"
  | "poderAngeles" | "estrategiaAdaptativa" | "tormenta" | "blindaje" | "muerteDigna" | "tacticas" | "llegadaRapida"
  | "regeneracion" | "frenesiMortal"
  | "oleadaAdrenal" | "arrollar" | "imperativo" | "enjambreSinFin";

/** Ventanas de reacción en el turno del rival (11.ª). */
export type ReactionKind = "finMovimiento" | "inicioDisparo" | "finCarga" | "objetivo";

export interface Stratagem {
  id: StratId; name: string; cost: number; phase: Phase; text: string;
  /** En qué turno: el propio, el del rival o cualquiera. */
  turn: "propio" | "rival" | "ambos";
  /** Se usa en esta ventana de reacción del turno del rival. */
  window?: ReactionKind;
  /** Ventana «objetivo»: en qué fases (si no, la de `phase`). */
  phases?: Phase[];
  /** Solo para este bando (#52). */
  faction?: Faction;
  /** Necesita un objetivo enemigo (se elige en la mesa). */
  needsTarget?: boolean;
  /** Una vez por partida. */
  oncePerBattle?: boolean;
  /** Básica de la 11.ª. */
  core?: boolean;
  /** Hay que elegir una opción (doctrina, hiperadaptación). */
  choices?: string[];
}

export const STRATAGEMS: Record<StratId, Stratagem> = {
  // --- Básicas de la 11.ª --------------------------------------------------------------
  repeticion: { id: "repeticion", name: "Repetición de mando", cost: 1, phase: "carga", turn: "propio", core: true,
    text: "Si la carga de la unidad falla, se repite la tirada de 2D6 entera." },
  desafio: { id: "desafio", name: "Desafío épico", cost: 1, phase: "combate", turn: "ambos", core: true,
    text: "Al elegir para combatir una unidad con un personaje: sus armas de combate ganan Precisión esta fase." },
  valor: { id: "valor", name: "Valor demente", cost: 1, phase: "mando", turn: "propio", core: true, oncePerBattle: true,
    text: "Una vez por partida: la unidad supera su chequeo de moral (si estaba desmoralizada, se recupera)." },
  granadas: { id: "granadas", name: "Explosivos", cost: 1, phase: "disparo", turn: "propio", core: true, needsTarget: true,
    text: "Una unidad con explosivos que puede disparar y no ha avanzado lanza contra un enemigo no trabado, visible, a 8\" o menos: 6D6, cada 4+ es una herida mortal. Puede disparar igual." },
  impacto: { id: "impacto", name: "Impacto aplastante", cost: 1, phase: "carga", turn: "propio", core: true,
    text: "Tras cargar con un monstruo o vehículo: tira tantos dados como su Resistencia; cada 1 es una herida mortal para él y cada 5+, una para el enemigo trabado (6 como mucho)." },
  fuegoDefensivo: { id: "fuegoDefensivo", name: "Fuego defensivo", cost: 1, phase: "movimiento", turn: "rival", window: "finMovimiento", core: true, needsTarget: true,
    text: "Al acabar el movimiento del rival: una unidad tuya no trabada dispara a un enemigo visible a 24\" o menos, impactando solo con 6 sin modificar (no son críticos)." },
  humo: { id: "humo", name: "Cortina de humo", cost: 1, phase: "disparo", turn: "rival", window: "inicioDisparo", core: true,
    text: "Al empezar el disparo del rival: una unidad tuya con humo (Predator, Dreadnought, Rhino, Eliminator Squad) está en cobertura contra todos los ataques de la fase." },
  intervencion: { id: "intervencion", name: "Intervención heroica", cost: 1, phase: "carga", turn: "rival", window: "finCarga", core: true, needsTarget: true,
    text: "Al acabar la carga del rival: una unidad tuya no trabada a 12\" o menos carga contra una unidad enemiga que haya cargado esta fase (los vehículos, solo si son andadores)." },
  contraofensiva: { id: "contraofensiva", name: "Contraofensiva", cost: 2, phase: "combate", turn: "rival", core: true,
    text: "En el combate del rival, justo después de que combata una unidad enemiga: una unidad tuya que pueda combatir golpea primero y es la siguiente." },
  // --- Fuerza de tarea Gladius (Legión) -------------------------------------------------
  poderAngeles: { id: "poderAngeles", name: "Poder de los ángeles", cost: 1, phase: "combate", turn: "ambos", faction: "legion",
    text: "Al elegir una unidad de la Legión para combatir: sus armas de combate ganan Lanza esta fase (+1 para herir si ha cargado este turno)." },
  estrategiaAdaptativa: { id: "estrategiaAdaptativa", name: "Estrategia adaptativa", cost: 1, phase: "mando", turn: "propio", faction: "legion",
    choices: ["devastador", "tactica", "asalto"],
    text: "En tu mando: elige una doctrina de combate para una unidad de la Legión; está activa para ella hasta tu siguiente mando." },
  tormenta: { id: "tormenta", name: "Tormenta de devastación", cost: 1, phase: "disparo", turn: "propio", faction: "legion",
    text: "Al elegir una unidad de la Legión para disparar: sus armas a distancia ganan Ignora cobertura esta fase." },
  blindaje: { id: "blindaje", name: "Blindaje del desprecio", cost: 1, phase: "disparo", phases: ["disparo", "combate"], turn: "rival", window: "objetivo", faction: "legion",
    text: "Cuando una unidad enemiga elige como objetivo a una de la Legión, en su disparo o su combate: hasta que acabe de atacar, cada ataque contra tu unidad empeora su FP en 1." },
  muerteDigna: { id: "muerteDigna", name: "Muerte digna", cost: 1, phase: "combate", phases: ["combate"], turn: "ambos", window: "objetivo", faction: "legion",
    text: "En combate, cuando una unidad enemiga elige como objetivo a una de la Legión que aún no ha combatido: cada miniatura que caiga sigue en la mesa con un 4+ y combate con su unidad; se retira cuando esta ha combatido o al acabar la fase." },
  // Estratagema básica de la 11.ª (15.07)
  llegadaRapida: { id: "llegadaRapida", name: "Llegada rápida", cost: 1, phase: "movimiento", turn: "rival", window: "finMovimiento",
    text: "Al acabar el movimiento del rival, desde la ronda 2: una unidad tuya en reserva llega ya (como siempre: por un borde o, si cae del cielo, a más de 9\" de los enemigos)." },
  tacticas: { id: "tacticas", name: "Tácticas de respuesta", cost: 1, phase: "movimiento", turn: "rival", window: "finMovimiento", faction: "legion", needsTarget: true,
    text: "Al acabar el movimiento del rival, si una unidad enemiga ha acabado a 8\" o menos de una de tu infantería no trabada: tu unidad mueve hasta D6\" (se aparta de ella)." },
  // --- Flota de invasión (Enjambre) ------------------------------------------------------
  regeneracion: { id: "regeneracion", name: "Regeneración rápida", cost: 1, phase: "disparo", phases: ["disparo", "combate"], turn: "rival", window: "objetivo", faction: "swarm",
    text: "Cuando una unidad enemiga elige como objetivo a una del Enjambre, en su disparo o su combate: hasta acabar la fase, No hay dolor 6+ (5+ si está en sinapsis). No sirve contra heridas mortales." },
  frenesiMortal: { id: "frenesiMortal", name: "Frenesí mortal", cost: 1, phase: "combate", phases: ["combate"], turn: "ambos", window: "objetivo", faction: "swarm",
    text: "En combate, cuando una unidad enemiga elige como objetivo a una del Enjambre: cada miniatura que caiga sin haber combatido sigue en la mesa con un 4+, combate en cuanto acabe el atacante y luego se retira." },
  oleadaAdrenal: { id: "oleadaAdrenal", name: "Oleada adrenal", cost: 2, phase: "combate", turn: "ambos", faction: "swarm",
    text: "Una unidad del Enjambre (y, si está en sinapsis, otra en sinapsis que aún pueda combatir): sus impactos críticos en combate salen con 5+ esta fase." },
  arrollar: { id: "arrollar", name: "Arrollar", cost: 1, phase: "combate", turn: "ambos", faction: "swarm",
    text: "Una unidad del Enjambre que va a combatir: al consolidar, 3\" más si acaba trabada; si está en sinapsis y ya no queda trabada, en su lugar un movimiento normal de 6\"." },
  imperativo: { id: "imperativo", name: "Imperativo depredador", cost: 1, phase: "mando", turn: "propio", faction: "swarm",
    choices: ["instintos", "hiperagresion", "depredadores"],
    text: "En tu mando: una unidad del Enjambre (y, si está en sinapsis, otra en sinapsis) gana otra hiperadaptación hasta tu siguiente mando (no la del ejército)." },
  enjambreSinFin: { id: "enjambreSinFin", name: "Enjambre sin fin", cost: 1, phase: "mando", turn: "propio", faction: "swarm",
    text: "En tu mando: una unidad de Multitud sin fin (Hormagaunts, Termagants, Gargoyles) que haya perdido miniaturas recupera D3+3 (y, si está en sinapsis, otra en sinapsis también)." },
};

/**
 * Tácticas de respuesta: la unidad mueve hasta D6" apartándose de la unidad enemiga que la ha
 * provocado (sin acabar trabada, sin salirse de la mesa ni meterse en escenografía sólida).
 */
function responsiveMove(s: GameState, unitId: string, from: string) {
  const [[d], rng] = rollDice(s.rng, 1, 6);
  s.rng = rng;
  s.rolls.push({ player: ownerOf(s, unitId), turn: s.turn, sides: 6, results: [d] });
  const mine = formationModels(s, unitId), theirs = formationModels(s, from);
  if (!mine.length || !theirs.length) return;
  const cx = mine.reduce((n, p) => n + p.x, 0) / mine.length, cz = mine.reduce((n, p) => n + p.z, 0) / mine.length;
  const ex = theirs.reduce((n, p) => n + p.x, 0) / theirs.length, ez = theirs.reduce((n, p) => n + p.z, 0) / theirs.length;
  const len = Math.hypot(cx - ex, cz - ez) || 1;
  const ux = (cx - ex) / len, uz = (cz - ez) / len;
  const ids = new Set(mine.map((p) => p.id));
  const foes = s.pieces.filter((p) => p.faction !== mine[0].faction).map((p) => ({ x: p.x, z: p.z, r: BASE_RADIUS[p.model] + ENGAGEMENT }));
  const friends = s.pieces.filter((p) => p.faction === mine[0].faction && !ids.has(p.id)).map((p) => ({ x: p.x, z: p.z, r: BASE_RADIUS[p.model] }));
  // Lo más lejos posible hasta D6": se prueba la distancia entera y se acorta si no cabe
  for (let k = d; k >= 0.5; k -= 0.5) {
    const moves = mine.map((p) => ({ id: p.id, x: p.x + ux * (k - 0.05), z: p.z + uz * (k - 0.05) }));
    const ok = moves.every((m) => {
      const p = mine.find((q) => q.id === m.id)!, r = BASE_RADIUS[p.model];
      return Math.abs(m.x) <= BOARD.w / 2 - r && Math.abs(m.z) <= BOARD.d / 2 - r && !onForbiddenTerrain(s.terrain, m.x, m.z, r)
        && !crossesSolid(s.terrain, p.x, p.z, m.x, m.z, r) && !foes.some((f) => Math.hypot(f.x - m.x, f.z - m.z) < f.r + r)
        && !friends.some((f) => Math.hypot(f.x - m.x, f.z - m.z) < f.r + r);
    });
    if (!ok) continue;
    for (const m of moves) { const p = s.pieces.find((q) => q.id === m.id)!; p.x = m.x; p.z = m.z; }
    note(s, "estratagema", `${unitName(s, unitId)} se aparta ${k.toFixed(1).replace(".", ",")}" (D6: ${d})`, ownerOf(s, unitId));
    return;
  }
  note(s, "estratagema", `${unitName(s, unitId)} no tiene sitio para apartarse (D6: ${d})`, ownerOf(s, unitId));
}

/** Nombres de las opciones (doctrinas e hiperadaptaciones). */
export const CHOICE_NAME: Record<string, string> = {
  devastador: "Doctrina devastadora", tactica: "Doctrina táctica", asalto: "Doctrina de asalto",
  instintos: "Instintos de enjambre", hiperagresion: "Hiperagresión", depredadores: "Depredadores de la colmena",
};

/** Multitud sin fin (11.ª): Hormagaunts, Termagants y Gargoyles. */
export const MULTITUDE = new Set(["garras", "escupidores", "gargolas"]);
const multitude = (s: GameState, unitId: string) => MULTITUDE.has(s.units.find((u) => u.id === unitId)?.datasheet ?? "");

/**
 * «Hasta dos unidades en sinapsis, o una»: la elegida y, si está en sinapsis, la más cercana en
 * sinapsis que cumpla `ok`.
 */
function withSecond(s: GameState, unitId: string, ok: (id: string) => boolean): string[] {
  if (!inSynapse(s, unitId)) return [unitId];
  const mine = unitModels(s, unitId);
  const near = (id: string) => Math.min(...unitModels(s, id).flatMap((b) => mine.map((a) => gap(disc(a), disc(b)))));
  const other = s.units.filter((u) => u.id !== unitId && u.faction === "swarm" && unitModels(s, u.id).length && !u.shocked && inSynapse(s, u.id) && ok(u.id))
    .sort((a, b) => near(a.id) - near(b.id))[0];
  return other ? [unitId, other.id] : [unitId];
}

/** Fuego defensivo (11.ª): alcance máximo del disparo rápido. */
export const SNAP_RANGE = 24;
/** Intervención heroica: alcance para cargar. */
export const HEROIC_RANGE = 12;

export const GRENADE_RANGE = 8;

export const STRAT_IDS = Object.keys(STRATAGEMS) as StratId[];

/** Voluntad de la colmena (11.ª): alcance desde el Tirano. */
export const HIVE_WILL_RANGE = 12;

/** ¿Abarata la Voluntad de la colmena esta estratagema? (una vez por ronda, a 12" de un Tirano) */
function hiveWill(s: GameState, unitId: string): boolean {
  const u = s.units.find((x) => x.id === unitId);
  if (!u || s.hiveWillRound === s.turn) return false;
  const mine = unitModels(s, unitId);
  return s.units.some((t) => t.faction === u.faction && DATASHEETS[t.datasheet].abilities.includes("voluntadColmena")
    && unitModels(s, t.id).some((q) => mine.some((p) => gap(disc(p), disc(q)) <= HIVE_WILL_RANGE + 1e-6)));
}

/** Lo que cuesta ahora la estratagema en esta unidad. */
export function stratCost(s: GameState, id: StratId, unitId: string): number {
  if (pheromoneTrail(s, id, unitId)) return 0;
  return Math.max(0, STRATAGEMS[id].cost - (hiveWill(s, unitId) ? 1 : 0) + (veilingSmoke(s, id, unitId) ? 1 : 0));
}

/** Rastro de feromonas (11.ª, Lictor): una vez por ronda, con un Lictor propio en la mesa, Llegada rápida cuesta 0 PM. */
function pheromoneTrail(s: GameState, id: StratId, unitId: string): boolean {
  if (id !== "llegadaRapida" || s.pheromoneRound === s.turn) return false;
  const u = s.units.find((x) => x.id === unitId);
  return !!u && s.units.some((t) => t.faction === u.faction && DATASHEETS[t.datasheet].abilities.includes("rastroFeromonas") && unitModels(s, t.id).length > 0);
}

/** Humo velado (11.ª, Rhino): Cortina de humo ya usada esta fase por su bando, pero la puede recibir por 1 PM más. */
function veilingSmoke(s: GameState, id: StratId, unitId: string): boolean {
  if (id !== "humo") return false;
  const u = s.units.find((x) => x.id === unitId);
  if (!u || !DATASHEETS[u.datasheet].abilities.includes("humoVelado")) return false;
  const me = ownerOf(s, unitId);
  return thisPhase(s).some((x) => x.id === "humo" && ownerOf(s, x.unit) === me);
}

/** El jugador (0/1) que manda la unidad. */
const ownerOf = (s: GameState, unitId: string) => seatOf(s, s.units.find((u) => u.id === unitId)!.faction) as 0 | 1;

/** Estratagemas usadas esta fase. */
const thisPhase = (s: GameState) => (s.turnLog.strats ?? []).filter((x) => (x.phase ?? s.phase) === s.phase);

/** ¿Por qué no se puede usar? (null = se puede) */
export function stratBlocked(s: GameState, id: StratId, unitId: string): string | null {
  const st = STRATAGEMS[id];
  const u = s.units.find((x) => x.id === unitId);
  if (!s.rulesMode || s.gameOver) return "Solo en modo reglas.";
  if (id === "llegadaRapida") {
    // La unidad está en reserva (no en la mesa): la primera de su grupo, sin estar embarcada
    if (!u || !reserveUnits(s).some((r) => r.id === unitId)) return "Solo una unidad en reserva.";
    if (s.turn < 2) return "Desde la ronda 2.";
  } else if (!u || !s.pieces.some((p) => p.unit === unitId)) return "Unidad destruida.";
  const me = ownerOf(s, unitId);
  const mine = me === s.active;
  if (st.turn === "propio" && !mine) return "Solo en tu turno.";
  if (st.turn === "rival" && mine) return "Solo en el turno del rival.";
  if (st.faction && u.faction !== st.faction) return "No es de tu bando.";
  if (st.window) {
    if (s.reaction?.kind !== st.window || s.reaction.player !== me) return st.window === "objetivo" ? "Solo cuando el rival la elige como objetivo." : "Solo en su momento del turno del rival.";
    if (st.window === "objetivo") {
      if (!(st.phases ?? [st.phase]).includes(s.phase)) return `Solo en la fase de ${(st.phases ?? [st.phase]).join(" o ")}.`;
      if (!s.reaction.target || !formation(s, s.reaction.target).includes(unitId)) return "Solo la unidad atacada.";
      if ((id === "muerteDigna" || id === "frenesiMortal") && (s.turnLog.fought ?? []).includes(unitId)) return "Ya ha combatido.";
    }
    if (id === "tacticas") {
      if (!["infanteria", "montada"].includes(DATASHEETS[u.datasheet].type)) return "Solo infantería o montada.";
      if (isEngaged(s, unitId)) return "Trabada en combate.";
    } }
  else if (s.phase !== st.phase) return `Solo en la fase de ${st.phase}.`;
  const used = thisPhase(s);
  if (used.some((x) => x.id === id && ownerOf(s, x.unit) === me) && !veilingSmoke(s, id, unitId)) return "Ya usada esta fase.";
  if (st.oncePerBattle && (s.oncePerBattle?.[me] ?? []).includes(id)) return "Ya usada en esta partida.";
  if (used.some((x) => formation(s, unitId).includes(x.unit))) return "Esta unidad ya ha recibido una estratagema esta fase.";
  if (s.cp[me] < stratCost(s, id, unitId)) return "No quedan PM.";
  if (id === "valor") return u.shocked ? null : "No está desmoralizada.";
  if (u.shocked) return "Desmoralizada: no recibe estratagemas.";
  const ds = DATASHEETS[u.datasheet];
  const ranged = ds.weapons.concat(ds.leaderWeapons ?? []).some((w) => WEAPONS[w].range !== "CC");
  if (id === "granadas") {
    if (!formation(s, unitId).some((f) => DATASHEETS[s.units.find((x) => x.id === f)!.datasheet].keywords?.includes("explosivos"))) return "No lleva explosivos.";
    if (isEngaged(s, unitId)) return "Trabada en combate.";
    const mv = s.turnLog.moves[unitId];
    if (mv && mv.kind !== "normal") return mv.kind === "avanzar" ? "Ha avanzado." : "Se ha retirado.";
    if (!grenadeTargets(s, unitId).length) return "Ningún enemigo visible a 8\" o menos.";
  }
  if (id === "repeticion" && s.turnLog.charges?.[unitId]) return "Ya ha cargado.";
  if (id === "impacto") {
    if (ds.type !== "vehiculo" && ds.type !== "monstruo") return "Solo monstruos y vehículos.";
    if (!s.turnLog.charges?.[unitId]?.success) return "No ha cargado con éxito este turno.";
    if (!isEngaged(s, unitId)) return "No está trabada.";
  }
  if (id === "desafio") {
    if (!formation(s, unitId).some((f) => DATASHEETS[s.units.find((x) => x.id === f)!.datasheet].character)) return "No hay ningún personaje en la unidad.";
    if ((s.turnLog.fought ?? []).includes(unitId)) return "Ya ha combatido.";
  }
  if (id === "contraofensiva") {
    const fought = s.turnLog.fought ?? [];
    const last = fought.length ? s.units.find((x) => x.id === fought[fought.length - 1]) : undefined;
    if (!last || last.faction === u.faction) return "Justo después de que combata una unidad enemiga.";
    if (fought.includes(unitId) || !isEngaged(s, unitId)) return "No puede combatir.";
  }
  if (id === "fuegoDefensivo") {
    if (isEngaged(s, unitId)) return "Trabada en combate.";
    if (!ranged) return "No tiene armas a distancia.";
    if (!snapTargets(s, unitId).length) return `Ningún enemigo visible a ${SNAP_RANGE}" o menos.`;
  }
  if (id === "humo" && !ds.keywords?.includes("humo")) return "No tiene humo.";
  if (id === "intervencion") {
    if (isEngaged(s, unitId)) return "Trabada en combate.";
    if (ds.type === "vehiculo" && !ds.keywords?.includes("andador")) return "Solo vehículos andadores.";
    if (!heroicTargets(s, unitId).length) return `Ningún enemigo que haya cargado a ${HEROIC_RANGE}" o menos.`;
  }
  if ((id === "poderAngeles" || id === "oleadaAdrenal" || id === "arrollar") && ((s.turnLog.fought ?? []).includes(unitId) || !isEngaged(s, unitId))) return "Solo una unidad que va a combatir.";
  if ((id === "tormenta" || id === "repeticion") && performing(s, unitId)) return "Está haciendo una acción: no dispara ni carga.";
  if (id === "tormenta" && !ranged) return "No tiene armas a distancia.";
  if (id === "tormenta" && (s.turnLog.shot?.[unitId] ?? []).length) return "Ya ha disparado.";
  if (id === "enjambreSinFin") {
    if (!multitude(s, unitId)) return "Solo unidades de Multitud sin fin.";
    if (unitModels(s, unitId).length >= u.startingModels) return "No ha perdido miniaturas.";
  }
  return null;
}

/** Enemigos visibles a 24" a los que la unidad puede hacer fuego defensivo. */
export function snapTargets(s: GameState, unitId: string): string[] {
  const mine = unitModels(s, unitId);
  const u = s.units.find((x) => x.id === unitId);
  if (!u) return [];
  return s.units.filter((e) => e.faction !== u.faction && unitModels(s, e.id).length && !isGuarded(s, e.id)).filter((e) => {
    const theirs = unitModels(s, e.id);
    return mine.some((a) => theirs.some((b) => gap(disc(a), disc(b)) <= SNAP_RANGE + 1e-6 && seen(s, a, b, e.id) !== "oculta"));
  }).map((e) => e.id);
}

/** Unidades enemigas que han cargado esta fase, a 12" o menos (Intervención heroica). */
export function heroicTargets(s: GameState, unitId: string): string[] {
  const mine = unitModels(s, unitId);
  const u = s.units.find((x) => x.id === unitId);
  if (!u) return [];
  return Object.entries(s.turnLog.charges ?? {}).filter(([id, c]) => c.success && s.units.find((x) => x.id === id)?.faction !== u.faction)
    .map(([id]) => id).filter((id, i, a) => a.indexOf(id) === i)
    .filter((id) => unitModels(s, id).some((b) => mine.some((a) => gap(disc(a), disc(b)) <= HEROIC_RANGE + 1e-6)));
}

/** Enemigos a los que puede lanzar granadas (visibles, a 8" o menos de alguna miniatura). */
export function grenadeTargets(s: GameState, unitId: string): string[] {
  const mine = unitModels(s, unitId);
  const u = s.units.find((x) => x.id === unitId);
  if (!u) return [];
  return s.units.filter((e) => e.faction !== u.faction && s.pieces.some((p) => p.unit === e.id)).filter((e) => {
    const theirs = unitModels(s, e.id);
    return !isEngaged(s, e.id) && mine.some((a) => theirs.some((b) => gap(disc(a), disc(b)) <= GRENADE_RANGE && seen(s, a, b, e.id) !== "oculta"));
  }).map((e) => e.id);
}

/** Gasta los PM y deja la estratagema activa para la unidad (muta `s`). */
export function applyStratagem(s: GameState, id: StratId, unitId: string, target?: string, choice?: string): boolean {
  if (stratBlocked(s, id, unitId)) return false;
  const opts = STRATAGEMS[id].choices;
  if (opts && (!choice || !opts.includes(choice))) return false;
  if (id === "imperativo" && choice === s.adaptation) return false;
  if (id === "granadas" && (!target || !grenadeTargets(s, unitId).includes(target))) return false;
  if (id === "fuegoDefensivo" && (!target || !snapTargets(s, unitId).includes(target))) return false;
  if (id === "intervencion" && (!target || !heroicTargets(s, unitId).includes(target))) return false;
  const me = ownerOf(s, unitId);
  const cost = stratCost(s, id, unitId);
  const pher = pheromoneTrail(s, id, unitId);
  const will = !pher && cost < STRATAGEMS[id].cost;
  if (will) s.hiveWillRound = s.turn;
  if (pher) s.pheromoneRound = s.turn;
  s.cp = [...s.cp] as [number, number];
  s.cp[me] -= cost;
  s.turnLog.strats = [...(s.turnLog.strats ?? []), { id, unit: unitId, phase: s.phase }];
  if (STRATAGEMS[id].oncePerBattle) {
    const o = s.oncePerBattle ?? [[], []];
    s.oncePerBattle = [o[0], o[1]].map((x, i) => (i === me ? [...x, id] : x)) as [string[], string[]];
  }
  note(s, "estratagema", `Estratagema ${STRATAGEMS[id].name} (${cost} PM${will ? ", Voluntad de la colmena" : pher ? ", Rastro de feromonas" : ""}) en ${unitName(s, unitId)}${target ? ` contra ${unitName(s, target)}` : ""}${choice ? `: ${CHOICE_NAME[choice] ?? choice}` : ""}`, me);
  if (id === "valor") for (const f of formation(s, unitId)) s.units.find((x) => x.id === f)!.shocked = false;
  if (id === "granadas") throwGrenades(s, unitId, target!);
  if (id === "enjambreSinFin") for (const g of withSecond(s, unitId, (x) => multitude(s, x) && unitModels(s, x).length < s.units.find((q) => q.id === x)!.startingModels)) endlessWave(s, g);
  if (id === "blindaje" && s.reaction?.attacker) {
    s.turnLog.contempt = [...(s.turnLog.contempt ?? []), { attacker: s.reaction.attacker, target: formation(s, unitId)[0] }];
  }
  if (id === "regeneracion") {
    const fnp = inSynapse(s, unitId) ? 5 : 6;
    for (const g of formation(s, unitId)) s.turnLog.regen = { ...(s.turnLog.regen ?? {}), [g]: fnp };
    note(s, "estratagema", `${unitName(s, unitId)}: No hay dolor ${fnp}+ esta fase`, me);
  }
  if (id === "muerteDigna" || id === "frenesiMortal") {
    for (const g of formation(s, unitId)) s.turnLog.undying = { ...(s.turnLog.undying ?? {}), [g]: id };
  }
  if (id === "llegadaRapida") s.pendingIngress = { unit: unitId, cost };
  if (id === "tacticas" && target) responsiveMove(s, unitId, target);
  if (id === "estrategiaAdaptativa" && choice) {
    s.unitDoctrines = { ...(s.unitDoctrines ?? {}), [unitId]: choice as "devastador" | "tactica" | "asalto" };
  }
  if (id === "imperativo" && choice) {
    const also = withSecond(s, unitId, (x) => s.units.find((q) => q.id === x)?.faction === "swarm");
    for (const g of also) s.unitAdaptations = { ...(s.unitAdaptations ?? {}), [g]: choice as "instintos" | "hiperagresion" | "depredadores" };
    if (also.length > 1) note(s, "estratagema", `También ${unitName(s, also[1])}`, me);
  }
  if (id === "oleadaAdrenal") {
    const also = withSecond(s, unitId, (x) => isEngaged(s, x) && !(s.turnLog.fought ?? []).includes(x) && s.units.find((q) => q.id === x)?.faction === "swarm");
    if (also[1]) { s.turnLog.strats = [...s.turnLog.strats!, { id, unit: also[1], phase: s.phase }]; note(s, "estratagema", `También ${unitName(s, also[1])}`, me); }
  }
  if (id === "impacto") crushingImpact(s, unitId);
  if (id === "fuegoDefensivo") snapShoot(s, unitId, target!);
  if (id === "intervencion") heroicCharge(s, unitId, target!);
  if (id === "contraofensiva") { s.turnLog.fightPick = me; s.turnLog.counter = unitId; }
  return true;
}

/** Impacto aplastante: tantos dados como la Resistencia; 1 = herida mortal propia, 5+ = al enemigo (6 como mucho). */
function crushingImpact(s: GameState, unitId: string) {
  const ds = DATASHEETS[s.units.find((u) => u.id === unitId)!.datasheet];
  const mine = unitModels(s, unitId);
  const foe = s.units.find((e) => e.faction !== s.units.find((u) => u.id === unitId)!.faction
    && unitModels(s, e.id).some((b) => mine.some((a) => gap(disc(a), disc(b)) <= ENGAGEMENT + 1e-6)));
  if (!foe) return;
  const [dice, rng] = rollDice(s.rng, ds.profile.T, 6);
  s.rng = rng;
  s.rolls.push({ player: s.active, turn: s.turn, sides: 6, results: dice });
  const self = dice.filter((d) => d === 1).length, hit = Math.min(6, dice.filter((d) => d >= 5).length);
  note(s, "carga", `Impacto aplastante: ${dice.join(" ")} — ${hit} al enemigo, ${self} para sí`);
  if (hit) mortalWounds(s, foe.id, hit, "Impacto aplastante", 0, unitId);
  if (self) mortalWounds(s, unitId, self, "Impacto aplastante");
}

/** Fuego defensivo: disparo rápido con todas las armas a distancia que lleguen (solo impactan los 6). */
function snapShoot(s: GameState, unitId: string, target: string) {
  const u = s.units.find((x) => x.id === unitId)!;
  const ds = DATASHEETS[u.datasheet];
  const theirs = () => unitModels(s, target);
  const byW = new Map<string, Piece[]>();
  for (const p of unitModels(s, unitId)) for (const wid of pieceWeaponIds(ds, p)) {
    const w = WEAPONS[wid];
    if (w.range === "CC") continue;
    const ok = theirs().some((b) => gap(disc(p), disc(b)) <= Math.min(SNAP_RANGE, w.range as number) + 1e-6 && seen(s, p, b, target) !== "oculta");
    if (ok) byW.set(wid, [...(byW.get(wid) ?? []), p]);
  }
  for (const [wid, models] of byW) {
    if (!theirs().length) break;
    const d = Math.min(...models.flatMap((a) => theirs().map((b) => gap(disc(a), disc(b)))));
    performAttack(s, "disparo", unitId, models, WEAPONS[wid], target, { distance: d, overwatch: true });
  }
}

/** Intervención heroica: 2D6; si alcanza para quedar trabada (a 2"), entra en contacto y golpea primero. */
function heroicCharge(s: GameState, unitId: string, target: string) {
  const mine = formationModels(s, unitId), theirs = unitModels(s, target);
  const d = Math.min(...mine.flatMap((a) => theirs.map((b) => gap(disc(a), disc(b)))));
  const [dice, rng] = rollDice(s.rng, 2, 6);
  s.rng = rng;
  s.rolls.push({ player: ownerOf(s, unitId), turn: s.turn, sides: 6, results: dice });
  const roll = dice[0] + dice[1];
  const need = Math.max(2, Math.ceil(d - ENGAGEMENT - 1e-6));
  const success = roll >= d - ENGAGEMENT;
  note(s, "carga", `${unitName(s, unitId)} interviene contra ${unitName(s, target)}: 2D6 = ${roll} (necesita ${need}) — ${success ? "llega" : "no llega"}`);
  s.turnLog.charges = { ...(s.turnLog.charges ?? {}) };
  for (const f of formation(s, unitId)) s.turnLog.charges[f] = { target, roll, need, success };
  if (success) chargeInto(s, unitId, target, roll);
}

export function hasStrat(s: GameState, id: StratId, unitId: string): boolean {
  return (s.turnLog.strats ?? []).some((x) => x.id === id && x.unit === unitId);
}

/** Granadas: una miniatura (la más cercana) lanza 6D6 a 4+; cada éxito, una herida mortal. */
function throwGrenades(s: GameState, unitId: string, target: string) {
  const theirs = unitModels(s, target);
  const thrower = unitModels(s, unitId).map((p) => ({ p, d: Math.min(...theirs.map((q) => gap(disc(p), disc(q)))) })).sort((a, b) => a.d - b.d)[0];
  if (!thrower) return;
  performAttack(s, "disparo", unitId, [thrower.p], WEAPONS.granadas, target, { distance: thrower.d, mortal: true });
}

/** Oleada sin fin: vuelven D3+1 Garras (sin pasar de las iniciales), pegadas a la unidad. */
function endlessWave(s: GameState, unitId: string) {
  const u = s.units.find((x) => x.id === unitId)!;
  const models = unitModels(s, unitId);
  const [d, rng] = rollDice(s.rng, 1, 3);
  s.rng = rng;
  s.rolls.push({ player: s.active, turn: s.turn, sides: 3, results: d });
  const roll = d[0] + 3;                                                   // Enjambre sin fin: D3+3
  const n = Math.min(roll, u.startingModels - models.length);
  respawn(s, unitId, n, models[0]);
  note(s, "estratagema", `${unitName(s, unitId)} recupera ${n} miniatura${n === 1 ? "" : "s"} (${d[0]}+3)`);
}
