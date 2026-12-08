import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { ArmyList, TEST_SWARM } from "../src/rules/armies";
import { markBonus, SEED_RANGE } from "../src/rules/abilities49";
import { allowance, checkMove } from "../src/rules/movement";
import { arrivalPlacement } from "../src/rules/reserves";
import { shootingOptions } from "../src/rules/shooting";
import { chargeOptions } from "../src/rules/melee";

// Fase 49: Enjambre alado, Sembrar minas, Baliza de teletransporte y Munición y ópticas especiales (11.ª)

const LEGION: ArmyList = { units: [
  { datasheet: "capitan", models: 1, leads: 1 }, { datasheet: "asalto", models: 10 },
  { datasheet: "exterminadores", models: 5, reserve: true }, { datasheet: "francotiradores", models: 3 },
] };
const SWARM: ArmyList = { units: [
  { datasheet: "tirano", models: 1 }, { datasheet: "garras", models: 10 }, { datasheet: "gargolas", models: 10 }, { datasheet: "biomorteros", models: 2 },
] };

const uid = (s: GameState, ds: string, n = 0) => s.units.filter((u) => u.datasheet === ds)[n].id;
const pcs = (s: GameState, id: string) => s.pieces.filter((p) => p.unit === id);
const place = (s: GameState, id: string, x: number, z: number) =>
  pcs(s, id).forEach((p, i) => { p.x = x + (i % 5) * 1.4; p.z = z + Math.floor(i / 5) * 1.4; });
const park = (s: GameState, keep: string[]) => s.pieces.forEach((p, i) => {
  if (p.unit && keep.includes(p.unit)) return;
  p.x = -28 + (i % 38) * 1.5; p.z = p.faction === "legion" ? 21 : -21;
});

function game(active: 0 | 1, phase: string, setup?: (b: CommandBus) => void) {
  const bus = new CommandBus(49);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion: LEGION, swarm: SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  setup?.(bus);
  bus.dispatch({ type: "nextPhase" });
  while (!(bus.state.active === active && bus.state.phase === phase)) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  return bus;
}

test("Enjambre alado: tras disparar, las Gargoyles mueven hasta 6\" y ya no cargan", () => {
  const bus = game(1, "disparo");
  const s = cloneState(bus.state);
  const gg = uid(s, "gargolas"), sq = uid(s, "asalto");
  park(s, [gg, sq]);
  place(s, gg, 0, -6); place(s, sq, 0, 8);
  bus.state = s as never;
  bus.dispatch({ type: "winged", unit: gg });
  assert.ok(!bus.state.turnLog.winged?.includes(gg), "primero tiene que disparar");
  bus.dispatch({ type: "shoot", unit: gg, weapon: "escupidor", target: sq });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  bus.dispatch({ type: "winged", unit: gg });
  assert.equal(bus.state.turnLog.wingedNow, gg);
  assert.equal(allowance(bus.state, gg, undefined), 6);
  const far = checkMove(bus.state, gg, pcs(bus.state, gg).map((p) => ({ id: p.id, x: p.x - 12, z: p.z })), { kind: "normal" });
  for (const m of far.moves) {
    const p = bus.state.pieces.find((q) => q.id === m.id)!;
    assert.ok(Math.hypot(m.x - p.x, m.z - p.z) <= 6 + 0.05);
  }
  assert.ok(bus.state.turnLog.noCharge?.includes(gg));
  const t = cloneState(bus.state); t.phase = "carga";
  assert.ok(chargeOptions(t, gg).blocked);
});

