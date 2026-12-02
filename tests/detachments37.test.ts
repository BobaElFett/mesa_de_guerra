import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { ArmyList, entryPoints, TEST_LEGION, TEST_SWARM, validateList } from "../src/rules/armies";
import { DATASHEETS, WEAPONS } from "../src/rules/datasheets";
import { adaptationOf, adaptiveBiology, doctrine, doctrineAvailable, ENHANCEMENTS, setDoctrine } from "../src/rules/detachments";
import { attackInput } from "../src/rules/shooting";
import { applyStratagem, stratBlocked } from "../src/rules/stratagems";
import { inSynapse } from "../src/rules/morale";
import { reserveErrors } from "../src/rules/reserves";
import { resolveAttack, SeededDice } from "../src/rules/attack";
import { unitLd } from "../src/rules/eleventh";

// Fase 37: destacamentos de la 11.ª — Fuerza de tarea Gladius y Flota de invasión

function game(legion: ArmyList = TEST_LEGION, swarm: ArmyList = TEST_SWARM, seed = 37) {
  const bus = new CommandBus(seed);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion, swarm });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });                 // mando de la Legión, ronda 1
  return bus;
}
const uid = (s: GameState, ds: string, n = 0) => s.units.filter((u) => u.datasheet === ds)[n].id;
const place = (s: GameState, id: string, x: number, z: number) =>
  s.pieces.filter((p) => p.unit === id).forEach((p, i) => { p.x = x + (i % 5) * 1.3; p.z = z + Math.floor(i / 5) * 1.3; });

test("Disciplina del Códice: cada doctrina una vez y una de ellas dos veces; se puede cambiar en el mando", () => {
  const bus = game();
  const s = cloneState(bus.state);
  assert.equal(s.doctrine, "devastador");               // la IA propone la devastadora en la ronda 1
  assert.ok(setDoctrine(s, "asalto"));                    // cambiarla en el mismo mando no gasta la otra
  assert.equal(s.doctrineUses?.devastador ?? 0, 0);
  assert.equal(s.doctrineUses?.asalto, 1);
  s.turn = 2; s.doctrineTurn = 1;
  assert.ok(setDoctrine(s, "asalto"));                    // segunda vez de la asalto: la que se repite
  s.turn = 3; s.doctrineTurn = 2;
  assert.equal(doctrineAvailable(s, "asalto"), false);
  assert.ok(setDoctrine(s, "tactica"));
  s.turn = 4; s.doctrineTurn = 3;
  assert.equal(doctrineAvailable(s, "tactica"), false);  // ya hay una repetida
  assert.equal(doctrineAvailable(s, "devastador"), true);
});

test("Estrategia adaptativa: una doctrina propia para una unidad hasta el siguiente mando", () => {
  const bus = game();
  const s = cloneState(bus.state);
  const fp = uid(s, "fuegoPesado");
  assert.equal(doctrine(s, fp, "tactica"), false);
  assert.ok(stratBlocked(s, "estrategiaAdaptativa", fp) === null);
  assert.equal(applyStratagem(s, "estrategiaAdaptativa", fp), false);   // hace falta elegir
  assert.ok(applyStratagem(s, "estrategiaAdaptativa", fp, undefined, "tactica"));
  assert.equal(doctrine(s, fp, "tactica"), true);
  assert.equal(doctrine(s, uid(s, "asalto"), "tactica"), false);
});

test("Hiperadaptaciones: Letal contra monstruos y vehículos; Imperativo depredador cambia la de una unidad", () => {
  const legion: ArmyList = { units: [{ datasheet: "capitan", models: 1 }, { datasheet: "tanque", models: 1 }, { datasheet: "asalto", models: 5 }] };
  const bus = game(legion);
  const s = cloneState(bus.state);
  assert.equal(s.adaptation, "instintos");
  const g = uid(s, "garras"), tank = uid(s, "tanque"), asl = uid(s, "asalto");
  s.adaptation = "hiperagresion";
  const vsTank = attackInput(s, "combate", g, s.pieces.filter((p) => p.unit === g), WEAPONS.garras, tank);
  assert.ok(vsTank.weapon.abilities.some((a) => a.kind === "letal"));
  const vsInf = attackInput(s, "combate", g, s.pieces.filter((p) => p.unit === g), WEAPONS.garras, asl);
  assert.ok(!vsInf.weapon.abilities.some((a) => a.kind === "letal" || a.kind === "sostenida"));
  s.unitAdaptations = { [g]: "instintos" };
  assert.equal(adaptationOf(s, g), "instintos");
  const again = attackInput(s, "combate", g, s.pieces.filter((p) => p.unit === g), WEAPONS.garras, asl);
  assert.ok(again.weapon.abilities.some((a) => a.kind === "sostenida"));
});

