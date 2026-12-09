import { rollDice } from "../core/rng";
import { reanimationProtocols, technomancerRepair } from "./necrons54";
import { LAST_ARRIVAL_ROUND, loseLateReserves } from "./reserves";
import { note } from "./history";
import { firstPlayer, GameState, secondPlayer, factionAt, seatOf, factionDefAt } from "../core/state";
import { DATASHEETS } from "./datasheets";
import { runMoraleTests } from "./morale";
import { determineControl, scoreObjectives, updateSecured } from "./missions";
import { primaryEndBattle, primaryEndCommand, primaryEndTurn, primaryStartBattle, primaryStartTurn } from "./primaries";
import { surveilSweep } from "./operations";
import { engagedUnits, releaseDoomed } from "./melee";
import { forceDomes, selectDoctrine } from "./eleventh";
import { deathFromBelow, skulkingHorrors } from "./swarm48";
import { adaptiveBiology, bestAdaptation } from "./detachments";
import { openReaction } from "./reactions";
import { drawSecondaries, scoreSecondaries } from "./secondaries";
import { healLedSquads, repairVehicles } from "./special";

// El turno del reglamento (antes de la ronda 1, la fase de despliegue): cinco fases por jugador, dos jugadores por ronda, cinco rondas.

export type Phase = "despliegue" | "mando" | "movimiento" | "disparo" | "carga" | "combate";

/** Las fases de cada turno (el despliegue va aparte, una sola vez al principio). */
export const PHASES: Phase[] = ["mando", "movimiento", "disparo", "carga", "combate"];
export const MAX_ROUNDS = 5;

export const PHASE_INFO: Record<Phase, { name: string; hint: string }> = {
  despliegue: { name: "Despliegue", hint: "Coloca tus unidades dentro de tu zona (la franja de tu color). Los dos bandos pueden recolocar; Empezar partida pasa al mando de la ronda 1." },
  mando: { name: "Mando", hint: "Los dos bandos ganan 1 PM. Las unidades a la mitad o menos, y las desmoralizadas, chequean moral (2D6 ≥ L; 3D6 en sinapsis): si la superan, se recuperan." },
  movimiento: { name: "Movimiento", hint: "Mueve cada unidad hasta su M, avanza (M + D6) o retírate del combate." },
  disparo: { name: "Disparo", hint: "Cada unidad no trabada elige objetivos visibles al alcance y dispara." },
  carga: { name: "Carga", hint: "Una unidad a 12\" de un enemigo puede cargar: 2D6 para llegar a 1\"." },
  combate: { name: "Combate", hint: "Primero las que cargaron; luego se alternan. Agrupar 3\", golpear, consolidar 3\"." },
};

/**
 * Estratega transhumano (11.ª, Captain): al empezar la ronda, quien tenga como señor de la guerra una
 * miniatura con la habilidad, y no destruida (07.01: aunque esté en reserva), gana 1 PM.
 */
export function transhumanStrategist(s: GameState) {
  for (const u of s.units) {
    if (!u.warlord || !DATASHEETS[u.datasheet].abilities.includes("estratega")) continue;
    const alive = s.pieces.some((p) => p.unit === u.id) || (s.reserves ?? []).some((p) => p.unit === u.id);
    if (!alive) continue;
    const me = seatOf(s, u.faction) as 0 | 1;
    s.cp = [...s.cp] as [number, number];
    s.cp[me] += 1;
    note(s, "turno", `Estratega transhumano: ${DATASHEETS[u.datasheet].name}, señor de la guerra, da 1 PM`, me);
  }
}

/** Al empezar la fase de mando, los dos jugadores ganan 1 punto de mando y empieza un registro nuevo. */
function enterCommand(s: GameState) {
  s.cp = [s.cp[0] + 1, s.cp[1] + 1];
  s.turnLog = { moves: {}, origins: {} };
  primaryStartTurn(s);
  if (s.rulesMode && s.active === firstPlayer(s)) transhumanStrategist(s);   // empieza la ronda
  if (s.rulesMode) note(s, "turno", `Ronda ${s.turn}: turno ${factionDefAt(s, s.active).of} (PM ${s.cp[s.active]})`);
  if (s.rulesMode) healLedSquads(s);
  if (s.rulesMode) runMoraleTests(s);
  if (s.rulesMode) { selectDoctrine(s); adaptiveBiology(s); if (factionAt(s, s.active) === "swarm") s.unitAdaptations = {}; }
  scoreObjectives(s, "inicio");
  drawSecondaries(s);
}

/** Al empezar la fase de movimiento se apunta dónde está cada miniatura del jugador activo. */
function enterMovement(s: GameState) {
  const f = factionAt(s, s.active);
  s.turnLog.origins = Object.fromEntries(s.pieces.filter((p) => p.faction === f).map((p) => [p.id, [p.x, p.z]]));
  if (s.rulesMode) { forceDomes(s); repairVehicles(s); }
}

