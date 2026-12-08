import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { ArmyList, TEST_LEGION } from "../src/rules/armies";
import { CUNNING_UNITS, redeployBlocked } from "../src/rules/deployment";
import { stratBlocked } from "../src/rules/stratagems";
import { cloneState } from "../src/core/state";

// Fase 51: Astucia alienígena redespliega tras el despliegue; Tácticas de respuesta también para montadas

const SWARM: ArmyList = { units: [
  { datasheet: "tirano", models: 1, enhancement: "astucia" }, { datasheet: "garras", models: 10 }, { datasheet: "garras", models: 10 },
  { datasheet: "escupidores", models: 10 }, { datasheet: "carnifice", models: 1 },
] };

/** Despliegue alterno hasta que todo está colocado. */
function deployed() {
  const bus = new CommandBus(51);
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: SWARM, deployment: "alterno" });
  bus.dispatch({ type: "setRulesMode", on: true });
  if (bus.state.roleChoice !== undefined) bus.dispatch({ type: "chooseRole", attack: true });
  for (let g = 0; g < 40 && bus.state.deploy?.next !== null; g++) {
    const next = bus.state.deploy!.next!;
    const u = bus.state.units.find((x) => x.faction === (next === 0 ? "legion" : "swarm") && !x.reserve && !bus.state.deploy!.done.includes(x.id) && !x.attachedTo && bus.state.pieces.some((p) => p.unit === x.id));
    if (!u) break;
    bus.dispatch({ type: "deployUnit", unit: u.id });
  }
  return bus;
}

test("Astucia alienígena: tras el despliegue, el Enjambre redespliega hasta 3 unidades", () => {
  const bus = deployed();
  const r = bus.state.redeploy;
  assert.ok(r && !r.closed, "empieza el redespliegue");
  assert.equal(r!.player, 1);
  const sw = bus.state.units.filter((u) => u.faction === "swarm").map((u) => u.id);
  // Una se mueve, otra a la reserva
  const p = bus.state.pieces.find((q) => q.unit === sw[1])!;
  bus.dispatch({ type: "moveMany", moves: [{ id: p.id, x: p.x + 1, z: p.z }] });
  bus.dispatch({ type: "redeployReserve", unit: sw[2] });
  assert.ok(bus.state.units.find((u) => u.id === sw[2])!.reserve);
  assert.equal(bus.state.redeploy!.units.length, 2);
  bus.dispatch({ type: "redeployReserve", unit: sw[3] });
  assert.equal(bus.state.redeploy!.units.length, CUNNING_UNITS);
  assert.match(redeployBlocked(bus.state, sw[4]) ?? "", /Ya ha redesplegado/);
  assert.match(redeployBlocked(bus.state, bus.state.units[0].id) ?? "", /rival/);
  bus.dispatch({ type: "nextPhase" });
  assert.ok(bus.state.redeploy!.closed);
  assert.notEqual(bus.state.phase, "despliegue");
});

test("Sin Astucia alienígena no hay redespliegue", () => {
  const bus = new CommandBus(51);
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: { units: SWARM.units.map((u) => ({ ...u, enhancement: undefined })) }, deployment: "alterno" });
  bus.dispatch({ type: "setRulesMode", on: true });
  assert.equal(bus.state.redeploy, undefined);
});

test("Tácticas de respuesta: también las unidades montadas", () => {
  const bus = new CommandBus(51);
  bus.dispatch({ type: "setArmies", legion: { units: [{ datasheet: "motoristas", models: 3 }] }, swarm: SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  const s = cloneState(bus.state);
  const m = s.units.find((u) => u.datasheet === "motoristas")!.id;
  s.active = 1; s.phase = "movimiento"; s.reaction = { kind: "finMovimiento", player: 0 }; s.cp = [5, 5];
  assert.ok(!/infantería/.test(stratBlocked(s, "tacticas", m) ?? ""));
});
