import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { ArmyList, TEST_SWARM, validateList } from "../src/rules/armies";
import { disembarkMode, embarkOptions, passengers, load, DISEMBARK_RANGE, COMBAT_DISEMBARK_RANGE } from "../src/rules/transports";
import { reserveUnits, loseLateReserves } from "../src/rules/reserves";
import { chargeOptions } from "../src/rules/melee";
import { mortalWounds } from "../src/rules/eleventh";
import { disc, gap } from "../src/rules/geometry";

// Fase 42: transportes (11.ª, sección 18)

const LIST: ArmyList = { name: "Con transporte", units: [
  { datasheet: "capitan", models: 1, leads: 1 },
  { datasheet: "asalto", models: 10, embark: 2 },
  { datasheet: "transporte", models: 1 },
  { datasheet: "asalto", models: 5 },
] };

function game(seed = 1) {
  const bus = new CommandBus(seed);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion: LIST, swarm: TEST_SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });          // fin del despliegue: ronda 1, mando de la Legión
  bus.dispatch({ type: "nextPhase" });          // movimiento
  assert.equal(bus.state.phase, "movimiento");
  assert.equal(bus.state.active, 0);
  return bus;
}
const ids = (s: GameState) => {
  const tr = s.units.find((u) => u.datasheet === "transporte")!.id;
  const sq = s.units.find((u) => u.datasheet === "asalto" && u.embarkedIn)?.id ?? s.units.filter((u) => u.datasheet === "asalto")[0].id;
  const cap = s.units.find((u) => u.datasheet === "capitan")!.id;
  return { tr, sq, cap };
};
const tPiece = (s: GameState, tr: string) => s.pieces.find((p) => p.unit === tr)!;

test("lista: cabe, puede subir y el transporte lleva a alguien", () => {
  assert.deepEqual(validateList(LIST, "legion"), []);
  const empty: ArmyList = { units: [{ datasheet: "capitan", models: 1 }, { datasheet: "transporte", models: 1 }] };
  assert.ok(validateList(empty, "legion").some((e) => /empezar con alguna unidad/.test(e)));
  const heavy: ArmyList = { units: [{ datasheet: "capitan", models: 1 }, { datasheet: "fuegoPesado", models: 5, embark: 2 }, { datasheet: "transporte", models: 1 }] };
  assert.ok(validateList(heavy, "legion").some((e) => /no cabe/.test(e)));
  const full: ArmyList = { units: [{ datasheet: "capitan", models: 1, leads: 1 }, { datasheet: "asalto", models: 10, embark: 3 }, { datasheet: "asalto", models: 5, embark: 3 }, { datasheet: "transporte", models: 1 }] };
  assert.ok(validateList(full, "legion").some((e) => /lleva 16 miniaturas y caben 12/.test(e)));
});

test("empiezan dentro: fuera de la mesa, no son reservas y no se pierden en la ronda 3", () => {
  const bus = game();
  const s = bus.state, { tr, sq, cap } = ids(s);
  assert.equal(s.units.find((u) => u.id === sq)!.embarkedIn, tr);
  assert.equal(s.units.find((u) => u.id === cap)!.embarkedIn, tr, "el capitán sube con su escuadra");
  assert.ok(!s.pieces.some((p) => p.unit === sq || p.unit === cap));
  assert.equal(load(s, tr), 11);
  assert.deepEqual(passengers(s, tr), [sq]);
  assert.equal(reserveUnits(s, "legion").length, 0);
  const s2 = cloneState(s);
  loseLateReserves(s2);
  assert.equal(s2.units.find((u) => u.id === sq)!.embarkedIn, tr);
});

test("desembarco táctico (transporte quieto): a 3\" y luego mueve como siempre", () => {
  const bus = game();
  const { tr, sq, cap } = ids(bus.state);
  assert.equal(disembarkMode(bus.state, sq).mode, "tactico");
  const t = tPiece(bus.state, tr);
  bus.dispatch({ type: "disembark", unit: sq, x: t.x, z: t.z - 4.5 });
  const s = bus.state;
  const ms = s.pieces.filter((p) => p.unit === sq || p.unit === cap);
  assert.equal(ms.length, 11);
  for (const m of ms) assert.ok(gap(disc(m), disc(tPiece(s, tr))) <= DISEMBARK_RANGE + 1e-6);
  assert.equal(s.units.find((u) => u.id === sq)!.embarkedIn, undefined);
  assert.equal(s.turnLog.moves[sq], undefined, "aún puede declarar su movimiento");
  bus.dispatch({ type: "declareMove", unit: sq, kind: "normal" });
  assert.equal(bus.state.turnLog.moves[sq]?.kind, "normal");
});

