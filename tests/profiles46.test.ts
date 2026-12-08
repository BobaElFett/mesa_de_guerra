import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { TEST_LEGION, TEST_SWARM } from "../src/rules/armies";
import { DATASHEETS, meleeWeaponIds, optionErrors, withProfiles, WEAPONS } from "../src/rules/datasheets";
import { resolveAttack } from "../src/rules/attack";
import { shootingOptions, shootSteps } from "../src/rules/shooting";

// Fase 46: armas con varios perfiles, Explosiva X, Un solo uso, Cazador y Letal condicionado (11.ª)

const uid = (s: GameState, ds: string, n = 0) => s.units.filter((u) => u.datasheet === ds)[n].id;
const place = (s: GameState, id: string, x: number, z: number) =>
  s.pieces.filter((p) => p.unit === id).forEach((p, i) => { p.x = x + (i % 5) * 1.3; p.z = z + Math.floor(i / 5) * 1.3; });
const away = (s: GameState, keep: string[]) => s.pieces.forEach((p, i) => { if (!keep.includes(p.unit!)) { p.x = -28 + (i % 40) * 1.4; p.z = p.faction === "legion" ? 21 : -21; } });

/** Fase de disparo de la Legión con la escuadra de asalto a 15" de unas garras, sin escenografía. */
function shooting() {
  const bus = new CommandBus(46);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });
  while (!(bus.state.active === 0 && bus.state.phase === "disparo")) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  const s = cloneState(bus.state);
  const asl = uid(s, "asalto"), g = uid(s, "garras");
  const chars = s.units.filter((u) => u.attachedTo === asl || u.attachedTo === g).map((u) => u.id);
  away(s, [asl, g, ...chars]);
  place(s, asl, 0, 8); place(s, g, 0, -8);
  chars.forEach((c, i) => place(s, c, -20 + i * 3, i % 2 ? 18 : -18));
  bus.state = s as never;
  return { bus, asl, g };
}

test("cada arma lleva sus perfiles: la pistola de plasma tiene estándar y sobrecarga", () => {
  assert.deepEqual(withProfiles(["pistolaPlasma"]), ["pistolaPlasma", "pistolaPlasmaSobre"]);
  assert.deepEqual(withProfiles(["rifleBolter", "pistolaBolter"]), ["rifleBolter", "rifleBolterFijo", "pistolaBolter"]);
  const sc = WEAPONS.pistolaPlasmaSobre;
  assert.equal(sc.strength, 8); assert.equal(sc.ap, -3); assert.equal(sc.damage, 2);
  assert.ok(sc.abilities.some((a) => a.kind === "peligrosa"));
});

test("se dispara con un perfil del rifle bólter y el otro queda gastado", () => {
  const { bus, asl, g } = shooting();
  const o = shootingOptions(bus.state, asl);
  const ids = o.weapons.map((w) => w.weapon.id);
  assert.ok(ids.includes("rifleBolter") && ids.includes("rifleBolterFijo"));
  // Con los dos marcados, solo dispara el primero
  const steps = shootSteps(bus.state, asl, g, ["rifleBolterFijo", "rifleBolter"]);
  assert.deepEqual(steps.map((x) => x.weapon.id), ["rifleBolterFijo"]);
  bus.dispatch({ type: "shoot", unit: asl, weapon: "rifleBolterFijo", target: g });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  assert.deepEqual(bus.state.turnLog.shot?.[asl], ["rifleBolterFijo"]);
  const after = shootingOptions(bus.state, asl).weapons.find((w) => w.weapon.id === "rifleBolter")!;
  assert.ok(after.fired && /otro perfil/.test(after.blocked ?? ""));
});

