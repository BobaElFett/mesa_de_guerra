import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { TEST_LEGION, TEST_SWARM, ArmyList } from "../src/rules/armies";
import { applyShoot, attackInput, shootingOptions } from "../src/rules/shooting";
import { WEAPONS } from "../src/rules/datasheets";
import { applyCharge, applyFight } from "../src/rules/melee";
import { applyStratagem, stratBlocked } from "../src/rules/stratagems";
import { onHill } from "../src/rules/geometry";
import { randomMap } from "../src/rules/maps";

const SWA: ArmyList = { units: [{ datasheet: "mente", models: 1 }, { datasheet: "garras", models: 20 }, { datasheet: "garras", models: 10 }, { datasheet: "escupidores", models: 10 }] };

function game(swarm: ArmyList = TEST_SWARM) {
  const bus = new CommandBus(5);
  for (const t of bus.state.terrain.map((t) => t.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm, mission: "tomar" });
  bus.dispatch({ type: "setRulesMode", on: true });
  return bus;
}
const units = (s: GameState, ds: string) => s.units.filter((u) => u.datasheet === ds).map((u) => u.id);
function place(s: GameState, unit: string, x: number, z: number) {
  s.pieces.filter((p) => p.unit === unit).forEach((p, i) => { p.x = x + (i % 10) * 1.3; p.z = z + Math.floor(i / 10) * 1.3; });
}
const away = (s: GameState, keep: string[]) => s.pieces.forEach((p, i) => { if (!keep.includes(p.unit!)) { p.x = -28 + (i % 40) * 1.4; p.z = p.faction === "legion" ? 20 : -20; } });

test("estratagemas de destacamento: solo del bando y en su fase", () => {
  const bus = game();
  bus.dispatch({ type: "nextPhase" });
  while (bus.state.phase !== "disparo") bus.dispatch({ type: "nextPhase" });
  const s = bus.state;
  const fp = units(s, "fuegoPesado")[0];
  assert.equal(stratBlocked(s, "tormenta", fp), null);
  assert.ok(stratBlocked(s, "oleadaAdrenal", fp));        // del Enjambre
  assert.ok(stratBlocked(s, "estrategiaAdaptativa", fp));  // fase de mando
});

test("Tormenta de devastación: las armas a distancia ignoran la cobertura", () => {
  const bus = game();
  while (bus.state.phase !== "disparo") bus.dispatch({ type: "nextPhase" });
  const s = cloneState(bus.state);
  const fp = units(s, "asalto")[1], g = units(s, "garras")[0];
  away(s, [fp, g]); place(s, fp, 0, 10); place(s, g, -6, -4);
  assert.ok(applyStratagem(s, "tormenta", fp));
  const inp = attackInput(s, "disparo", fp, s.pieces.filter((p) => p.unit === fp), WEAPONS.rifleBolter, g, { cover: true });
  assert.ok(inp.weapon.abilities.some((a) => a.kind === "ignoraCobertura"));
});

test("Oleada adrenal: en combate, críticos con 5+ (2 PM)", () => {
  const bus = game();
  while (!(bus.state.active === 1 && bus.state.phase === "combate")) bus.dispatch({ type: "nextPhase" });
  const s = cloneState(bus.state);
  const g = units(s, "garras")[0], a = units(s, "asalto")[1];
  away(s, [g, a]); place(s, a, 0, 1.3); place(s, g, 0, 0);
  s.cp = [5, 5];
  const cp = s.cp[1];
  const base = applyFight(cloneState(s), g, a)!;
  assert.ok(applyStratagem(s, "oleadaAdrenal", g));
  assert.ok(cp - s.cp[1] >= 1);
  const more = applyFight(s, g, a)!;
  const crits = (es: typeof base) => es.reduce((n, e) => n + e.result.criticalHits, 0);
  const fives = more.reduce((n, e) => n + e.result.hitRolls.filter((r) => r >= 5).length, 0);
  assert.equal(crits(more), fives);
});

test("Colina (11.ª): escenografía expuesta; no da +1 (no llega a 3\" de altura) y la infantería dentro está en cobertura", () => {
  const bus = game();
  bus.dispatch({ type: "addTerrain", kind: "colina", x: 0, z: 12, rot: 0 } as never);
  while (bus.state.phase !== "disparo") bus.dispatch({ type: "nextPhase" });
  const s = cloneState(bus.state);
  s.objectives = [];
  const fp = units(s, "asalto")[1], g = units(s, "garras")[0];
  away(s, [fp, g]);
  place(s, fp, -2.5, 12); place(s, g, -6, -4);
  assert.ok(s.pieces.filter((p) => p.unit === fp).every((p) => onHill(s.terrain, p.x, p.z)));
  const hi = applyShoot(cloneState(s), fp, "rifleBolter", g)!.result;
  const low = cloneState(s);
  place(low, fp, -2.5, 20);
  const lo = applyShoot(low, fp, "rifleBolter", g)!.result;
  assert.deepEqual(hi.hitRolls, lo.hitRolls);
  assert.equal(hi.hits, lo.hits);
});

test("Guerrero alfa: la escuadra que lidera la Mente tiene Sostenida 1; la sinapsis da +1 a la Fuerza en combate", () => {
  const led: ArmyList = { units: [{ datasheet: "mente", models: 1, leads: 1 }, { datasheet: "garras", models: 20 }, { datasheet: "garras", models: 10 }] };
  const bus = game(led);
  const s = cloneState(bus.state);
  const [g, other] = units(s, "garras"), a = units(s, "asalto")[0];
  const inp = attackInput(s, "combate", g, s.pieces.filter((p) => p.unit === g), WEAPONS.garras, a);
  assert.ok(inp.weapon.abilities.some((x) => x.kind === "sostenida"));
  assert.equal(inp.weapon.strength, WEAPONS.garras.strength + 1);   // en sinapsis (la Mente va con ellas)
  place(s, other, 25, 0);
  const far = attackInput(s, "combate", other, s.pieces.filter((p) => p.unit === other), WEAPONS.garras, a);
  assert.ok(inp.notes.some((n) => /Guerrero alfa/.test(n)));
  assert.ok(!far.notes.some((n) => /Guerrero alfa/.test(n)));   // (Sostenida sí, por Instintos de enjambre)
  assert.equal(far.weapon.strength, WEAPONS.garras.strength);
});

test("los mapas al azar pueden tener colinas", () => {
  let n = 0;
  for (let i = 0; i < 40; i++) n += randomMap(i * 13, "aleatorio").filter((t) => t.kind === "colina").length;
  assert.ok(n > 0);
});