test("Sembrar minas: los Biovores crean Spore Mines que se colocan a 48\" y a más de 8\" de los enemigos", () => {
  const bus = game(1, "disparo");
  const s = cloneState(bus.state);
  const bv = uid(s, "biomorteros");
  park(s, [bv]);
  place(s, bv, 0, -20);
  bus.state = s as never;
  const units = bus.state.units.length;
  bus.dispatch({ type: "seedMines", unit: bv });
  const pi = bus.state.pendingIngress!;
  assert.equal(pi.kind, "semillas");
  assert.equal(bus.state.units.length, units + 1);
  assert.equal((bus.state.reserves ?? []).filter((p) => p.unit === pi.unit).length, 2);
  assert.ok(shootingOptions(bus.state, bv).weapons.every((w) => w.fired || w.blocked), "ya no dispara");
  // Demasiado lejos de los Biovores
  assert.equal(arrivalPlacement(bus.state, pi.unit, 0, -20 + SEED_RANGE + 4), null);
  bus.dispatch({ type: "arrive", unit: pi.unit, x: 0, z: -6 });
  assert.ok(!bus.state.pendingIngress);
  assert.equal(pcs(bus.state, pi.unit).length, 2);
  assert.equal(bus.state.phase, "disparo", "sigue la fase de disparo");
  assert.equal(bus.state.units.find((u) => u.id === pi.unit)!.points, 0);
});

test("Sembrar minas: al renunciar, la unidad nueva desaparece", () => {
  const bus = game(1, "disparo");
  const bv = uid(bus.state, "biomorteros"), n = bus.state.units.length;
  bus.dispatch({ type: "seedMines", unit: bv });
  bus.dispatch({ type: "cancelIngress" });
  assert.ok(!bus.state.pendingIngress);
  assert.equal(bus.state.units.length, n);
  assert.equal(bus.state.phase, "disparo");
});

test("Baliza de teletransporte: se pone en el despliegue y la Llegada rápida (+1 PM) cae a 3\" de ella", () => {
  const bus = new CommandBus(49);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion: LEGION, swarm: TEST_SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  const tm = uid(bus.state, "exterminadores");
  bus.dispatch({ type: "setHomer", unit: tm, x: 0, z: -20 });          // zona rival: no
  assert.ok(!bus.state.homers?.length);
  bus.dispatch({ type: "setHomer", unit: tm, x: -20, z: 0 });
  assert.equal(bus.state.homers?.length, 1);
  bus.dispatch({ type: "nextPhase" });
  for (let g = 0; g < 80 && !(bus.state.turn === 2 && bus.state.active === 1 && bus.state.phase === "movimiento"); g++)
    bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  const s = cloneState(bus.state);
  s.cp[0] = 5;
  park(s, []);
  s.homers = [{ unit: tm, x: -20, z: 0, player: 0 }];   // por si el Enjambre la ha pisado al avanzar
  bus.state = s as never;
  bus.dispatch({ type: "nextPhase" });
  bus.dispatch({ type: "react", id: "llegadaRapida", unit: tm });
  assert.equal(bus.state.pendingIngress?.unit, tm);
  const cp = bus.state.cp[0];
  bus.dispatch({ type: "useHomer" });
  assert.equal(bus.state.cp[0], cp - 1);
  assert.equal(arrivalPlacement(bus.state, tm, 10, 0), null, "lejos de la baliza");
  bus.dispatch({ type: "arrive", unit: tm, x: -20, z: 0 });
  assert.equal(pcs(bus.state, tm).length, 5);
  assert.ok(!bus.state.homers?.length, "la baliza se gasta");
});

test("Baliza: un enemigo a 1\" o menos la destruye", () => {
  const bus = game(1, "movimiento", (b) => b.dispatch({ type: "setHomer", unit: uid(b.state, "exterminadores"), x: -20, z: 0 }));
  assert.equal(bus.state.homers?.length, 1);
  const g = pcs(bus.state, uid(bus.state, "garras"))[0];
  bus.dispatch({ type: "moveMany", moves: [{ id: g.id, x: -20, z: 1.3 }] });
  assert.ok(!bus.state.homers?.length);
});

test("Munición y ópticas: ignora la cobertura o marca al objetivo (+6\" de detección a 24\")", () => {
  const bus = game(0, "disparo");
  const s = bus.state, el = uid(s, "francotiradores"), tg = uid(s, "garras");
  const t = cloneState(s);
  park(t, [el, tg]);
  place(t, el, 0, 10); place(t, tg, 0, -8);
  assert.equal(markBonus(t, pcs(t, el)[0], tg), 0);
  t.units.find((u) => u.id === el)!.opticsMark = true;
  assert.equal(markBonus(t, pcs(t, el)[0], tg), 6);
  place(t, tg, 0, -20);
  assert.equal(markBonus(t, pcs(t, el)[0], tg), 0, "a más de 24\" no marca");
});
