import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { TEST_LEGION, TEST_SWARM } from "../src/rules/armies";
import { fightPicker, unfought } from "../src/rules/melee";

// Arreglo: el activo no puede cerrar el combate antes de que el rival devuelva los golpes (11.ª: combaten
// todas las unidades que pueden, de los dos bandos)

const uid = (s: GameState, ds: string, n = 0) => s.units.filter((u) => u.datasheet === ds)[n].id;
const place = (s: GameState, id: string, x: number, z: number) =>
  s.pieces.filter((p) => p.unit === id).forEach((p, i) => { p.x = x + (i % 5) * 1.3; p.z = z + Math.floor(i / 5) * 1.3; });
const away = (s: GameState, keep: string[]) => s.pieces.forEach((p, i) => { if (!keep.includes(p.unit!)) { p.x = -28 + (i % 40) * 1.4; p.z = p.faction === "legion" ? 21 : -21; } });

/** Combate del turno de la Legión con su escuadra de asalto trabada con las garras. */
function legionFight() {
  const bus = new CommandBus(41);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });
  while (!(bus.state.active === 0 && bus.state.phase === "combate")) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  const s = cloneState(bus.state);
  const asl = uid(s, "asalto"), g = uid(s, "garras");
  const chars = s.units.filter((u) => u.attachedTo === asl || u.attachedTo === g).map((u) => u.id);
  away(s, [asl, g, ...chars]); place(s, asl, 0, 1.3); place(s, g, 0, 0);
  chars.forEach((c, i) => place(s, c, 10 + i * 3, i % 2 ? 18 : -18));
  bus.state = s as never;
  return { bus, asl, g };
}

test("con unidades de los dos bandos trabadas, «Siguiente fase» no cierra el combate", () => {
  const { bus, asl, g } = legionFight();
  assert.deepEqual(new Set(unfought(bus.state)), new Set([asl, g]));
  bus.dispatch({ type: "nextPhase" });
  assert.equal(bus.state.phase, "combate", "no pasa con las dos sin combatir");
  assert.equal(bus.state.active, 0);
});

test("la Legión golpea; aún no puede cerrar la fase hasta que el Enjambre devuelva los golpes", () => {
  const { bus, asl, g } = legionFight();
  assert.equal(fightPicker(bus.state), 0);
  bus.dispatch({ type: "fight", unit: asl, target: g });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  assert.ok((bus.state.turnLog.fought ?? []).includes(asl));
  if (bus.state.pieces.some((p) => p.unit === g)) {
    assert.deepEqual(unfought(bus.state), [g]);
    assert.equal(fightPicker(bus.state), 1, "le toca al Enjambre");
    bus.dispatch({ type: "nextPhase" });
    assert.equal(bus.state.phase, "combate", "el activo no puede cerrar la fase");
    bus.dispatch({ type: "fight", unit: g, target: asl });
    while (bus.state.reaction) bus.dispatch({ type: "react" });
  }
  assert.deepEqual(unfought(bus.state), []);
  bus.dispatch({ type: "nextPhase" });
  assert.notEqual(bus.state.phase, "combate", "ya se puede pasar");
});

test("sin nadie trabado, el combate se cierra como siempre", () => {
  const { bus } = legionFight();
  const s = cloneState(bus.state);
  away(s, []);
  bus.state = s as never;
  assert.deepEqual(unfought(bus.state), []);
  bus.dispatch({ type: "nextPhase" });
  assert.notEqual(bus.state.phase, "combate");
});
