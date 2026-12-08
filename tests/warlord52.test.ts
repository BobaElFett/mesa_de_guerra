import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { ArmyList, TEST_SWARM, warlordIndex } from "../src/rules/armies";

// Fase 52: señor de la guerra y Estratega transhumano (11.ª)

const LIST = (warlord?: number): ArmyList => ({ units: [
  { datasheet: "asalto", models: 5 }, { datasheet: "capitan", models: 1, leads: 0 },
  { datasheet: "asalto", models: 5 }, { datasheet: "psiquico", models: 1, leads: 2 },
], ...(warlord !== undefined ? { warlord } : {}) });

test("señor de la guerra: el elegido si es personaje; si no, el primer personaje", () => {
  assert.equal(warlordIndex(LIST()), 1);
  assert.equal(warlordIndex(LIST(3)), 3);
  assert.equal(warlordIndex(LIST(0)), 1, "una escuadra no puede serlo habiendo personajes");
  assert.equal(warlordIndex({ units: [{ datasheet: "garras", models: 10 }] }), 0);
});

/** PM de la Legión al empezar su mando de la ronda 1 (va primero) y de la 2. */
function cpAt(list: ArmyList) {
  const bus = new CommandBus(52);
  bus.dispatch({ type: "setArmies", legion: list, swarm: TEST_SWARM, firstTurn: 0 } as never);
  bus.dispatch({ type: "setRulesMode", on: true });
  const units = bus.state.units.filter((u) => u.warlord);
  assert.equal(units.length, 2, "uno por bando");
  bus.dispatch({ type: "nextPhase" });
  const r1 = bus.state.cp[0];
  const hist = (bus.state.history ?? []).map((h) => h.text).join("\n");
  return { r1, hist };
}

test("Estratega transhumano: con el Captain de señor de la guerra, 1 PM más al empezar la ronda", () => {
  const cap = cpAt(LIST()), lib = cpAt(LIST(3));
  assert.equal(cap.r1, lib.r1 + 1);
  assert.match(cap.hist, /Estratega transhumano/);
  assert.doesNotMatch(lib.hist, /Estratega transhumano/);
});
