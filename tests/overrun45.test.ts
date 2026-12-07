import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { TEST_LEGION, TEST_SWARM } from "../src/rules/armies";
import { fightOptions, isOverrun, unfought } from "../src/rules/melee";
import { aiPlayPhase } from "../src/ai/tactics";

// Fase 45: quién combate y combate arrollador (11.ª, 12.04 y 12.06)

const uid = (s: GameState, ds: string, n = 0) => s.units.filter((u) => u.datasheet === ds)[n].id;
const place = (s: GameState, id: string, x: number, z: number) =>
  s.pieces.filter((p) => p.unit === id).forEach((p, i) => { p.x = x + (i % 5) * 1.3; p.z = z + Math.floor(i / 5) * 1.3; });
const away = (s: GameState, keep: string[]) => s.pieces.forEach((p, i) => { if (!keep.includes(p.unit!)) { p.x = -28 + (i % 40) * 1.4; p.z = p.faction === "legion" ? 21 : -21; } });

/** Combate de la Legión: escuadra de asalto trabada con unas garras y otras garras a 4" de ella. */
function setup() {
  const bus = new CommandBus(45);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });
  while (!(bus.state.active === 0 && bus.state.phase === "carga")) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  const s = cloneState(bus.state);
  const asl = uid(s, "asalto"), g1 = uid(s, "garras"), g2 = uid(s, "escupidores");
  const chars = s.units.filter((u) => u.attachedTo === asl || u.attachedTo === g1 || u.attachedTo === g2).map((u) => u.id);
  away(s, [asl, g1, g2, ...chars]);
  place(s, asl, 0, 1.3); place(s, g1, 0, 0);           // trabadas
  place(s, g2, 9, 1.3);                                 // a ~3,8" del borde de la escuadra
  chars.forEach((c, i) => place(s, c, -20 + i * 3, i % 2 ? 18 : -18));
  bus.state = s as never;
  bus.dispatch({ type: "nextPhase" });                  // al combate: se apuntan las trabadas
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  assert.equal(bus.state.phase, "combate");
  return { bus, asl, g1, g2 };
}

test("se apuntan las unidades trabadas al empezar el combate", () => {
  const { bus, asl, g1, g2 } = setup();
  const at = bus.state.turnLog.engagedAtFight ?? [];
  assert.ok(at.includes(asl) && at.includes(g1));
  assert.ok(!at.includes(g2));
});

test("si su enemigo cae, la que estaba trabada arrolla hacia otro a 5\" y golpea", () => {
  const { bus, asl, g1, g2 } = setup();
  // Las garras trabadas caen (por otra unidad, por ejemplo)
  const s = cloneState(bus.state);
  s.pieces = s.pieces.filter((p) => p.unit !== g1);
  bus.state = s as never;
  assert.ok(isOverrun(bus.state, asl));
  const o = fightOptions(bus.state, asl);
  assert.ok(o.overrun);
  assert.deepEqual(o.targets.map((t) => t.unit), [g2]);
  assert.ok(unfought(bus.state).includes(asl), "tiene que combatir");
  bus.dispatch({ type: "fight", unit: asl, target: g2 });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  assert.ok((bus.state.turnLog.fought ?? []).includes(asl));
  assert.ok((bus.state.history ?? []).some((h) => /arrolla hacia/.test(h.text)));
  assert.ok(bus.state.combatLog.some((e) => e.attacker === asl && e.target === g2), "ha golpeado");
});

test("sin nadie a 5\", no puede combatir y la fase se cierra", () => {
  const { bus, asl, g1, g2 } = setup();
  const s = cloneState(bus.state);
  s.pieces = s.pieces.filter((p) => p.unit !== g1);
  s.pieces.filter((p) => p.unit === g2).forEach((p) => { p.x += 10; });
  bus.state = s as never;
  assert.ok(!fightOptions(bus.state, asl).targets.length);
  assert.ok(!unfought(bus.state).includes(asl));
});

test("una unidad que nunca estuvo trabada ni cargó no arrolla", () => {
  const { bus, g2 } = setup();
  assert.ok(!isOverrun(bus.state, g2));
  assert.ok(!fightOptions(bus.state, g2).targets.length);
});

test("partidas IA contra IA: el combate sigue cerrándose", () => {
  for (const seed of [1, 2]) {
    const bus = new CommandBus(seed);
    bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_SWARM });
    bus.dispatch({ type: "setRulesMode", on: true });
    bus.dispatch({ type: "nextPhase" });
    let n = 0;
    while (!bus.state.gameOver && n++ < 400) aiPlayPhase(bus, "normal");
    assert.ok(bus.state.gameOver, `semilla ${seed}`);
  }
});
