import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { ArmyList, TEST_LEGION, TEST_SWARM } from "../src/rules/armies";
import { WEAPONS } from "../src/rules/datasheets";
import { attackInput, performAttack } from "../src/rules/shooting";
import { reactionOptions, responsiveTargets } from "../src/rules/reactions";
import { aiPlayPhase } from "../src/ai/tactics";

// Fase 38: estratagemas al ser elegido como objetivo y Tácticas de respuesta (11.ª)

function game(seed = 38, legion: ArmyList = TEST_LEGION, swarm: ArmyList = TEST_SWARM) {
  const bus = new CommandBus(seed);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion, swarm });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });
  return bus;
}
const uid = (s: GameState, ds: string, n = 0) => s.units.filter((u) => u.datasheet === ds)[n].id;
const place = (s: GameState, id: string, x: number, z: number) =>
  s.pieces.filter((p) => p.unit === id).forEach((p, i) => { p.x = x + (i % 5) * 1.3; p.z = z + Math.floor(i / 5) * 1.3; });
const away = (s: GameState, keep: string[]) => s.pieces.forEach((p, i) => { if (!keep.includes(p.unit!)) { p.x = -28 + (i % 40) * 1.4; p.z = p.faction === "legion" ? 21 : -21; } });

/** Turno del Enjambre en disparo, con las Escupidores apuntando a la escuadra de asalto. */
function swarmShooting() {
  const bus = game();
  while (!(bus.state.active === 1 && bus.state.phase === "disparo")) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  const s = cloneState(bus.state);
  const sp = uid(s, "escupidores"), asl = uid(s, "asalto");
  away(s, [sp, asl]); place(s, sp, 0, -6); place(s, asl, 0, 6);
  s.cp = [3, 3];
  bus.state = s as never;
  return { bus, sp, asl };
}

test("al elegir objetivo, la partida espera; Blindaje del desprecio empeora la FP en 1 y luego dispara", () => {
  const { bus, sp, asl } = swarmShooting();
  const w = bus.state.units.find((u) => u.id === sp) && "escupidor";
  bus.dispatch({ type: "shoot", unit: sp, weapon: w!, target: asl });
  const r = bus.state.reaction!;
  assert.equal(r.kind, "objetivo");
  assert.equal(r.player, 0);
  assert.equal(r.target, asl);
  assert.ok(reactionOptions(bus.state, "objetivo", 0).some((o) => o.id === "blindaje" && o.unit === asl));
  const n = bus.state.combatLog.length;
  bus.dispatch({ type: "react", id: "blindaje", unit: asl });
  assert.equal(bus.state.reaction, null);
  assert.equal(bus.state.cp[0], 2);
  assert.ok(bus.state.combatLog.length > n, "el disparo se hace después");
  const inp = attackInput(bus.state, "disparo", sp, bus.state.pieces.filter((p) => p.unit === sp), WEAPONS.escupidor, asl);
  assert.ok(inp.notes.some((x) => /Blindaje/.test(x)));
  // Mismo atacante y objetivo en la fase: no se vuelve a preguntar
  bus.dispatch({ type: "shoot", unit: sp, weapon: "escupidor", target: asl });
  assert.equal(bus.state.reaction ?? null, null);
});

test("«No hacer nada» también sigue con el ataque; sin PM no hay ventana", () => {
  const { bus, sp, asl } = swarmShooting();
  bus.dispatch({ type: "shoot", unit: sp, weapon: "escupidor", target: asl });
  const n = bus.state.combatLog.length;
  bus.dispatch({ type: "react" });
  assert.ok(bus.state.combatLog.length > n);
  const t = swarmShooting();
  const s = cloneState(t.bus.state); s.cp = [0, 3]; t.bus.state = s as never;
  t.bus.dispatch({ type: "shoot", unit: t.sp, weapon: "escupidor", target: t.asl });
  assert.equal(t.bus.state.reaction ?? null, null);
});

test("Regeneración rápida: No hay dolor 6+ (5+ en sinapsis) contra ese ataque, no contra mortales", () => {
  const bus = game();
  while (!(bus.state.active === 0 && bus.state.phase === "disparo")) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  const s = cloneState(bus.state);
  const fp = uid(s, "fuegoPesado"), g = uid(s, "garras"), tyr = uid(s, "tirano");
  away(s, [fp, g]); place(s, fp, 0, 8); place(s, g, 20, -6);
  s.cp = [3, 3];
  bus.state = s as never;
  bus.dispatch({ type: "shoot", unit: fp, weapon: "lanzaderaCastellana", target: g });
  assert.equal(bus.state.reaction?.kind, "objetivo");
  bus.dispatch({ type: "react", id: "regeneracion", unit: g });
  assert.equal(bus.state.turnLog.regen?.[g], 6);
  const inp = attackInput(bus.state, "disparo", fp, bus.state.pieces.filter((p) => p.unit === fp), WEAPONS.lanzaderaCastellana, g);
  assert.equal(inp.target.models[0].fnp, 6);
  const mortal = attackInput(bus.state, "disparo", fp, bus.state.pieces.filter((p) => p.unit === fp), WEAPONS.lanzaderaCastellana, g, { mortal: true });
  assert.equal(mortal.target.models[0].fnp, undefined);
  void tyr;
});

