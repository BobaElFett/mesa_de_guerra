import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { ArmyList, TEST_LEGION } from "../src/rules/armies";
import { resolveAttack, ScriptedDice } from "../src/rules/attack";
import { DATASHEETS, WEAPONS } from "../src/rules/datasheets";
import { consolidate, OVERRUN_MOVE } from "../src/rules/melee";
import { restrained } from "../src/rules/swarm48";

// Fase 50: Flota de invasión como en la 11.ª (Perfectamente adaptado, Arrollar) y reacciones opcionales

const SWARM: ArmyList = { units: [
  { datasheet: "tirano", models: 1 }, { datasheet: "carnifice", models: 1 }, { datasheet: "garras", models: 10 },
] };
const uid = (s: GameState, ds: string, n = 0) => s.units.filter((u) => u.datasheet === ds)[n].id;
const pcs = (s: GameState, id: string) => s.pieces.filter((p) => p.unit === id);
const place = (s: GameState, id: string, x: number, z: number) =>
  pcs(s, id).forEach((p, i) => { p.x = x + (i % 5) * 1.4; p.z = z + Math.floor(i / 5) * 1.4; });
const park = (s: GameState, keep: string[]) => s.pieces.forEach((p, i) => {
  if (p.unit && keep.includes(p.unit)) return;
  p.x = -28 + (i % 38) * 1.5; p.z = p.faction === "legion" ? 21 : -21;
});
function game(active: 0 | 1, phase: string) {
  const bus = new CommandBus(50);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });
  while (!(bus.state.active === active && bus.state.phase === phase)) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  return bus;
}

const target = (models = 1) => ({ profile: DATASHEETS.asalto.profile, type: "infanteria" as const,
  models: Array.from({ length: models }, (_, i) => ({ id: `m${i}`, woundsLeft: 2 })) });

test("Perfectamente adaptado: si no falla ningún impacto, repite la primera herida fallada", () => {
  // Garras de Hormagaunt: A3 HA4+ F3 FP−1 contra R4 (hiere a 5+). Impactos 4,5,6; heridas 2 (repite → 6), 5, 1
  const w = WEAPONS[DATASHEETS.garras.weapons[0]];
  const dice = new ScriptedDice([4, 5, 6, /* herir */ 2, 6, 5, 1, /* salvar */ 1, 1, 1]);
  const r = resolveAttack({ weapon: w, attackers: 1, target: target(3), rerollOneHit: true }, dice);
  assert.ok(r.rerollUsed);
  assert.deepEqual(r.woundRolls, [6, 5, 1]);
});

test("Perfectamente adaptado: el portador repite una salvación fallada", () => {
  const w = WEAPONS.rifleBolter;
  const t = { ...target(1), models: [{ id: "p", woundsLeft: 6, rerollSave: true }] };
  // A2: impacta 6 6, hiere 6 6; salva 1 → repite 6; la segunda 1 ya no se repite
  const r = resolveAttack({ weapon: w, attackers: 1, target: t }, new ScriptedDice([6, 6, 6, 6, 1, 6, 1]));
  assert.equal(r.saveRerolledBy, "p");
  assert.equal(r.failedSaves, r.wounds - 1);
});

test("Arrollar: en sinapsis y sin nadie a quien trabarse, la unidad hace un movimiento normal de 6\"", () => {
  const bus = game(1, "combate");
  const s = cloneState(bus.state);
  const h = uid(s, "garras"), ty = uid(s, "tirano");
  park(s, [h, ty]);
  place(s, h, 0, 0); place(s, ty, -6, -4);
  s.turnLog.strats = [...(s.turnLog.strats ?? []), { id: "arrollar", unit: h, phase: "combate" } as never];
  const before = pcs(s, h).map((p) => [p.x, p.z]);
  consolidate(s, h);
  const moved = pcs(s, h).map((p, i) => Math.hypot(p.x - before[i][0], p.z - before[i][1]));
  assert.ok(Math.max(...moved) > 3.2, `se mueve más de 3" (${Math.max(...moved).toFixed(2)})`);
  assert.ok(Math.max(...moved) <= OVERRUN_MOVE + 0.05);
});

test("Reacciones opcionales: con la casilla desmarcada, el Carnifex no se lanza al recibir disparos", () => {
  const bus = game(0, "disparo");
  const s = cloneState(bus.state);
  const fex = uid(s, "carnifice"), sq = uid(s, "asalto", 1);
  park(s, [fex, sq]);
  place(s, sq, 0, 10); place(s, fex, 0, -2);
  bus.state = s as never;
  bus.dispatch({ type: "restrain", unit: fex, on: true });
  assert.ok(restrained(bus.state, fex));
  const before = pcs(bus.state, fex).map((p) => [p.x, p.z]);
  bus.dispatch({ type: "shootAll", unit: sq, target: fex, weapons: ["rifleBolter", "pistolaBolter"] });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  const after = pcs(bus.state, fex).map((p) => [p.x, p.z]);
  if (after.length) assert.deepEqual(after, before);
});
