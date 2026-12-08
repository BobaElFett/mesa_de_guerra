import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { ArmyList, TEST_LEGION } from "../src/rules/armies";
import { DATASHEETS } from "../src/rules/datasheets";
import { stratCost } from "../src/rules/stratagems";
import { inMinefield } from "../src/rules/swarm48";

// Fase 48: habilidades del Enjambre como en las hojas de la 11.ª

const SWARM: ArmyList = { name: "48", units: [
  { datasheet: "tirano", models: 1 }, { datasheet: "carnifice", models: 1 }, { datasheet: "escupidores", models: 10 },
  { datasheet: "acechadores", models: 5 }, { datasheet: "lictor", models: 1 }, { datasheet: "reventadores", models: 3 },
] };

const uid = (s: GameState, ds: string, n = 0) => s.units.filter((u) => u.datasheet === ds)[n].id;
const pcs = (s: GameState, id: string) => s.pieces.filter((p) => p.unit === id);
const place = (s: GameState, id: string, x: number, z: number) =>
  pcs(s, id).forEach((p, i) => { p.x = x + (i % 5) * 1.4; p.z = z + Math.floor(i / 5) * 1.4; });
/** Todo lejos, en dos filas, salvo `keep`. */
const park = (s: GameState, keep: string[]) => s.pieces.forEach((p, i) => {
  if (p.unit && keep.includes(p.unit)) return;
  p.x = -28 + (i % 38) * 1.5; p.z = p.faction === "legion" ? 21 : -21;
});
const dist = (s: GameState, a: string, b: string) =>
  Math.min(...pcs(s, a).flatMap((p) => pcs(s, b).map((q) => Math.hypot(p.x - q.x, p.z - q.z))));

/** Partida sin escenografía hasta la fase pedida del jugador pedido. */
function game(active: 0 | 1, phase: string) {
  const bus = new CommandBus(48);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });
  while (!(bus.state.active === active && bus.state.phase === phase)) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  return bus;
}

test("Haruspex: Dañado 1–5", () => {
  assert.equal(DATASHEETS.devorador.damaged, 5);
});

test("Sombra en la disformidad: la desata el Enjambre cuando quiere, también en el mando rival", () => {
  const bus = game(0, "mando");
  assert.ok(!bus.state.shadowUsed);
  bus.dispatch({ type: "shadow" });
  assert.ok(bus.state.shadowUsed);
  assert.ok((bus.state.history ?? []).some((h) => /Sombra en la disformidad/.test(h.text)));
});

test("Sombra en la disformidad: ya no se desata sola en el mando de la ronda 2", () => {
  const bus = new CommandBus(48);
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });
  while (!(bus.state.turn === 2 && bus.state.active === 1 && bus.state.phase === "movimiento")) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  assert.ok(!bus.state.shadowUsed);
});

test("Asalto abrasador: el Carnifex herido por un disparo se lanza en oleada contra el enemigo", () => {
  const bus = game(0, "disparo");
  const s = cloneState(bus.state);
  const fex = uid(s, "carnifice"), sq = uid(s, "asalto", 1);
  park(s, [fex, sq]);
  place(s, sq, 0, 10); place(s, fex, 0, -2);
  bus.state = s as never;
  const before = dist(bus.state, fex, sq);
  let tries = 0;
  // Dispara hasta herirlo (un disparo puede no hacerle nada)
  bus.dispatch({ type: "shootAll", unit: sq, target: fex, weapons: ["rifleBolter", "pistolaBolter"] });
  while (bus.state.reaction && tries++ < 5) bus.dispatch({ type: "react" });
  const hurt = (pcs(bus.state, fex)[0]?.damage ?? 0) > 0;
  if (hurt) assert.ok(dist(bus.state, fex, sq) < before - 0.5, "se ha acercado");
  else assert.ok(Math.abs(dist(bus.state, fex, sq) - before) < 1e-6, "sin heridas no se mueve");
});

test("Horrores acechantes: los Termagants se apartan cuando un enemigo acaba de mover a 8\"", () => {
  const bus = game(0, "movimiento");
  const s = cloneState(bus.state);
  const tg = uid(s, "escupidores"), sq = uid(s, "asalto", 1);
  park(s, [tg, sq]);
  place(s, sq, 0, 12); place(s, tg, 0, 0);
  bus.state = s as never;
  bus.dispatch({ type: "declareMove", unit: sq, kind: "normal" });
  bus.dispatch({ type: "moveMany", moves: pcs(bus.state, sq).map((p) => ({ id: p.id, x: p.x, z: p.z - 5 })) });
  const before = dist(bus.state, tg, sq);
  assert.ok(before <= 8);
  bus.dispatch({ type: "nextPhase" });
  assert.ok(dist(bus.state, tg, sq) > before + 0.5, "se han apartado");
  assert.ok((bus.state.history ?? []).some((h) => /Horrores acechantes/.test(h.text)));
});

test("Muerte desde abajo: los Raveners marcados vuelven a la reserva al acabar el turno rival", () => {
  const bus = game(0, "combate");
  const s = cloneState(bus.state);
  const rv = uid(s, "acechadores");
  park(s, []);
  place(s, rv, 0, -10);
  s.units.find((u) => u.id === rv)!.reserve = false;
  bus.state = s as never;
  bus.dispatch({ type: "burrow", unit: rv, on: true });
  assert.ok(bus.state.units.find((u) => u.id === rv)!.burrow);
  bus.dispatch({ type: "nextPhase" });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  const u = bus.state.units.find((x) => x.id === rv)!;
  assert.ok(u.reserve, "en reserva");
  assert.equal(pcs(bus.state, rv).length, 0);
});

test("Rastro de feromonas: con el Lictor en la mesa, Llegada rápida cuesta 0 PM una vez por ronda", () => {
  const bus = game(0, "movimiento");
  const s = bus.state;
  const rv = uid(s, "acechadores");
  assert.equal(stratCost(s, "llegadaRapida", rv), 0);
  const t = cloneState(s);
  t.pheromoneRound = t.turn;
  assert.equal(stratCost(t, "llegadaRapida", rv), 1);
  t.pheromoneRound = undefined;
  t.pieces = t.pieces.filter((p) => p.unit !== uid(t, "lictor"));
  assert.equal(stratCost(t, "llegadaRapida", rv), 1);
});

test("Biocampo de minas: a 6\" de unas Spore Mines no se avanza", () => {
  const bus = game(0, "movimiento");
  const s = cloneState(bus.state);
  const mines = uid(s, "reventadores"), sq = uid(s, "asalto", 1);
  park(s, [mines, sq]);
  place(s, sq, 0, 8); place(s, mines, 0, 3);
  s.units.find((u) => u.id === mines)!.reserve = false;
  bus.state = s as never;
  assert.ok(inMinefield(bus.state, sq));
  bus.dispatch({ type: "declareMove", unit: sq, kind: "avanzar" });
  const kind = () => (bus.state.turnLog.moves as Record<string, { kind: string } | undefined>)[sq]?.kind;
  assert.equal(kind(), undefined);
  bus.dispatch({ type: "declareMove", unit: sq, kind: "normal" });
  assert.equal(kind(), "normal");
});
