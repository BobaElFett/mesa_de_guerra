import { disembark, embark } from "../rules/transports";
import { chooseRole, deployUnit, startAlternateDeploy, noteRedeploy, redeployToReserve } from "../rules/deployment";
import { APP_VERSION } from "./version";
import { desperateEscape, floatingDeath, shadowInTheWarp } from "../rules/eleventh";
import { inMinefield, reactAfterShot, setBurrow, setRestrain, snapshotReactive } from "../rules/swarm48";
import { cancelSeed, homerSweep, seedMines, setHomer, setOptics, startWinged, useHomer } from "../rules/abilities49";
import { discardSecondary, SecondaryId, setupSecondaries } from "../rules/secondaries";
import { applyArrival } from "../rules/reserves";
import { syncRelic } from "../rules/relic";
import { applyPsychic } from "../rules/psychic";
import { DATASHEETS } from "../rules/datasheets";
import { note, unitName } from "../rules/history";
import { declareCharge, resolveReactionWindow } from "../rules/reactions";
import { applyStratagem, StratId, STRATAGEMS } from "../rules/stratagems";
import type { MissionId } from "../rules/missions";
import { ForceDisposition, primaryAction, setupDispositions } from "../rules/primaries";
import { ActionId, cancelActions, startAction } from "../rules/operations";
import { openTargetReaction } from "../rules/reactions";
import { attackTarget, shootingOptions } from "../rules/shooting";
import { fightOptions, unfought } from "../rules/melee";
import { AdaptationId, DoctrineId, setAcumen, setAdaptation, setDoctrine } from "../rules/detachments";
import { formation } from "../rules/leaders";
import { Faction, GameState, BOARD, cloneState, createInitialState, TerrainKind, TerrainPiece, TERRAIN, factionAt, seatOf } from "./state";
import { rollDice } from "./rng";
import { advancePhase, endTurn } from "../rules/turn";
import type { MoveKind } from "../rules/movement";
import { flies } from "../rules/movement";
import { applyShootAll, applyShoot } from "../rules/shooting";
import { applyCharge, applyFight } from "../rules/melee";
import { deployArmies, ArmyList } from "../rules/armies";

// Toda acción sobre la mesa es una orden. El estado se obtiene aplicando las órdenes
// en orden desde la mesa inicial: así hay deshacer, guardado y, más adelante, juego en línea
// (se envían las órdenes, no el estado).