/** Pasa a la fase siguiente (muta `s`, que ya es una copia). */
export function advancePhase(s: GameState) {
  if (s.gameOver) return;
  if (s.phase === "despliegue") { startBattle(s); return; }
  const i = PHASES.indexOf(s.phase);
  // Muerte digna / Frenesí mortal: al acabar la fase se retiran las que seguían en pie
  if (s.phase === "combate") releaseDoomed(s, s.units.map((u) => u.id));
  // Vigilar al enemigo: quien acaba de mover a alcance de un objetivo con marcadores rivales, los quita
  if (s.primaries?.[s.active] === "vigilar" && s.rulesMode) {
    const moved = s.phase === "movimiento" ? Object.keys(s.turnLog.moves) : s.phase === "carga" ? Object.keys(s.turnLog.charges ?? {}) : s.phase === "combate" ? s.turnLog.fought ?? [] : [];
    surveilSweep(s, s.active, moved);
  }
  // Horrores acechantes (11.ª): los Termagants se apartan de quien acaba de mover cerca
  if (s.phase === "movimiento") skulkingHorrors(s);
  // 11.ª: al acabar cada fase (y cada turno), lo primero es decidir quién controla cada objetivo
  determineControl(s);
  // Ventanas de reacción del rival (11.ª): al acabar el movimiento y la carga, la partida espera
  if (s.phase === "movimiento" && openReaction(s, "finMovimiento")) return;
  if (s.phase === "carga" && openReaction(s, "finCarga")) return;
  if (s.rulesMode) updateSecured(s, s.phase === "movimiento");   // Alzar el estandarte, al acabar el movimiento
  if (i < PHASES.length - 1) {
    if (s.phase === "mando") { primaryEndCommand(s); if (s.rulesMode) reanimationProtocols(s); }
    if (s.phase === "movimiento" && s.rulesMode) technomancerRepair(s);   // Technomancer: al acabar tu movimiento
    // Lo que dura «hasta acabar la fase» (Regeneración rápida, Blindaje del desprecio, Muerte digna…)
    delete s.turnLog.regen; delete s.turnLog.contempt; delete s.turnLog.undying;
    s.phase = PHASES[i + 1];
    if (s.phase === "movimiento") enterMovement(s);
    if (s.phase === "combate") { s.turnLog.fought = []; delete s.turnLog.fightPick; delete s.turnLog.counter; s.turnLog.engagedAtFight = engagedUnits(s); }
    if (s.phase === "disparo") openReaction(s, "inicioDisparo");   // Cortina de humo
    return;
  }
  // Fin del turno del jugador activo: puntúa la misión y las órdenes cumplidas
  scoreObjectives(s, "final");
  primaryEndTurn(s);
  scoreSecondaries(s);
  if (s.active === secondPlayer(s) && s.turn === LAST_ARRIVAL_ROUND) loseLateReserves(s);
  deathFromBelow(s);                                   // Muerte desde abajo (11.ª, Raveners)
  if (s.active === secondPlayer(s) && s.turn >= MAX_ROUNDS) { primaryEndBattle(s); s.gameOver = true; return; }
  endTurn(s);
}

/** 11.ª: al acabar el despliegue se tira (1D6 cada uno, empates se repiten) y quien gana juega el primer turno. */
function rollFirstTurn(s: GameState) {
  for (let g = 0; g < 20; g++) {
    const [[a, b], rng] = rollDice(s.rng, 2, 6);
    s.rng = rng;
    s.rolls.push({ player: 0, turn: 0, sides: 6, results: [a] }, { player: 1, turn: 0, sides: 6, results: [b] });
    if (a === b) continue;
    s.first = a > b ? 0 : 1;
    note(s, "turno", `Tirada para el primer turno: ${factionDefAt(s, 0).short} ${a}, ${factionDefAt(s, 1).short} ${b}. Empieza ${factionDefAt(s, a > b ? 0 : 1).the}`, s.first);
    return;
  }
  s.first = 0;
}

/** Fin del despliegue: tirada para el primer turno (11.ª) y ronda 1 (los PM iniciales ya están puestos). */
function startBattle(s: GameState) {
  delete s.deploy; delete s.roleChoice;
  if (s.rulesMode && s.firstTurnRoll) rollFirstTurn(s);
  const f = firstPlayer(s);
  if (s.rulesMode) note(s, "turno", `Empieza la batalla. Ronda 1: turno ${factionDefAt(s, f).of}`, f);
  s.turn = 1;
  s.active = f;
  s.phase = "mando";
  s.turnLog = { moves: {}, origins: {} };
  primaryStartBattle(s);
  primaryStartTurn(s);
  drawSecondaries(s);
  if (s.rulesMode) { if (!s.adaptation) s.adaptation = bestAdaptation(s); selectDoctrine(s); adaptiveBiology(s); }
  if (s.rulesMode) transhumanStrategist(s);   // empieza la ronda 1
}

/** Salta al turno del otro jugador, a su fase de mando. En mesa libre no hay límite de rondas. */
export function endTurn(s: GameState) {
  if (s.gameOver) return;
  if (s.phase === "despliegue") { startBattle(s); return; }
  if (s.active === secondPlayer(s)) {
    if (s.rulesMode && s.turn >= MAX_ROUNDS) { s.gameOver = true; return; }
    s.turn += 1;
  }
  s.active = s.active === 0 ? 1 : 0;
  s.phase = "mando";
  enterCommand(s);
}