test("desembarco rápido (el transporte ha movido): ya no mueve ni carga", () => {
  const bus = game();
  const { tr, sq } = ids(bus.state);
  bus.dispatch({ type: "declareMove", unit: tr, kind: "normal" });
  const t = tPiece(bus.state, tr);
  bus.dispatch({ type: "moveMany", moves: [{ id: t.id, x: t.x, z: t.z - 8 }] });
  assert.equal(disembarkMode(bus.state, sq).mode, "rapido");
  const t2 = tPiece(bus.state, tr);
  bus.dispatch({ type: "disembark", unit: sq, x: t2.x, z: t2.z - 4.5 });
  assert.ok(bus.state.pieces.some((p) => p.unit === sq));
  assert.equal(bus.state.turnLog.moves[sq]?.kind, "normal");
  assert.match(chargeOptions(bus.state, sq).blocked ?? "", /desembarcado/);
});

test("si el transporte ha avanzado no se baja; y quien embarca en la fase no baja en ella", () => {
  const bus = game();
  const { tr, sq } = ids(bus.state);
  bus.dispatch({ type: "declareMove", unit: tr, kind: "avanzar" });
  assert.match(disembarkMode(bus.state, sq).blocked ?? "", /avanzado/);
});

test("embarcar: tras moverse, toda la unidad a 3\" y con sitio", () => {
  const bus = game();
  const s0 = bus.state;
  const tr = ids(s0).tr;
  const other = s0.units.find((u) => u.datasheet === "asalto" && !u.embarkedIn)!.id;
  const t = tPiece(s0, tr);
  // Aún no ha movido: no puede
  assert.match(embarkOptions(s0, other).blocked ?? "", /moverse/);
  bus.dispatch({ type: "declareMove", unit: other, kind: "normal" });
  const s = cloneState(bus.state);
  s.pieces.filter((p) => p.unit === other).forEach((p, i) => { p.x = t.x - 3 + i * 1.4; p.z = t.z - 3.2; });
  bus.state = s as never;
  // 11 dentro + 5 = 16 > 12: no cabe
  assert.match(embarkOptions(bus.state, other).blocked ?? "", /con sitio/);
  // Bajan los de dentro y entonces sí
  const sq = ids(bus.state).sq;
  bus.dispatch({ type: "disembark", unit: sq, x: t.x + 4.5, z: t.z });
  assert.equal(load(bus.state, tr), 0);
  assert.deepEqual(embarkOptions(bus.state, other).transports, [tr]);
  bus.dispatch({ type: "embark", unit: other, transport: tr });
  assert.equal(bus.state.units.find((u) => u.id === other)!.embarkedIn, tr);
  assert.ok(!bus.state.pieces.some((p) => p.unit === other));
  assert.match(disembarkMode(bus.state, other).blocked ?? "", /embarcado en esta fase/);
});

test("desembarco de emergencia: al caer el transporte salen a 6\", acobardados y sin cargar", () => {
  const bus = game();
  const s = cloneState(bus.state);
  const { tr, sq, cap } = ids(s);
  const t = tPiece(s, tr);
  mortalWounds(s, tr, 10, "prueba");
  assert.ok(!s.pieces.some((p) => p.unit === tr), "el transporte cae");
  const out = s.pieces.filter((p) => p.unit === sq || p.unit === cap);
  assert.ok(out.length >= 9 && out.length <= 11, `fuera: ${out.length}`);
  for (const m of out) assert.ok(gap(disc(m), disc(t)) <= COMBAT_DISEMBARK_RANGE + 1e-6);
  assert.ok(s.units.find((u) => u.id === sq)!.shocked);
  assert.ok(s.turnLog.noCharge?.includes(sq));
  assert.equal(s.units.find((u) => u.id === sq)!.embarkedIn, undefined);
  assert.ok((s.history ?? []).some((h) => /sale a la fuerza/.test(h.text)));
  // 11.ª, 18.05: una tirada de peligro por cada miniatura que iba dentro (11), todas a la vez
  assert.ok(s.rolls.some((r) => r.results.length === 11), "11 tiradas de peligro");
});