test("mejoras: solo personajes que puedan llevarla, una vez, y suman puntos", () => {
  const ok: ArmyList = { units: [{ datasheet: "capitan", models: 1, enhancement: "adepto" }, { datasheet: "asalto", models: 5 }] };
  assert.deepEqual(validateList(ok, "legion"), []);
  assert.equal(entryPoints(ok, 0), DATASHEETS.capitan.sizes[0].points + ENHANCEMENTS.adepto.points);
  const bad: ArmyList = { units: [{ datasheet: "capitan", models: 1, enhancement: "estandarte" }, { datasheet: "asalto", models: 5, enhancement: "laureles" }] };
  const errs = validateList(bad, "legion");
  assert.ok(errs.some((e) => /Estandarte/.test(e)) && errs.some((e) => /Laureles/.test(e)));
  const twice: ArmyList = { units: [{ datasheet: "capitan", models: 1, enhancement: "laureles" }, { datasheet: "portaestandarte", models: 1, enhancement: "laureles" }, { datasheet: "asalto", models: 5 }] };
  assert.ok(validateList(twice, "legion").some((e) => /repetida/.test(e)));
});

test("Adepto del Códice: la Doctrina táctica, además, para la unidad del capitán", () => {
  const legion: ArmyList = { units: [{ datasheet: "capitan", models: 1, leads: 1, enhancement: "adepto" }, { datasheet: "asalto", models: 5 }, { datasheet: "fuegoPesado", models: 5 }] };
  const s = cloneState(game(legion).state);
  const cap = uid(s, "capitan"), sq = s.units.find((u) => u.id === cap)!.attachedTo!;
  assert.equal(doctrine(s, sq, "tactica"), true);
  assert.equal(doctrine(s, uid(s, "fuegoPesado"), "tactica"), false);
});

test("Armadura artesanal: salvación 2+ y No hay dolor 5+ en el portador", () => {
  const legion: ArmyList = { units: [{ datasheet: "capitan", models: 1, enhancement: "artesanal" }, { datasheet: "asalto", models: 5 }] };
  const s = cloneState(game(legion).state);
  const cap = uid(s, "capitan"), g = uid(s, "escupidores");
  const inp = attackInput(s, "disparo", g, s.pieces.filter((p) => p.unit === g), WEAPONS[DATASHEETS.escupidores.weapons[0]], cap);
  assert.equal(inp.target.profile.Sv, 2);
  assert.equal(inp.target.models[0].fnp, 5);
  // Con No hay dolor se tiran dados por cada punto de daño
  const big = { ...inp, weapon: { ...inp.weapon, attacks: 10, abilities: [{ kind: "torrente" as const }], strength: 12, ap: -6, damage: 1 }, mortal: true } as typeof inp;
  const r = resolveAttack(big, new SeededDice(s.rng));
  assert.ok((r.fnpRolls ?? []).length > 0);
});

test("Laureles del triunfo: +1 F y +1 FP en combate (+2 con la Doctrina de asalto)", () => {
  const legion: ArmyList = { units: [{ datasheet: "capitan", models: 1, enhancement: "laureles" }, { datasheet: "asalto", models: 5 }] };
  const s = cloneState(game(legion).state);
  const cap = uid(s, "capitan"), g = uid(s, "garras");
  s.doctrine = "devastador";
  const w = WEAPONS.armaEnergiaMaestra;
  const a = attackInput(s, "combate", cap, s.pieces.filter((p) => p.unit === cap), w, g);
  assert.equal(a.weapon.strength, w.strength + 1);
  assert.equal(a.apMod, 1);
  s.doctrine = "asalto";
  const b = attackInput(s, "combate", cap, s.pieces.filter((p) => p.unit === cap), w, g);
  assert.equal(b.weapon.strength, w.strength + 2);
  assert.equal(b.apMod, 2);
});

