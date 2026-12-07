import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState } from "../src/core/state";
import { ArmyList, TEST_SWARM } from "../src/rules/armies";
import { reactionOptions } from "../src/rules/reactions";
import { aiPlayPhase } from "../src/ai/tactics";
import { bestArrival } from "../src/ai/arrival";

// Fase 44: Llegada rápida (11.ª, 15.07)

const LIST: ArmyList = { units: [
  { datasheet: "capitan", models: 1, leads: 1 },
  { datasheet: "asalto", models: 10 },
  { datasheet: "exterminadores", models: 5, reserve: true },
] };

/** Partida en la que el Enjambre acaba su movimiento de la ronda `round` (la Legión, con su reserva y PM). */
function toSwarmMoveEnd(round: number) {
  const bus = new CommandBus(3);
  bus.dispatch({ type: "setArmies", legion: LIST, swarm: TEST_SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });
  for (let g = 0; g < 80 && !(bus.state.turn === round && bus.state.active === 1 && bus.state.phase === "movimiento"); g++)
    bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  const s = cloneState(bus.state);
  s.cp[0] = 3;
  bus.state = s as never;
  bus.dispatch({ type: "nextPhase" });                 // fin del movimiento del Enjambre: ventana de la Legión
  return bus;
}
const term = (bus: CommandBus) => bus.state.units.find((u) => u.datasheet === "exterminadores")!.id;

test("en la ronda 1 no se puede; desde la 2, la reserva aparece en la ventana del fin del movimiento", () => {
  const b1 = toSwarmMoveEnd(1);
  assert.ok(!reactionOptions(b1.state, "finMovimiento", 0).some((o) => o.id === "llegadaRapida"));
  const b2 = toSwarmMoveEnd(2);
  assert.equal(b2.state.reaction?.kind, "finMovimiento");
  assert.ok(b2.state.reaction && reactionOptions(b2.state, "finMovimiento", 0).some((o) => o.id === "llegadaRapida" && o.unit === term(b2)));
});

test("llega en el turno del rival; mientras tanto la partida espera; luego sigue al disparo", () => {
  const bus = toSwarmMoveEnd(2);
  const t = term(bus), cp = bus.state.cp[0];
  bus.dispatch({ type: "react", id: "llegadaRapida", unit: t });
  assert.equal(bus.state.pendingIngress?.unit, t);
  assert.equal(bus.state.cp[0], cp - 1);
  assert.equal(bus.state.phase, "movimiento", "espera la llegada");
  bus.dispatch({ type: "nextPhase" });
  assert.equal(bus.state.phase, "movimiento", "nada más hasta colocarla");
  const at = bestArrival(bus.state, t, true)!;
  bus.dispatch({ type: "arrive", unit: t, x: at.x, z: at.z });
  assert.equal(bus.state.pendingIngress, undefined);
  assert.ok(bus.state.pieces.some((p) => p.unit === t), "en la mesa");
  assert.equal(bus.state.phase, "disparo", "y sigue el turno del Enjambre");
  assert.equal(bus.state.active, 1);
  assert.ok((bus.state.history ?? []).some((h) => /llegada rápida/.test(h.text)));
});

test("renunciar devuelve el PM y sigue la partida", () => {
  const bus = toSwarmMoveEnd(2);
  const cp = bus.state.cp[0];
  bus.dispatch({ type: "react", id: "llegadaRapida", unit: term(bus) });
  bus.dispatch({ type: "cancelIngress" });
  assert.equal(bus.state.cp[0], cp);
  assert.equal(bus.state.pendingIngress, undefined);
  assert.equal(bus.state.phase, "disparo");
  assert.ok(bus.state.units.find((u) => u.id === term(bus))!.reserve);
});

test("la IA la usa y la coloca sola, sin atascar la partida", () => {
  const bus = toSwarmMoveEnd(2);
  // La IA del Enjambre juega su turno y la de la Legión (difícil: la normal no usa estratagemas) decide la ventana
  let n = 0;
  while (!bus.state.gameOver && n++ < 60 && bus.state.turn <= 3) aiPlayPhase(bus, "dificil");
  assert.equal(bus.state.pendingIngress, undefined);
  assert.ok(bus.state.pieces.some((p) => p.unit === term(bus)), "ha llegado");
  assert.ok((bus.state.history ?? []).some((h) => /llegada rápida/.test(h.text)), "con la llegada rápida");
});
