import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { TEST_LEGION, TEST_SWARM, validateList, listPoints } from "../src/rules/armies";
import { randomList } from "../src/rules/randomList";
import { turnIndex } from "../src/rules/eleventh";
import { aiPlayPhase } from "../src/ai/tactics";

// Fase 39: tirada para el primer turno (11.ª) y mejoras en las listas al azar

function game(seed: number, roll = true) {
  const bus = new CommandBus(seed);
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_SWARM, ...(roll ? { firstTurn: "tirada" as const } : {}) });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });   // fin del despliegue
  return bus;
}

test("sin tirada empieza la Legión, como antes", () => {
  const bus = game(1, false);
  assert.equal(bus.state.active, 0);
  assert.equal(bus.state.first, undefined);
});

test("con tirada, quien la gana juega el primer turno; las dos salen según la semilla", () => {
  const firsts = new Set<number>();
  for (let seed = 1; seed <= 30; seed++) {
    const s = game(seed).state;
    assert.ok(s.first === 0 || s.first === 1);
    assert.equal(s.active, s.first);
    assert.equal(s.turn, 1);
    assert.ok((s.history ?? []).some((e) => /Tirada para el primer turno/.test(e.text)), "queda en el registro");
    firsts.add(s.first!);
  }
  assert.deepEqual([...firsts].sort(), [0, 1]);
});

test("si empieza el Enjambre, la ronda acaba tras el turno de la Legión y el índice de turno sigue creciendo", () => {
  let seed = 1, bus = game(seed);
  while (bus.state.first !== 1) bus = game(++seed);
  const seen: string[] = [];
  let last = turnIndex(bus.state);
  for (let g = 0; g < 200 && bus.state.turn <= 2; g++) {
    const s = bus.state;
    if (s.phase === "mando") seen.push(`${s.turn}${s.active}`);
    bus.dispatch({ type: s.reaction ? "react" : "nextPhase" });
    assert.ok(turnIndex(bus.state) >= last, "no retrocede");
    last = turnIndex(bus.state);
  }
  const order = seen.filter((x, i) => x !== seen[i - 1]);
  assert.deepEqual(order.slice(0, 4), ["11", "10", "21", "20"]);
});

test("partida entera IA contra IA empezando el Enjambre: acaba tras el 5.º turno de la Legión", () => {
  let seed = 3, bus = game(seed);
  while (bus.state.first !== 1) bus = game(++seed);
  let n = 0;
  while (!bus.state.gameOver && n++ < 400) aiPlayPhase(bus, "normal");
  assert.ok(bus.state.gameOver);
  assert.equal(bus.state.turn, 5);
  assert.equal(bus.state.active, 0);
});

test("listas al azar: algunos personajes llevan mejoras y la lista sigue siendo válida", () => {
  let withEnh = 0;
  for (let seed = 1; seed <= 40; seed++) for (const f of ["legion", "swarm"] as const) {
    const l = randomList(f, seed);
    assert.deepEqual(validateList(l, f), [], `${f} ${seed}`);
    assert.ok(listPoints(l) <= 1000);
    withEnh += l.units.filter((u) => u.enhancement).length;
  }
  assert.ok(withEnh > 20, `mejoras: ${withEnh}`);
});
