import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { BOARD, DEPLOY_DEPTH, FACTION_IDS, FACTIONS, factionAt, GameState, opponentOf, seatOf } from "../src/core/state";
import { DATASHEETS } from "../src/rules/datasheets";
import { TEST_LEGION, TEST_SWARM } from "../src/rules/armies";
import { randomList } from "../src/rules/randomList";
import { randomMap } from "../src/rules/maps";
import { aiPlayPhase } from "../src/ai/tactics";
import { stateHash } from "../src/net/protocol";
import { zoneBand } from "../src/rules/deployment";

// Fase 53: el juego, preparado para más facciones. El asiento (0 o 1) decide el lado de la mesa,
// el orden y los PM; la facción, las hojas y las reglas. Se prueba con los asientos cambiados:
// el Enjambre en el asiento 0 (z > 0) y la Legión en el 1.

const SWAPPED: ["swarm", "legion"] = ["swarm", "legion"];

function swapped(seed = 53) {
  const bus = new CommandBus(seed);
  bus.dispatch({ type: "setArmies", legion: TEST_SWARM, swarm: TEST_LEGION, players: SWAPPED });
  return bus;
}

test("registro de facciones: datos completos, prefijos distintos y hojas de facciones conocidas", () => {
  const prefixes = new Set(FACTION_IDS.map((f) => FACTIONS[f].prefix));
  assert.equal(prefixes.size, FACTION_IDS.length);
  for (const f of FACTION_IDS) for (const k of ["name", "of", "the", "to", "short", "color", "leaderName", "fx"] as const) assert.ok(FACTIONS[f][k], `${f}.${k}`);
  for (const ds of Object.values(DATASHEETS)) assert.ok(FACTION_IDS.includes(ds.faction), ds.id);
});

test("asientos: por defecto Legión (0) y Enjambre (1); el estado no cambia si no se dice", () => {
  const bus = new CommandBus(1);
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_SWARM });
  assert.equal(bus.state.players, undefined);
  assert.equal(factionAt(bus.state, 0), "legion");
  assert.equal(seatOf(bus.state, "swarm"), 1);
  assert.equal(opponentOf(bus.state, "legion"), "swarm");
});

test("asientos cambiados: el Enjambre despliega en el lado del asiento 0", () => {
  const s = swapped().state;
  assert.deepEqual(s.players, SWAPPED);
  assert.equal(seatOf(s, "swarm"), 0);
  assert.equal(opponentOf(s, "swarm"), "legion");
  for (const p of s.pieces) {
    const seat = seatOf(s, p.faction);
    assert.ok(seat === 0 ? p.z > 0 : p.z < 0, `${p.id} en su lado`);
    assert.ok(p.id.startsWith(FACTIONS[p.faction].prefix), `${p.id} con el prefijo de su facción`);
  }
  assert.ok(s.units.every((u) => DATASHEETS[u.datasheet].faction === u.faction));
});

test("las dos facciones de una partida tienen que ser distintas", () => {
  const bus = new CommandBus(1);
  assert.throws(() => bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_LEGION, players: ["legion", "legion"] }));
});

test("despliegue alterno con los asientos cambiados: cada uno en su zona y los textos con su nombre", () => {
  const bus = new CommandBus(53);
  bus.dispatch({ type: "setArmies", legion: TEST_SWARM, swarm: TEST_LEGION, players: SWAPPED, deployment: "alterno", firstTurn: "tirada" });
  bus.dispatch({ type: "setRulesMode", on: true });
  if (bus.state.roleChoice !== undefined) bus.dispatch({ type: "chooseRole", attack: true });
  const hist = (bus.state.history ?? []).map((h) => h.text).join("\n");
  assert.match(hist, /Tirada de atacante: Enjambre \d, Legión \d/);
  const [lo] = zoneBand(0, 0.5);
  assert.ok(bus.state.pieces.filter((p) => p.faction === "swarm").every((p) => p.z >= lo - 1));
});

/** Partidas IA contra IA con los asientos cambiados: acaban, nadie sale de la mesa, y se repiten igual. */
test("partidas IA contra IA con el Enjambre en el asiento 0", () => {
  for (const seed of [3, 8, 13]) {
    const bus = new CommandBus(seed);
    bus.dispatch({ type: "setTerrain", pieces: randomMap(seed * 31 + 7) });
    bus.dispatch({ type: "setArmies", legion: randomList("swarm", seed * 2 + 1), swarm: randomList("legion", seed * 2 + 2), players: SWAPPED, mission: "tomar" });
    bus.dispatch({ type: "setRulesMode", on: true });
    let g = 0;
    const check = (s: GameState) => {
      for (const p of s.pieces) assert.ok(Math.abs(p.x) <= BOARD.w / 2 + 1e-6 && Math.abs(p.z) <= BOARD.d / 2 + 1e-6, `semilla ${seed}: ${p.id} fuera de la mesa`);
      assert.ok(s.cp[0] >= 0 && s.cp[1] >= 0);
    };
    while (!bus.state.gameOver && g++ < 200) {
      if (bus.state.phase === "despliegue") { bus.dispatch({ type: "nextPhase" }); continue; }
      aiPlayPhase(bus, "normal");
      check(bus.state);
    }
    assert.ok(bus.state.gameOver, `semilla ${seed}: no acaba`);
    // El Enjambre (asiento 0) ha jugado de verdad: ha movido hacia el otro lado
    assert.ok((bus.state.history ?? []).some((h) => /turno del Enjambre/.test(h.text)));
    const h = stateHash(bus.state);
    assert.equal(stateHash(CommandBus.restore(bus.serialize()).state), h, `semilla ${seed}: guardar y cargar cambia la mesa`);
    void DEPLOY_DEPTH;
  }
});