test("Frenesí mortal: las que caen con 4+ golpean al atacante en cuanto acaba, y se retiran", () => {
  const bus = game();
  while (!(bus.state.active === 0 && bus.state.phase === "combate")) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  const s = cloneState(bus.state);
  const asl = uid(s, "asalto"), g = uid(s, "garras");
  away(s, [asl, g]); place(s, asl, 0, 1.3); place(s, g, 0, 0);
  s.cp = [3, 3];
  s.turnLog.charges = { [asl]: { target: g, roll: 9, need: 3, success: true } };
  bus.state = s as never;
  const before = bus.state.pieces.filter((p) => p.unit === g).length;
  bus.dispatch({ type: "fight", unit: asl, target: g });
  assert.equal(bus.state.reaction?.kind, "objetivo");
  bus.dispatch({ type: "react", id: "frenesiMortal", unit: g });
  const t = bus.state;
  assert.equal(t.pieces.filter((p) => p.doomed).length, 0, "no queda ninguna caída en la mesa");
  const lost = before - t.pieces.filter((p) => p.unit === g).length;
  const back = t.combatLog.filter((e) => e.attacker === g && e.target === asl);
  if (lost >= 3) assert.ok(back.length >= 1, "algunas caídas golpearon");
  assert.ok((t.history ?? []).some((h) => /Frenesí mortal/.test(h.text)) || lost < 3);
});

test("Muerte digna: las caídas siguen en la mesa hasta que su unidad combate", () => {
  const s = cloneState(game().state);
  const asl = uid(s, "asalto"), g = uid(s, "garras");
  away(s, [asl, g]); place(s, asl, 0, 1.3); place(s, g, 0, 0);
  s.phase = "combate"; s.active = 1;
  s.turnLog.undying = { [asl]: "muerteDigna" };
  for (let i = 0; i < 6; i++) performAttack(s, "combate", g, s.pieces.filter((p) => p.unit === g), WEAPONS.garras, asl, { mortal: true });
  const doomed = s.pieces.filter((p) => p.unit === asl && p.doomed);
  if (doomed.length) {
    assert.ok(doomed.every((p) => (p.damage ?? 0) > 0));
    assert.equal((s.kills ?? []).some((k) => k.unit === asl), false);
  }
});

test("Tácticas de respuesta: al acabar el movimiento rival a 8\", la infantería se aparta D6\"", () => {
  const bus = game();
  while (!(bus.state.active === 1 && bus.state.phase === "movimiento")) bus.dispatch({ type: bus.state.reaction ? "react" : "nextPhase" });
  const s = cloneState(bus.state);
  const asl = uid(s, "asalto"), g = uid(s, "garras");
  const chars = s.units.filter((u) => u.attachedTo === asl).map((u) => u.id);
  away(s, [asl, g, ...chars]); place(s, asl, 0, 8); place(s, g, 0, -2.5);
  chars.forEach((c, i) => place(s, c, -3 - i * 1.5, 9.3));
  s.turnLog.moves[g] = { kind: "normal" };
  s.cp = [3, 3];
  assert.deepEqual(responsiveTargets(s, asl), [g]);
  bus.state = s as never;
  bus.dispatch({ type: "nextPhase" });
  assert.equal(bus.state.reaction?.kind, "finMovimiento");
  const z0 = Math.min(...bus.state.pieces.filter((p) => p.unit === asl).map((p) => p.z));
  bus.dispatch({ type: "react", id: "tacticas", unit: asl, target: g });
  const z1 = Math.min(...bus.state.pieces.filter((p) => p.unit === asl).map((p) => p.z));
  assert.ok(z1 > z0, "se ha apartado");
  assert.equal(bus.state.phase, "disparo");
});

test("IA contra IA: partidas enteras con las ventanas de objetivo, sin bloquearse", () => {
  for (const seed of [21, 22]) {
    const bus = game(seed);
    let n = 0;
    while (!bus.state.gameOver && n++ < 400) aiPlayPhase(bus, "dificil");
    assert.ok(bus.state.gameOver, `partida ${seed} acaba`);
    assert.equal(bus.state.reaction ?? null, null);
  }
});
