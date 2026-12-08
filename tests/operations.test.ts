import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { TEST_LEGION, TEST_SWARM } from "../src/rules/armies";
import { determineControl } from "../src/rules/missions";
import { FD_CARDS, FD_ORDER, ForceDisposition, PRIMARIES, primaryEndTurn, primaryFor, primaryStartBattle, primaryStartTurn } from "../src/rules/primaries";
import { actionBlocked, completeActions, placeLocateMarkers, quarterOf, startAction, surveilSweep } from "../src/rules/operations";
import { shootingOptions } from "../src/rules/shooting";
import { chargeOptions } from "../src/rules/melee";
import { aiPlayPhase } from "../src/ai/tactics";

// Fase 35: acciones y marcadores de operación; las 25 primarias (11.ª)

function game(fd: [ForceDisposition, ForceDisposition], seed = 35) {
  const bus = new CommandBus(seed);
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_SWARM, mission: "disposicion", dispositions: fd });
  bus.dispatch({ type: "setRulesMode", on: true });
  return bus;
}
const unitOf = (s: GameState, ds: string, n = 0) => s.units.filter((u) => u.datasheet === ds)[n].id;
const obj = (s: GameState, name: RegExp) => s.objectives!.find((o) => name.test(o.name))!;
function park(s: GameState, unitId: string, x: number, z: number) {
  s.pieces.filter((p) => p.unit === unitId).forEach((p, i) => { p.x = x + (i % 5) * 1.2 - 2.4; p.z = z + Math.floor(i / 5) * 1.2; });
}
/** La Legión en su fase de disparo, ronda r, con solo las unidades indicadas en la mesa. */
function shootingScene(fd: [ForceDisposition, ForceDisposition], r: number, keep: (s: GameState) => string[]) {
  const s = cloneState(game(fd).state);
  s.turn = r; s.active = 0; s.phase = "mando";
  primaryStartTurn(s);
  const k = keep(s);
  s.pieces = s.pieces.filter((p) => !p.unit || k.includes(p.unit));
  s.phase = "disparo";
  return s;
}

test("las 25 primarias están en las cartas y cada disposición se puede elegir", () => {
  const all = FD_ORDER.flatMap((f) => FD_CARDS[f]);
  assert.equal(all.length, 25);
  assert.equal(new Set(all).size, 25);
  for (const id of all) assert.ok(PRIMARIES[id!], id!);
  assert.equal(primaryFor("activos", "activos"), "sabotaje");
  assert.equal(primaryFor("reconocimiento", "tomar"), "barrido");
  assert.equal(primaryFor("disrupcion", "purga"), "maniobra");
});

test("acción: quién puede empezarla; mientras, no carga (los intercesores sí disparan)", () => {
  const s = shootingScene(["activos", "activos"], 2, (t) => [unitOf(t, "asalto"), unitOf(t, "escupidores")]);
  const asl = unitOf(s, "asalto"), w = obj(s, /Flanco oeste/);
  assert.match(actionBlocked(s, asl, "sabotaje")!, /dónde/);       // lejos de cualquier objetivo
  park(s, asl, w.x, w.z);
  assert.equal(actionBlocked(s, asl, "sabotaje"), null);
  s.turnLog.moves[asl] = { kind: "avanzar", advance: 3 };
  assert.match(actionBlocked(s, asl, "sabotaje")!, /avanzado/);
  delete s.turnLog.moves[asl];
  // Pilar táctico (11.ª): los intercesores la empiezan desmoralizados y, haciéndola, disparan
  s.units.find((u) => u.id === asl)!.shocked = true;
  assert.equal(actionBlocked(s, asl, "sabotaje"), null);
  s.units.find((u) => u.id === asl)!.shocked = false;
  assert.ok(startAction(s, asl, "sabotaje"));
  assert.ok(!/acción/.test(shootingOptions(s, asl).blocked ?? ""));
  s.phase = "carga";
  assert.match(chargeOptions(s, asl).blocked!, /acción/);
  s.phase = "disparo";
  assert.match(actionBlocked(s, asl, "sabotaje")!, /Ya ha empezado/);
});