export type Command =
  | { type: "move"; id: string; x: number; z: number }
  | { type: "rotate"; id: string; rot: number }
  /** Mover (y girar) varias miniaturas a la vez: un solo paso de deshacer. */
  | { type: "moveMany"; moves: PieceMove[] }
  | { type: "roll"; count: number; sides: number }
  /** Poner una pieza de escenografía (recibe el id T<n> siguiente). */
  | { type: "addTerrain"; kind: TerrainKind; x: number; z: number; rot: number }
  | { type: "removeTerrain"; ids: string[] }
  /** Sustituye la escenografía por un mapa entero (#51). */
  | { type: "setTerrain"; pieces: TerrainPiece[] }
  /** Sustituye los ejércitos por dos listas desplegadas en sus zonas. */
  /**
   * Ejércitos de la partida. `legion` es la lista del asiento 0 y `swarm` la del asiento 1 (los nombres
   * vienen de cuando solo había dos facciones); `players` dice qué facción lleva cada asiento
   * (por defecto, Legión y Enjambre).
   */
  | { type: "setArmies"; legion: ArmyList; swarm: ArmyList; players?: [Faction, Faction]; mission?: MissionId; dispositions?: [ForceDisposition | null, ForceDisposition | null]; conditions?: "noche" | "tormenta"; campaign?: number; secondaries?: boolean; firstTurn?: "tirada"; deployment?: "alterno" }
  /** Objetivos secundarios (#97): descartar una orden de la mano por 1 PM. */
  | { type: "startAction"; unit: string; action: ActionId; objective?: string; area?: string; target?: string }
  | { type: "discardSecondary"; id: SecondaryId }
  /** Mesa libre: retirar miniaturas a mano (bajas, recolocar…). */
  | { type: "removePieces"; ids: string[] }
  /** Volver a tirar algunos dados de la última tirada (por índice). */
  | { type: "reroll"; indices: number[] }
  | { type: "endTurn" }
  /** Modo reglas: pasa a la fase siguiente (y al otro jugador tras el combate). */
  | { type: "nextPhase" }
  | { type: "setRulesMode"; on: boolean }
  /** Fase de disparo: una unidad dispara un arma a una unidad enemiga. */
  | { type: "shoot"; unit: string; weapon: string; target: string }
  /** Panel de ataque (#127): varias armas al mismo objetivo, de una vez. */
  | { type: "shootAll"; unit: string; target: string; weapons: string[] }
  /** Fase de carga: declarar una carga (tira 2D6 y, si llega, entra en contacto). */
  | { type: "charge"; unit: string; target: string }
  /** Fase de combate: la unidad se agrupa, golpea a la enemiga y consolida. */
  | { type: "fight"; unit: string; target: string }
  /** Fase de movimiento: la unidad elige mover, avanzar (tira 1D6) o retirarse. */
  | { type: "declareMove"; unit: string; kind: MoveKind; fly?: boolean }
  /** Gastar puntos de mando (p. ej. 1 PM para repetir una tirada). */
  | { type: "spendCP"; player: 0 | 1; amount: number }
  /** Estratagema: gasta PM y da su efecto a una unidad del jugador activo. */
  | { type: "stratagem"; id: StratId; unit: string; target?: string; choice?: string }
  | { type: "setDoctrine"; doctrine: DoctrineId | null }
  /** Astucia alienígena (11.ª): redesplegar la unidad a la reserva estratégica. */
  | { type: "redeployReserve"; unit: string }
  /** Reacciones opcionales del Enjambre: que la unidad no haga sola sus oleadas o Horrores acechantes. */
  | { type: "restrain"; unit: string; on: boolean }
  /** Enjambre alado (11.ª, Gargoyles): tras disparar, recolocarse hasta 6". */
  | { type: "winged"; unit: string }
  /** Sembrar minas (11.ª, Biovores): unas Spore Mines nuevas en vez de disparar. */
  | { type: "seedMines"; unit: string }
  /** Baliza de teletransporte (11.ª, Terminators): colocarla en el despliegue. */
  | { type: "setHomer"; unit: string; x: number; z: number }
  /** Llegada rápida pendiente junto a la baliza (+1 PM). */
  | { type: "useHomer" }
  /** Munición y ópticas especiales (11.ª, Eliminators): marcar en vez de ignorar la cobertura. */
  | { type: "optics"; unit: string; mark: boolean }
  /** Sombra en la disformidad (11.ª): el Enjambre la desata en una fase de mando. */
  | { type: "shadow" }
  /** Muerte desde abajo (11.ª, Raveners): al acabar el turno del rival, a la reserva. */
  | { type: "burrow"; unit: string; on: boolean }
  /** Perspicacia estratégica (11.ª): doctrina propia de la unidad del capitán. */
  | { type: "unitDoctrine"; unit: string; doctrine: DoctrineId | null }
  | { type: "setAdaptation"; adaptation: AdaptationId }
  | { type: "psychic"; unit: string; target: string }
  /** Una unidad en reserva llega a la mesa con centro en (x, z) (#56). */
  | { type: "arrive"; unit: string; x: number; z: number }
  /** Despliegue alterno (11.ª): da por colocada la unidad (ya movida a su sitio) y pasa el turno. */
  | { type: "deployUnit"; unit: string }
  /** Transportes (11.ª): subir tras moverse; bajar con centro en (x, z). */
  | { type: "embark"; unit: string; transport: string }
  /** Llegada rápida que no se puede (o no se quiere) colocar: se devuelve el PM. */
  | { type: "cancelIngress" }
  | { type: "disembark"; unit: string; x: number; z: number }
  /** Quien ganó la tirada de atacante elige (11.ª, paso 5). */
  | { type: "chooseRole"; attack: boolean }
  /** El defensor de una carga en espera decide si hace fuego defensivo (#50). */
  | { type: "reactCharge"; fire: boolean }
  /** Ventana de reacción (11.ª): usar una estratagema (o nada) en el turno del rival. */
  | { type: "react"; id?: StratId; unit?: string; target?: string };

