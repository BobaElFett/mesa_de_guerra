import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { ArmyList, TEST_SWARM } from "../src/rules/armies";
import { DATASHEETS } from "../src/rules/datasheets";
import { doctrine } from "../src/rules/detachments";
import { ACTIONS, actionBlocked, ActionId } from "../src/rules/operations";
import { loneOperative, modelFnp } from "../src/rules/shooting";
import { stratBlocked, stratCost } from "../src/rules/stratagems";
import { turnIndex } from "../src/rules/eleventh";

// Fase 47: habilidades de la Legión como en las hojas de la 11.ª

const LIST: ArmyList = { name: "47", units: [
  { datasheet: "capitan", models: 1, leads: 1, options: ["escudo"] }, { datasheet: "asalto", models: 10 },
  { datasheet: "psiquico", models: 1, leads: 3 }, { datasheet: "asalto", models: 5 },
  { datasheet: "ingeniero", models: 1 }, { datasheet: "transporte", models: 1 }, { datasheet: "tanque", models: 1 },
] };

const uid = (s: GameState, ds: string, n = 0) => s.units.filter((u) => u.datasheet === ds)[n].id;
const pieces = (s: GameState, id: string) => s.pieces.filter((p) => p.unit === id);

/** Partida con la lista de arriba, sin escenografía, en el mando de la Legión. */
function game() {
  const bus = new CommandBus(47);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion: LIST, swarm: TEST_SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });
  while (!(bus.state.active === 0 && bus.state.phase === "mando")) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  return bus;
}

test("Escudo de reliquia: el capitán pierde el bólter y tiene 6 heridas", () => {
  const bus = game(), s = bus.state;
  const cap = pieces(s, uid(s, "capitan"))[0];
  assert.equal(cap.bonusW, 1);
  assert.ok(!cap.weapons?.includes("bolterMaestro"));
  assert.ok(cap.weapons?.includes("pistolaPesadaMaestra"));
});

test("Perspicacia estratégica: el capitán activa una doctrina solo para su unidad", () => {
  const bus = game();
  const s0 = bus.state, cap = uid(s0, "capitan"), squad = uid(s0, "asalto"), other = uid(s0, "asalto", 1);
  const army = s0.doctrine;
  const pick = (["asalto", "tactica", "devastador"] as const).find((d) => d !== army)!;
  bus.dispatch({ type: "unitDoctrine", unit: cap, doctrine: pick });
  assert.equal(bus.state.unitDoctrines?.[cap], pick);
  assert.ok(doctrine(bus.state, squad, pick), "la escuadra del capitán la tiene");
  assert.ok(!doctrine(bus.state, other, pick), "otra escuadra no");
  // Fuera del mando no se puede
  bus.dispatch({ type: "nextPhase" });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  bus.dispatch({ type: "unitDoctrine", unit: cap, doctrine: null });
  assert.equal(bus.state.unitDoctrines?.[cap], pick);
});

test("Bendiciones del Omnissiah: al empezar el movimiento cura y el vehículo ignora los modificadores negativos", () => {
  const bus = game();
  const s = cloneState(bus.state);
  const eng = pieces(s, uid(s, "ingeniero"))[0], tank = pieces(s, uid(s, "tanque"))[0];
  tank.x = 0; tank.z = 15; tank.damage = 3;
  eng.x = 3.5; eng.z = 15;
  bus.state = s as never;
  bus.dispatch({ type: "nextPhase" });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  assert.equal(bus.state.phase, "movimiento");
  const t = bus.state.units.find((u) => u.id === uid(bus.state, "tanque"))!;
  assert.ok((t.blessedUntil ?? 0) > turnIndex(bus.state));
  assert.ok((pieces(bus.state, t.id)[0].damage ?? 0) < 3, "le ha curado");
});

test("Techmarine: Operativo solitario solo a 3\" de un vehículo propio", () => {
  const bus = game();
  const s = cloneState(bus.state);
  const engU = uid(s, "ingeniero"), eng = pieces(s, engU)[0], rh = pieces(s, uid(s, "transporte"))[0];
  rh.x = 0; rh.z = 15; eng.x = 3.5; eng.z = 15;
  assert.ok(loneOperative(s, engU));
  eng.x = 12;
  assert.ok(!loneOperative(s, engU));
});

test("Capucha psíquica: No hay dolor 4+ contra ataques psíquicos en la unidad del bibliotecario", () => {
  const bus = game(), s = bus.state;
  const m = pieces(s, uid(s, "asalto", 1))[0];
  assert.equal(modelFnp(s, m, false, true), 4);
  assert.equal(modelFnp(s, m, false, false), undefined);
  assert.equal(modelFnp(s, pieces(s, uid(s, "asalto"))[0], false, true), undefined);
});

test("Velo del tiempo: la unidad del bibliotecario avanza 6\"", () => {
  const bus = game();
  bus.dispatch({ type: "nextPhase" });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  const sq = uid(bus.state, "asalto", 1);
  bus.dispatch({ type: "declareMove", unit: sq, kind: "avanzar" });
  assert.equal(bus.state.turnLog.moves[sq].advance, 6);
});

test("Pilar táctico: los intercesores empiezan acciones desmoralizados", () => {
  const bus = game();
  const s = cloneState(bus.state);
  const sq = uid(s, "asalto", 1);
  s.units.find((u) => u.id === sq)!.shocked = true;
  s.units.find((u) => u.id === uid(s, "psiquico"))!.shocked = true;
  s.phase = "disparo"; s.turn = 3;
  for (const id of Object.keys(ACTIONS) as ActionId[]) assert.notEqual(actionBlocked(s, sq, id), "Desmoralizada.");
  const other = uid(s, "ingeniero");   // sin Pilar táctico
  s.units.find((u) => u.id === other)!.shocked = true;
  assert.ok((Object.keys(ACTIONS) as ActionId[]).some((id) => actionBlocked(s, other, id) === "Desmoralizada."));
});

test("Humo velado: el Rhino recibe Cortina de humo aunque ya se haya usado, por 1 PM más", () => {
  const bus = game();
  const s = cloneState(bus.state);
  const rh = uid(s, "transporte"), tk = uid(s, "tanque");
  s.active = 1; s.phase = "disparo"; s.cp = [10, 10];
  s.reaction = { kind: "inicioDisparo", player: 0 };
  s.turnLog.strats = [{ id: "humo", unit: tk, phase: "disparo" } as never];
  assert.equal(stratBlocked(s, "humo", rh), null);
  assert.equal(stratCost(s, "humo", rh), 2);
  assert.match(stratBlocked(s, "humo", uid(s, "asalto")) ?? "", /usada|humo/i);
});

void DATASHEETS;