test("Sabotaje: se completa al acabar el turno si la unidad controla el objetivo, y puntúa", () => {
  const s = shootingScene(["activos", "activos"], 2, (t) => [unitOf(t, "asalto")]);
  const asl = unitOf(s, "asalto"), w = obj(s, /Flanco este/);    // flanco este: z < 0, territorio del Enjambre
  park(s, asl, w.x, w.z);
  assert.ok(startAction(s, asl, "sabotaje"));
  s.phase = "combate";
  determineControl(s);
  primaryEndTurn(s);
  assert.equal(s.turnLog.actions![0].state, "hecha");
  assert.ok(s.vpLog!.some((v) => v.player === 0 && v.vp === 5 && /sabotaje/i.test(v.why)));
});

test("si la unidad mueve, la acción no se completa", () => {
  const bus = game(["activos", "activos"]);
  const s = shootingScene(["activos", "activos"], 2, (t) => [unitOf(t, "asalto")]);
  const asl = unitOf(s, "asalto"), w = obj(s, /Flanco oeste/);
  park(s, asl, w.x, w.z);
  bus.state = s as never;
  bus.dispatch({ type: "startAction", unit: asl, action: "sabotaje" });
  assert.equal(bus.state.turnLog.actions?.[0].state, "curso");
  const p = bus.state.pieces.find((q) => q.unit === asl)!;
  bus.dispatch({ type: "moveMany", moves: [{ id: p.id, x: p.x + 1, z: p.z }] });
  assert.equal(bus.state.turnLog.actions?.[0].state, "fallida");
});

test("solo la acción de tu primaria; las de «una por turno», una vez", () => {
  const bus = game(["activos", "tomar"]);   // Legión: Asegurar el activo
  const s = shootingScene(["activos", "tomar"], 2, (t) => [unitOf(t, "asalto"), unitOf(t, "asalto", 1)]);
  const a = unitOf(s, "asalto"), b = unitOf(s, "asalto", 1);
  park(s, a, obj(s, /Flanco oeste/).x, obj(s, /Flanco oeste/).z);
  park(s, b, obj(s, /Flanco este/).x, obj(s, /Flanco este/).z);
  bus.state = s as never;
  bus.dispatch({ type: "startAction", unit: a, action: "sabotaje" });     // no es la suya
  assert.equal(bus.state.turnLog.actions, undefined);
  bus.dispatch({ type: "startAction", unit: a, action: "asegurarActivo" });
  assert.equal(bus.state.turnLog.actions!.length, 1);
  assert.match(actionBlocked(bus.state, b, "asegurarActivo")!, /Una vez por turno/);
});

test("Señuelo pone un marcador; Humo y espejos puntúa por cada señuelo", () => {
  const s = shootingScene(["disrupcion", "reconocimiento"], 2, (t) => [unitOf(t, "asalto")]);
  assert.equal(s.primaries![0], "senuelos");
  const asl = unitOf(s, "asalto"), e = obj(s, /Flanco este/);
  park(s, asl, e.x, e.z);
  assert.ok(startAction(s, asl, "senuelo"));
  s.phase = "combate";
  determineControl(s);
  primaryEndTurn(s);
  assert.equal(s.opMarkers!.filter((m) => m.kind === "senuelo").length, 1);
  assert.ok(s.vpLog!.some((v) => v.player === 0 && v.vp === 4 && /Señuelos/.test(v.why)));   // 2 + 2 en territorio rival
});

test("Trampa explosiva: al momento, marcador en el área y PV al acabar el turno", () => {
  const s = shootingScene(["disrupcion", "tomar"], 1, (t) => [unitOf(t, "asalto")]);
  assert.equal(s.primaries![0], "trampa");
  const asl = unitOf(s, "asalto"), w = obj(s, /Flanco oeste/);
  park(s, asl, w.x, w.z);
  assert.ok(startAction(s, asl, "trampa"));
  assert.equal(s.turnLog.actions![0].state, "hecha");
  assert.equal(s.opMarkers!.length, 1);
  s.phase = "combate";
  primaryEndTurn(s);
  const vp = s.vpLog!.filter((v) => v.player === 0).reduce((n, v) => n + v.vp, 0);
  assert.equal(vp, 5);                                                  // 2 + 3 por ser objetivo
});