test("partida entera IA contra IA con transporte: los de dentro bajan y la partida acaba", async () => {
  const { aiPlayPhase } = await import("../src/ai/tactics");
  const { aiDeploy } = await import("../src/ai/deploy");
  const bus = new CommandBus(21);
  bus.dispatch({ type: "setArmies", legion: LIST, swarm: TEST_SWARM, firstTurn: "tirada" });
  bus.dispatch({ type: "setRulesMode", on: true });
  for (const f of ["legion", "swarm"] as const) bus.dispatch({ type: "moveMany", moves: aiDeploy(bus.state, f) });
  bus.dispatch({ type: "nextPhase" });
  const sq = bus.state.units.find((u) => u.embarkedIn)!.id;
  let out = -1, n = 0;
  while (!bus.state.gameOver && n++ < 400) {
    aiPlayPhase(bus, "normal");
    if (out < 0 && !bus.state.units.find((u) => u.id === sq)!.embarkedIn) out = bus.state.turn;
  }
  assert.ok(bus.state.gameOver, "acaba");
  assert.ok(out >= 1 && out <= 2, `baja en la ronda ${out}`);
  assert.ok((bus.state.history ?? []).some((h) => /desembarca de Rhino \(rápido\)/.test(h.text)));
});

test("Plataforma de tiro 2: el transporte dispara además con 2 armas de los de dentro", async () => {
  const { shootingOptions, applyShoot } = await import("../src/rules/shooting");
  const { firingDeckWeapons } = await import("../src/rules/transports");
  const bus = game();
  const s = cloneState(bus.state);
  const { tr } = ids(s);
  const deck = firingDeckWeapons(s, tr);
  assert.equal(deck.length, 2, `presta: ${deck.join(", ")}`);
  // Al disparo de la Legión, con un enemigo cerca del transporte
  s.phase = "disparo";
  const t = tPiece(s, tr);
  const foe = s.units.find((u) => u.datasheet === "garras")!.id;
  s.pieces.filter((p) => p.unit === foe).forEach((p, i) => { p.x = t.x - 4 + (i % 10) * 1.0; p.z = t.z - 9 - Math.floor(i / 10); });
  const o = shootingOptions(s, tr);
  const borrowed = o.weapons.filter((w) => w.deck && !w.weapon.profileOf);   // cada arma una vez, no cada perfil
  assert.equal(borrowed.reduce((n, w) => n + w.deck!, 0), 2);
  const w = borrowed[0];
  const target = w.targets.find((x) => x.unit === foe)!;
  assert.equal(target.attackers.length, w.carriers.length, "cada arma prestada ataca");
  const e = applyShoot(s, tr, w.weapon.id, foe)!;
  assert.equal(e.attackers, w.carriers.length, "dos iguales cuentan dos");
  // Sin nadie dentro, nada prestado
  const empty = cloneState(bus.state);
  empty.units.forEach((u) => { if (u.embarkedIn) { delete u.embarkedIn; u.reserve = false; } });
  empty.reserves = [];
  assert.deepEqual(firingDeckWeapons(empty, tr), []);
});

test("Plataforma de tiro: dos armas iguales prestadas atacan las dos", async () => {
  const { shootingOptions, applyShoot } = await import("../src/rules/shooting");
  const { firingDeckWeapons } = await import("../src/rules/transports");
  const s = cloneState(game().state);
  const { tr, cap } = ids(s);
  // Sin el capitán dentro: solo legionarios, con la misma arma
  s.units.find((u) => u.id === cap)!.embarkedIn = undefined;
  s.reserves = (s.reserves ?? []).filter((p) => p.unit !== cap);
  const deck = firingDeckWeapons(s, tr);
  assert.equal(deck.length, 2);
  assert.equal(deck[0], deck[1], `iguales: ${deck.join(", ")}`);
  s.phase = "disparo";
  const t = tPiece(s, tr);
  const foe = s.units.find((u) => u.datasheet === "garras")!.id;
  s.pieces.filter((p) => p.unit === foe).forEach((p, i) => { p.x = t.x - 4 + (i % 10) * 1.0; p.z = t.z - 9 - Math.floor(i / 10); });
  const w = shootingOptions(s, tr).weapons.find((x) => x.weapon.id === deck[0])!;
  assert.equal(w.deck, 2);
  assert.equal(w.carriers.length, 2);
  const e = applyShoot(s, tr, w.weapon.id, foe)!;
  assert.equal(e.attackers, 2);
});