test("Estandarte del Emperador ascendente: +1 al Liderazgo", () => {
  const legion: ArmyList = { units: [{ datasheet: "portaestandarte", models: 1, enhancement: "estandarte" }, { datasheet: "capitan", models: 1 }, { datasheet: "asalto", models: 5 }] };
  const s = cloneState(game(legion).state);
  assert.equal(unitLd(s, uid(s, "portaestandarte")), DATASHEETS.portaestandarte.profile.Ld - 1);
});

test("Enlace sináptico: a 9\" del portador, en sinapsis", () => {
  const swarm: ArmyList = { units: [{ datasheet: "mente", models: 1, enhancement: "enlace" }, { datasheet: "garras", models: 10 }, { datasheet: "escupidores", models: 10 }] };
  const s = cloneState(game(TEST_LEGION, swarm).state);
  const mind = uid(s, "mente"), g = uid(s, "garras");
  s.pieces = s.pieces.filter((p) => p.faction === "legion" || p.unit === mind || p.unit === g);
  place(s, mind, 0, -10);
  place(s, g, 0, -2.5);                                   // a unos 8" de la Mente
  const st = cloneState(s); st.units.find((u) => u.id === mind)!.enhancement = undefined;
  assert.equal(inSynapse(st, g), false);
  assert.equal(inSynapse(s, g), true);
});

test("Biología adaptativa: No hay dolor 5+, y 4+ tras empezar un turno herido", () => {
  const swarm: ArmyList = { units: [{ datasheet: "tirano", models: 1, enhancement: "biologia" }, { datasheet: "garras", models: 10 }] };
  const s = cloneState(game(TEST_LEGION, swarm).state);
  const t = uid(s, "tirano"), a = uid(s, "asalto");
  const inp = () => attackInput(s, "disparo", a, s.pieces.filter((p) => p.unit === a), WEAPONS.rifleBolter, t);
  assert.equal(inp().target.models[0].fnp, 5);
  s.pieces.find((p) => p.unit === t)!.damage = 2;
  adaptiveBiology(s);
  assert.equal(inp().target.models[0].fnp, 4);
});

test("Astucia alienígena: hasta 3 unidades en reserva aunque se pase del límite", () => {
  const many: ArmyList = { units: [{ datasheet: "tirano", models: 1 }, { datasheet: "garras", models: 20, reserve: true }, { datasheet: "garras", models: 20, reserve: true }, { datasheet: "escupidores", models: 10, reserve: true }] };
  assert.ok(reserveErrors(many).length > 0);
  many.units[0].enhancement = "astucia";
  assert.deepEqual(reserveErrors(many), []);
});

test("Poder de los ángeles: +1 para herir en combate si ha cargado", () => {
  const bus = game();
  const s = cloneState(bus.state);
  const asl = uid(s, "asalto"), g = uid(s, "garras");
  s.phase = "combate";
  s.turnLog.charges = { [asl]: { target: g, roll: 9, need: 3, success: true } };
  place(s, asl, 0, 1.3); place(s, g, 0, 0);
  s.cp = [5, 5];
  assert.ok(applyStratagem(s, "poderAngeles", asl));
  const inp = attackInput(s, "combate", asl, s.pieces.filter((p) => p.unit === asl), WEAPONS[DATASHEETS.asalto.weapons.find((w) => WEAPONS[w].range === "CC")!], g);
  assert.equal(inp.woundMod, 1);
});

test("partida IA contra IA con mejoras y destacamentos: acaba sin errores", async () => {
  const { aiPlayPhase } = await import("../src/ai/tactics");
  const legion: ArmyList = { units: [{ datasheet: "capitan", models: 1, leads: 1, enhancement: "laureles" }, { datasheet: "asalto", models: 10 }, { datasheet: "portaestandarte", models: 1, leads: 1, enhancement: "estandarte" }, { datasheet: "fuegoPesado", models: 5 }] };
  const swarm: ArmyList = { units: [{ datasheet: "tirano", models: 1, enhancement: "biologia" }, { datasheet: "garras", models: 20 }, { datasheet: "escupidores", models: 10 }, { datasheet: "carnifice", models: 1 }] };
  const bus = game(legion, swarm, 11);
  let n = 0;
  while (!bus.state.gameOver && n++ < 300) aiPlayPhase(bus, "dificil");
  assert.ok(bus.state.gameOver);
});