test("Explosiva X: el lanzallamas pesado (Explosiva 2) suma 2 dados por cada 5 miniaturas", () => {
  const models = Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, woundsLeft: 1 }));
  const r = resolveAttack({ weapon: WEAPONS.lanzallamasPesado, attackers: 1, target: { profile: DATASHEETS.garras.profile, models, type: "infanteria" } }, { d6: () => 4 });
  assert.equal(r.attacks, 3 + 2 * 2);
  const r1 = resolveAttack({ weapon: WEAPONS.lanzagranadas, attackers: 1, target: { profile: DATASHEETS.garras.profile, models, type: "infanteria" } }, { d6: () => 4 });
  assert.equal(r1.attacks, 4 + 2);
});

test("Letal condicionado: la carabina instigadora no hiere sola a vehículos", () => {
  const six = { d6: () => 6 };
  const inf = resolveAttack({ weapon: WEAPONS.carabinaInstigadora, attackers: 1, target: { profile: DATASHEETS.asalto.profile, models: [{ id: "a", woundsLeft: 2 }], type: "infanteria" } }, six);
  const veh = resolveAttack({ weapon: WEAPONS.carabinaInstigadora, attackers: 1, target: { profile: DATASHEETS.transporte.profile, models: [{ id: "a", woundsLeft: 10 }], type: "vehiculo" } }, six);
  assert.ok(inf.autoWounds > 0);
  assert.equal(veh.autoWounds, 0);
});

test("Cazador: el puño sierra usa su perfil de cazador solo contra vehículos y monstruos", () => {
  const ds = DATASHEETS.exterminadores, p = { weapons: ["bolterTormenta", "punoSierra"] };
  assert.deepEqual(meleeWeaponIds(ds, p, DATASHEETS.carnifice), ["punoSierraCaza"]);
  assert.deepEqual(meleeWeaponIds(ds, p, DATASHEETS.garras), ["punoSierra"]);
  assert.deepEqual(meleeWeaponIds(ds, p), ["punoSierra"]);
});

test("Un solo uso: el misil cazador-asesino solo se dispara una vez por batalla", () => {
  const { bus, g } = shooting();
  const s = cloneState(bus.state);
  const pred = uid(s, "asalto", 1);   // cualquier unidad que lleve el misil
  for (const p of s.pieces.filter((x) => x.unit === pred)) { p.weapons = ["misilCazador"]; p.x = 10 + (p.leader ? 0 : 1.3 * (s.pieces.indexOf(p) % 5)); p.z = 10; }
  bus.state = s as never;
  const ok = shootingOptions(bus.state, pred).weapons.find((w) => w.weapon.id === "misilCazador")!;
  assert.ok(!ok.blocked, ok.blocked);
  bus.dispatch({ type: "shoot", unit: pred, weapon: "misilCazador", target: g });
  while (bus.state.reaction) bus.dispatch({ type: "react" });
  assert.ok(bus.state.units.find((u) => u.id === pred)!.spent?.includes("misilCazador"));
  // Al turno siguiente sigue gastado
  const t = cloneState(bus.state);
  t.turnLog.shot = {};
  bus.state = t as never;
  const again = shootingOptions(bus.state, pred).weapons.find((w) => w.weapon.id === "misilCazador")!;
  assert.match(again.blocked ?? "", /solo uso/);
});

test("equipo: cupo de una arma pesada cada 5 exterminadores y opciones que se excluyen", () => {
  const ds = DATASHEETS.exterminadores;
  assert.deepEqual(optionErrors(ds, ["asalto"], 5), []);
  assert.equal(optionErrors(ds, ["asalto", "ciclon"], 5).length, 1);
  assert.deepEqual(optionErrors(ds, ["asalto", "ciclon2"], 10), []);
  assert.equal(optionErrors(DATASHEETS.andador, ["llamas", "misiles"]).length, 1);
  assert.equal(optionErrors(DATASHEETS.escupidores, ["esquirlas", "aguja"], 10).length, 1);
  assert.deepEqual(optionErrors(DATASHEETS.escupidores, ["esquirlas", "aguja"], 20), []);
});