test("Localizar y negar: 5 marcadores al empezar; el barrido quita uno; con uno solo y tus tropas en él, PV", () => {
  const bus = game(["disrupcion", "activos"]);
  const s = cloneState(bus.state);
  assert.equal(s.primaries![0], "localizar");
  primaryStartBattle(s);
  const n = s.opMarkers!.filter((m) => m.player === 0).length;
  assert.ok(n >= 1 && n <= 5);
  // Dejamos uno solo y ponemos una escuadra en su área, sin enemigos
  s.opMarkers = s.opMarkers!.slice(0, 1);
  const m = s.opMarkers[0], t = s.terrain.find((x) => x.id === m.area)!;
  const asl = unitOf(s, "asalto");
  s.pieces = s.pieces.filter((p) => !p.unit || p.unit === asl);
  s.pieces.filter((p) => p.unit === asl).forEach((p, i) => { p.x = t.x + (i % 3) * 0.8 - 0.8; p.z = t.z + Math.floor(i / 3) * 0.8 - 1; });
  s.turn = 2; s.active = 0; s.phase = "combate";
  primaryStartTurn(s);
  primaryEndTurn(s);
  assert.ok(s.vpLog!.some((v) => v.player === 0 && /Un solo marcador/.test(v.why)));
});

test("Vigilar al enemigo: quitar marcadores rivales al acabar un movimiento junto a su objetivo", () => {
  const s = shootingScene(["reconocimiento", "purga"], 2, (t) => [unitOf(t, "asalto")]);
  assert.equal(s.primaries![0], "vigilar");
  const e = obj(s, /Flanco este/), asl = unitOf(s, "asalto");
  s.opMarkers = [{ id: "X", player: 1, kind: "senuelo", x: e.x + 1, z: e.z, objective: e.id }];
  park(s, asl, e.x, e.z);
  surveilSweep(s, 0, [asl]);
  assert.equal(s.opMarkers.length, 0);
});

test("Barrido de reconocimiento: cuartos de mesa enteros y lejos del centro", () => {
  const s = shootingScene(["reconocimiento", "tomar"], 1, (t) => t.units.filter((u) => u.faction === "legion").map((u) => u.id));
  const ids = s.units.filter((u) => u.faction === "legion" && !u.attachedTo).map((u) => u.id);
  const spots = [[-15, -12], [15, -12], [-15, 12], [15, 12]];
  ids.forEach((id, i) => park(s, id, spots[i % 4][0], spots[i % 4][1]));
  for (const id of ids.slice(0, 3)) assert.notEqual(quarterOf(s, id), null);
  s.phase = "combate";
  primaryEndTurn(s);
  assert.ok(s.vpLog!.some((v) => v.player === 0 && /cuartos/.test(v.why)));
});

test("Extraer información: 7 PV por extracción completada desde la ronda 2", () => {
  const s = shootingScene(["reconocimiento", "reconocimiento"], 2, (t) => [unitOf(t, "asalto")]);
  assert.equal(s.primaries![0], "inteligencia");
  const asl = unitOf(s, "asalto"), w = obj(s, /Flanco oeste/);
  park(s, asl, w.x, w.z);
  assert.ok(startAction(s, asl, "extraer"));
  s.phase = "combate";
  determineControl(s);
  completeActions(s);
  assert.equal(s.opMarkers!.length, 1);
  s.turnLog.actions![0].state = "hecha";
  primaryEndTurn(s);
  assert.ok(s.vpLog!.some((v) => v.player === 0 && v.vp === 7));
});

test("placeLocateMarkers no pone marcadores en tu zona de despliegue", () => {
  const s = cloneState(game(["disrupcion", "activos"]).state);
  s.opMarkers = [];
  placeLocateMarkers(s, 0);
  for (const m of s.opMarkers!) assert.ok(m.z <= 22 - 6);
});

test("partidas IA contra IA con las disposiciones nuevas: hacen acciones y acaban", () => {
  for (const [fd, seed] of [[["activos", "activos"], 3], [["reconocimiento", "reconocimiento"], 4], [["disrupcion", "reconocimiento"], 5]] as [[ForceDisposition, ForceDisposition], number][]) {
    const bus = game(fd, seed);
    let g = 0;
    while (!bus.state.gameOver && g++ < 300) aiPlayPhase(bus, "dificil");
    assert.ok(bus.state.gameOver);
    const h = bus.state.history!.map((x) => x.text);
    assert.ok(h.some((t) => /empieza la acción/.test(t)), `${fd}: ninguna acción`);
    const t = bus.state.primaryState!.total;
    assert.ok(t[0] <= 45 && t[1] <= 45);
  }
});