export interface PieceMove { id: string; x: number; z: number; rot?: number }

const MAX_ROLLS = 30;

/** Aplica una orden y devuelve un estado nuevo. Pura: no modifica `state`. */
/**
 * 11.ª: antes de un ataque válido, el dueño del objetivo puede reaccionar (ventana «objetivo»).
 * Devuelve true si la partida queda esperando su decisión. Muta `s`.
 */
function targetWindow(s: GameState, cmd: Command, unit: string, target: string): boolean {
  if (!s.rulesMode || s.reaction) return false;
  const t = attackTarget(s, target);
  if (cmd.type === "fight") {
    const o = fightOptions(s, unit);
    if (o.blocked || !o.targets.some((x) => x.unit === t)) return false;
  } else {
    const o = shootingOptions(s, unit);
    if (o.blocked) return false;
    const ws = cmd.type === "shoot" ? [cmd.weapon] : cmd.type === "shootAll" ? cmd.weapons : [];
    if (!o.weapons.some((w) => ws.includes(w.weapon.id) && w.targets.some((x) => x.unit === t && !x.blocked))) return false;
  }
  return openTargetReaction(s, unit, t, cmd);
}

export function applyCommand(state: GameState, cmd: Command): GameState {
  // Con una carga en espera de la decisión del defensor, solo vale esa decisión (y dados sueltos)
  if (state.pendingCharge && cmd.type !== "reactCharge" && cmd.type !== "roll" && cmd.type !== "reroll") return state;
  // Ventana de reacción abierta: «Siguiente fase» equivale a no reaccionar (en partidas en red, solo
  // la puede pasar quien decide, ver protocol.ts); lo demás espera
  if (state.reaction && cmd.type === "nextPhase") cmd = { type: "react" };
  if (state.reaction && cmd.type !== "react" && cmd.type !== "roll" && cmd.type !== "reroll") return state;
  // Llegada rápida pendiente: solo colocarla (o renunciar)
  if (state.pendingIngress && !(cmd.type === "arrive" && cmd.unit === state.pendingIngress.unit) && cmd.type !== "cancelIngress" && cmd.type !== "useHomer" && cmd.type !== "roll") return state;
  // 11.ª: la fase de combate no acaba hasta que hayan combatido todas las unidades que pueden, de los
  // dos bandos (antes, el activo podía cerrarla sin que el rival devolviera los golpes)
  if (cmd.type === "nextPhase" && unfought(state).length) return state;
  // Despliegue alterno: la batalla no empieza hasta que estén todas las unidades colocadas
  if (cmd.type === "nextPhase" && state.rulesMode && state.phase === "despliegue" && state.deploy && (state.deploy.next !== null || state.roleChoice !== undefined)) return state;
  const s = cloneState(state);
  switch (cmd.type) {
    case "move": {
      const p = s.pieces.find((q) => q.id === cmd.id);
      if (!p) break;
      p.x = clamp(cmd.x, -BOARD.w / 2, BOARD.w / 2);
      p.z = clamp(cmd.z, -BOARD.d / 2, BOARD.d / 2);
      break;
    }
    case "rotate": {
      const p = s.pieces.find((q) => q.id === cmd.id);
      if (p) p.rot = cmd.rot;
      break;
    }
    case "moveMany": {
      for (const m of cmd.moves) {
        const p = s.pieces.find((q) => q.id === m.id) ?? s.terrain.find((q) => q.id === m.id);
        if (!p) continue;
        p.x = clamp(m.x, -BOARD.w / 2, BOARD.w / 2);
        p.z = clamp(m.z, -BOARD.d / 2, BOARD.d / 2);
        if (m.rot !== undefined) p.rot = m.rot;
      }
      // Astucia alienígena: cada unidad que se recoloca tras el despliegue cuenta
      if (s.rulesMode && s.phase === "despliegue" && s.redeploy && !s.redeploy.closed)
        for (const u of new Set(cmd.moves.map((m) => s.pieces.find((q) => q.id === m.id)?.unit).filter(Boolean) as string[])) noteRedeploy(s, u);
      // 11.ª: una unidad que mueve no completa la acción que estaba haciendo
      if (s.rulesMode && s.turnLog.actions?.length) {
        const moved = [...new Set(cmd.moves.map((m) => s.pieces.find((q) => q.id === m.id)?.unit).filter(Boolean) as string[])];
        cancelActions(s, moved);
      }
      break;
    }
    case "roll": {
      const count = clamp(Math.round(cmd.count), 1, 60);
      const sides = clamp(Math.round(cmd.sides), 2, 20);
      const [results, rng] = rollDice(s.rng, count, sides);
      s.rng = rng;
      s.rolls.push({ player: s.active, turn: s.turn, sides, results });
      if (s.rolls.length > MAX_ROLLS) s.rolls.splice(0, s.rolls.length - MAX_ROLLS);
      break;
    }
    case "setTerrain": {
      // Mapa entero (de ejemplo o aleatorio): sustituye toda la escenografía
      s.terrain = cmd.pieces.filter((t) => t.kind in TERRAIN).map((t, i) => ({ id: `T${i + 1}`, kind: t.kind, x: t.x, z: t.z, rot: t.rot }));
      s.nextTerrainId = s.terrain.length + 1;
      break;
    }
    case "addTerrain": {
      if (!(cmd.kind in TERRAIN)) break;
      s.terrain.push({
        id: `T${s.nextTerrainId}`, kind: cmd.kind,
        x: clamp(cmd.x, -BOARD.w / 2, BOARD.w / 2), z: clamp(cmd.z, -BOARD.d / 2, BOARD.d / 2), rot: cmd.rot,
      });
      s.nextTerrainId += 1;
      break;
    }
    case "setArmies": {
      deployArmies(s, cmd.legion, cmd.swarm, cmd.mission, cmd.players);
      delete s.homers; delete s.redeploy; delete s.pheromoneRound; delete s.doctrine; delete s.doctrineUses; delete s.doctrineTurn; delete s.unitDoctrines; delete s.adaptation; delete s.unitAdaptations;
      if (s.mission === "disposicion") setupDispositions(s, cmd.dispositions);
      if (cmd.conditions) s.conditions = cmd.conditions; else delete s.conditions;
      if (cmd.campaign) s.campaignBattle = cmd.campaign; else delete s.campaignBattle;
      setupSecondaries(s, !!cmd.secondaries);
      delete s.first;
      if (cmd.firstTurn === "tirada") s.firstTurnRoll = true; else delete s.firstTurnRoll;
      delete s.deploy; delete s.roleChoice;
      if (cmd.deployment === "alterno") startAlternateDeploy(s);
      break;
    }
    case "deployUnit": deployUnit(s, cmd.unit); break;
    case "chooseRole": chooseRole(s, cmd.attack); break;
    case "embark": embark(s, cmd.unit, cmd.transport); break;
    case "disembark": disembark(s, cmd.unit, cmd.x, cmd.z); break;
    case "discardSecondary": discardSecondary(s, cmd.id); break;
    case "startAction": {
      // Solo la acción de su primaria
      const u = s.units.find((x) => x.id === cmd.unit);
      if (!u || primaryAction(s, seatOf(s, u.faction) as 0 | 1) !== cmd.action) break;
      startAction(s, cmd.unit, cmd.action, { objective: cmd.objective, area: cmd.area, target: cmd.target });
      break;
    }
    case "removePieces": {
      const gone = new Set(cmd.ids);
      s.pieces = s.pieces.filter((p) => !gone.has(p.id));
      break;
    }
    case "removeTerrain": {
      const gone = new Set(cmd.ids);
      s.terrain = s.terrain.filter((t) => !gone.has(t.id));
      break;
    }
    case "reroll": {
      const r = s.rolls.at(-1);
      if (!r) break;
      const idx = [...new Set(cmd.indices)].filter((i) => Number.isInteger(i) && i >= 0 && i < r.results.length).sort((a, b) => a - b);
      if (!idx.length) break;
      const [vals, rng] = rollDice(s.rng, idx.length, r.sides);
      s.rng = rng;
      idx.forEach((i, k) => { r.results[i] = vals[k]; });
      r.rerolled = [...new Set([...(r.rerolled ?? []), ...idx])].sort((a, b) => a - b);
      break;
    }
    case "endTurn": {
      endTurn(s);
      break;
    }
    case "nextPhase": {
      if (s.phase === "despliegue" && s.redeploy) s.redeploy.closed = true;   // se acaba el redespliegue
      advancePhase(s);
      break;
    }
    case "declareMove": {
      if (!s.units.some((u) => u.id === cmd.unit)) break;
      if (s.turnLog.moves[cmd.unit]?.arrived) break;                       // recién llegada: no mueve más
      if (s.rulesMode && cmd.kind === "retirarse") note(s, "mover", `${unitName(s, cmd.unit)} se retira del combate`);
      if (s.rulesMode && cmd.kind === "avanzar" && inMinefield(s, cmd.unit)) break;   // Biocampo de minas (11.ª)
      const move: { kind: MoveKind; advance?: number; fly?: boolean } = { kind: cmd.kind };
      if (cmd.fly && flies(s, cmd.unit)) {                                  // 11.ª: surca los cielos (−2")
        move.fly = true;
        if (s.rulesMode) note(s, "mover", `${unitName(s, cmd.unit)} surca los cielos (−2")`);
      }
      const turbo = cmd.kind === "avanzar" && (DATASHEETS[s.units.find((u) => u.id === cmd.unit)!.datasheet].abilities as string[]).includes("turbo");
      if (turbo) {
        move.advance = 6;
        if (s.rulesMode) note(s, "mover", `${unitName(s, cmd.unit)} acelera: +6"`);
      } else if (cmd.kind === "avanzar") {
        const [[d], rng] = rollDice(s.rng, 1, 6);
        s.rng = rng;
        move.advance = d;
        s.rolls.push({ player: s.active, turn: s.turn, sides: 6, results: [d] });
        if (s.rulesMode) note(s, "mover", `${unitName(s, cmd.unit)} avanza: D6 = ${d}`);
        // Perfectamente adaptado (Flota de invasión): una vez por turno, repite un avance de 1 o 2
        const adaptedBy = formation(s, cmd.unit).find((id) => s.units.find((u) => u.id === id)?.enhancement === "adaptado" && !(s.turnLog.adapted ?? []).includes(id));
        if (s.rulesMode && adaptedBy && d <= 2) {
          const [[d2], r3] = rollDice(s.rng, 1, 6);
          s.rng = r3;
          s.rolls.push({ player: s.active, turn: s.turn, sides: 6, results: [d2] });
          move.advance = d2;
          s.turnLog.adapted = [...(s.turnLog.adapted ?? []), adaptedBy];
          note(s, "mover", `Perfectamente adaptado: repite el avance, D6 = ${d2}`);
        }
        // Velo del tiempo (11.ª, Librarian): tirada psíquica; con un 1 queda desmoralizada, y el avance es un 6
        const seer = formation(s, cmd.unit).find((id) => (DATASHEETS[s.units.find((u) => u.id === id)!.datasheet].abilities as string[]).includes("velo"));
        const unit = s.units.find((u) => u.id === cmd.unit)!;
        if (s.rulesMode && seer && (move.advance ?? d) < 6 && !unit.shocked) {
          const [[p], r2] = rollDice(s.rng, 1, 6);
          s.rng = r2;
          s.rolls.push({ player: s.active, turn: s.turn, sides: 6, results: [p] });
          move.advance = 6;
          if (p === 1) for (const id of formation(s, cmd.unit)) s.units.find((u) => u.id === id)!.shocked = true;
          note(s, "mover", `Velo del tiempo (tirada psíquica ${p}): el avance pasa a ser 6"${p === 1 ? `; ${unitName(s, cmd.unit)} queda desmoralizada` : ""}`);
        }
      }
      for (const u of formation(s, cmd.unit)) s.turnLog.moves[u] = move;   // el líder y su escuadra, juntos
      if (s.rulesMode && cmd.kind === "retirarse") desperateEscape(s, cmd.unit);   // 11.ª: si está desmoralizada
      break;
    }
    case "shoot": {
      if (targetWindow(s, cmd, cmd.unit, cmd.target)) break;
      const snap = snapshotReactive(s);
      applyShoot(s, cmd.unit, cmd.weapon, cmd.target);
      reactAfterShot(s, snap);           // Líder bestial agresivo, Asalto abrasador (11.ª)
      break;
    }
    case "shootAll": {
      if (targetWindow(s, cmd, cmd.unit, cmd.target)) break;
      const snap = snapshotReactive(s);
      applyShootAll(s, cmd.unit, cmd.target, cmd.weapons);
      reactAfterShot(s, snap);
      break;
    }
    case "charge": {
      declareCharge(s, cmd.unit, cmd.target);      // con fuego defensivo posible, queda en espera
      break;
    }
    case "arrive": {
      const rapid = !!s.pendingIngress && s.pendingIngress.kind !== "semillas";   // las minas sembradas no esperan a un paso de fase
      if (applyArrival(s, cmd.unit, cmd.x, cmd.z) && rapid && !s.pendingIngress) advancePhase(s);   // sigue el paso de fase que esperaba
      break;
    }
    case "cancelIngress": {
      const u = s.pendingIngress && s.units.find((x) => x.id === s.pendingIngress!.unit);
      if (!u) break;
      const me = seatOf(s, u.faction) as 0 | 1;
      if (s.pendingIngress!.kind === "semillas") {   // las minas no se siembran (los Biovores ya no disparan)
        note(s, "turno", `Las minas sembradas no se colocan`, me);
        cancelSeed(s);
        break;
      }
      const paid = s.pendingIngress!.cost ?? STRATAGEMS.llegadaRapida.cost;
      s.cp[me] += paid;
      delete s.pendingIngress;
      note(s, "turno", `${unitName(s, u.id)} no llega: se devuelve${paid === 1 ? " el PM" : ` lo pagado (${paid} PM)`} de la llegada rápida`, me);
      advancePhase(s);
      break;
    }
    case "reactCharge": {
      s.pendingCharge = null;   // partidas antiguas: el fuego defensivo ya no va con la carga
      break;
    }
    case "react": {
      const pending = s.reaction?.pending;
      const kind = resolveReactionWindow(s, cmd.id && cmd.unit ? { id: cmd.id, unit: cmd.unit, target: cmd.target } : undefined);
      if ((kind === "finMovimiento" || kind === "finCarga") && !s.pendingIngress) advancePhase(s);   // sigue el paso de fase que esperaba
      if (kind === "objetivo" && pending) return applyCommand(s, pending);   // y ahora, el ataque que esperaba
      break;
    }
    case "fight": {
      if (targetWindow(s, cmd, cmd.unit, cmd.target)) break;
      applyFight(s, cmd.unit, cmd.target);
      break;
    }
    case "setRulesMode": {
      s.rulesMode = !!cmd.on;
      break;
    }
    case "stratagem": {
      applyStratagem(s, cmd.id, cmd.unit, cmd.target, cmd.choice);
      break;
    }
    case "setDoctrine": setDoctrine(s, cmd.doctrine); break;
    case "unitDoctrine": setAcumen(s, cmd.unit, cmd.doctrine); break;
    case "shadow": shadowInTheWarp(s); break;
    case "winged": startWinged(s, cmd.unit); break;
    case "restrain": setRestrain(s, cmd.unit, cmd.on); break;
    case "redeployReserve": redeployToReserve(s, cmd.unit); break;
    case "seedMines": seedMines(s, cmd.unit); break;
    case "setHomer": setHomer(s, cmd.unit, cmd.x, cmd.z); break;
    case "useHomer": useHomer(s); break;
    case "optics": setOptics(s, cmd.unit, cmd.mark); break;
    case "burrow": setBurrow(s, cmd.unit, cmd.on); break;
    case "setAdaptation": setAdaptation(s, cmd.adaptation); break;
    case "psychic": {
      applyPsychic(s, cmd.unit, cmd.target);
      break;
    }
    case "spendCP": {
      const n = Math.max(0, Math.round(cmd.amount));
      if (s.cp[cmd.player] >= n) s.cp[cmd.player] -= n;   // (las desmoralizadas no reciben PM: lo comprueba quien gasta)
      break;
    }
  }
  syncRelic(s);
  if (s.rulesMode && s.phase !== "despliegue" && !s.gameOver) { floatingDeath(s); homerSweep(s); }   // Muerte flotante, baliza (11.ª)
  return s;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

export interface SavedTable {
  v: 1;
  /** Versión del juego que la guardó (desde la 0.58.1): con otras reglas, las órdenes no dan lo mismo. */
  app?: string;
  seed: number;
  log: Command[];
  cursor: number;
}

/**
 * Historial de órdenes con deshacer y rehacer.
 * `log` guarda todas las órdenes; `cursor` dice cuántas están aplicadas.
 */
/** Lo que cambia la mesa: una orden, deshacer, rehacer, mesa nueva o cargar una guardada. */
export type BusOp =
  | { k: "cmd"; cmd: Command }
  | { k: "undo" }
  | { k: "redo" }
  | { k: "reset"; seed: number }
  | { k: "load"; saved: SavedTable };

export class CommandBus {
  /**
   * En línea: si devuelve true, la operación no se aplica aquí (se ha enviado al anfitrión,
   * o el anfitrión la ha aplicado él con `apply`). Sin red no hay gancho.
   */
  remote: ((op: BusOp) => boolean) | null = null;
  private initial: GameState;
  private log: Command[] = [];
  private cursor = 0;
  state: GameState;
  private listeners: ((s: GameState, cmd: Command | null) => void)[] = [];

  constructor(public seed: number) {
    this.initial = createInitialState(seed);
    this.state = this.initial;
  }

  /** Mesa nueva con otra semilla (no se puede deshacer). */
  reset(seed: number) {
    if (this.remote?.({ k: "reset", seed })) return;
    this.applyReset(seed);
  }

  private applyReset(seed: number) {
    this.seed = seed;
    this.initial = createInitialState(seed);
    this.state = this.initial;
    this.log = [];
    this.cursor = 0;
    this.emit(null);
  }

  /** Sustituye la mesa por una guardada (no se puede deshacer). */
  load(saved: SavedTable) {
    if (this.remote?.({ k: "load", saved })) return;
    this.applyLoad(saved);
  }

  private applyLoad(saved: SavedTable) {
    const before = { seed: this.seed, initial: this.initial, log: this.log, cursor: this.cursor, state: this.state };
    this.seed = saved.seed;
    this.initial = createInitialState(saved.seed);
    this.log = saved.log.slice();
    this.cursor = Math.min(saved.cursor, this.log.length);
    try { this.state = this.replay(); } catch (err) {
      // Una mesa que no se puede rehacer (de otra versión): se queda la de antes
      Object.assign(this, before);
      console.error(err);
      throw new Error("No se puede cargar esta mesa: es de otra versión del juego y sus órdenes ya no valen.");
    }
    this.emit(null);
  }

  static restore(saved: SavedTable): CommandBus {
    const bus = new CommandBus(saved.seed);
    bus.log = saved.log.slice();
    bus.cursor = Math.min(saved.cursor, bus.log.length);
    bus.state = bus.replay();
    return bus;
  }

  onChange(fn: (s: GameState, cmd: Command | null) => void) {
    this.listeners.push(fn);
  }

  dispatch(cmd: Command) {
    if (this.remote?.({ k: "cmd", cmd })) return;
    this.applyCmd(cmd);
  }

  /** Lo está ordenando la IA (#75): se apunta junto a cada orden para «deshacer mi jugada». */
  byAi = false;
  private aiMarks: boolean[] = [];

  /**
   * Deshacer mi jugada (#75): vuelve atrás todo lo que hizo la IA después de la última orden
   * del jugador, y esa orden también. Devuelve cuántas órdenes se deshicieron. Solo sin red.
   */
  undoMine(): number {
    if (this.remote || !this.canUndo) return 0;
    const from = this.cursor;
    while (this.cursor > 0 && this.aiMarks[this.cursor - 1]) this.cursor--;
    if (this.cursor > 0) this.cursor--;
    this.state = this.replay();
    this.emit(null);
    return from - this.cursor;
  }

  private applyCmd(cmd: Command) {
    this.log.length = this.cursor;          // una orden nueva descarta lo deshecho
    this.aiMarks.length = this.cursor;
    this.aiMarks.push(this.byAi);
    this.log.push(cmd);
    this.cursor++;
    this.state = applyCommand(this.state, cmd);
    this.emit(cmd);
  }

  get canUndo() { return this.cursor > 0; }
  get canRedo() { return this.cursor < this.log.length; }
  get length() { return this.cursor; }

  undo() {
    if (!this.canUndo) return;
    if (this.remote?.({ k: "undo" })) return;
    this.applyUndo();
  }

  private applyUndo() {
    if (!this.canUndo) return;
    this.cursor--;
    this.state = this.replay();
    this.emit(null);
  }

  redo() {
    if (!this.canRedo) return;
    if (this.remote?.({ k: "redo" })) return;
    this.applyRedo();
  }

  private applyRedo() {
    if (!this.canRedo) return;
    this.state = applyCommand(this.state, this.log[this.cursor]);
    this.cursor++;
    this.emit(null);
  }

  /** Las órdenes de la partida (también las deshechas), para la repetición. */
  get commands(): readonly Command[] { return this.log; }
  get total() { return this.log.length; }

  /**
   * Repetición (#61): coloca el cursor en `n` sin descartar nada (como deshacer o rehacer de
   * golpe). Solo sin red.
   */
  seek(n: number) {
    if (this.remote) return;
    this.cursor = Math.max(0, Math.min(n, this.log.length));
    this.state = this.replay();
    this.emit(null);
  }

  /** Repetición: rehace la siguiente orden avisando con ella (para animar disparos y dados). */
  stepForward(): Command | null {
    if (this.remote || !this.canRedo) return null;
    const cmd = this.log[this.cursor];
    this.state = applyCommand(this.state, cmd);
    this.cursor++;
    this.emit(cmd);
    return cmd;
  }

  /** Aplica una operación sin pasar por el gancho de red (la que llega del anfitrión). */
  apply(op: BusOp) {
    switch (op.k) {
      case "cmd": this.applyCmd(op.cmd); break;
      case "undo": this.applyUndo(); break;
      case "redo": this.applyRedo(); break;
      case "reset": this.applyReset(op.seed); break;
      case "load": this.applyLoad(op.saved); break;
    }
  }

  /** La orden que se desharía (para comprobar de quién es). */
  get lastCommand(): Command | null { return this.cursor > 0 ? this.log[this.cursor - 1] : null; }
  get nextCommand(): Command | null { return this.cursor < this.log.length ? this.log[this.cursor] : null; }

  serialize(): SavedTable {
    return { v: 1, app: APP_VERSION, seed: this.seed, log: this.log.slice(), cursor: this.cursor };
  }

  private replay(): GameState {
    let s = this.initial;
    for (let i = 0; i < this.cursor; i++) s = applyCommand(s, this.log[i]);
    return s;
  }

  private emit(cmd: Command | null) {
    for (const fn of this.listeners) fn(this.state, cmd);
  }
}
