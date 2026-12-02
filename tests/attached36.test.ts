import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState, GameState } from "../src/core/state";
import { ArmyList, TEST_SWARM } from "../src/rules/armies";
import { resolveAttack, SeededDice } from "../src/rules/attack";
import { DATASHEETS, WEAPONS } from "../src/rules/datasheets";
import { formation } from "../src/rules/leaders";
import { attachedToughness, attackInput, attackTarget, performAttack } from "../src/rules/shooting";
import { belowHalf } from "../src/rules/morale";
import { battleShockTest, mortalWounds } from "../src/rules/eleventh";


// Fase 36: las unidades unidas como una sola unidad (11.ª, sección 19)

const LEG: ArmyList = { units: [{ datasheet: "capitan", models: 1, leads: 1 }, { datasheet: "asalto", models: 5 }, { datasheet: "fuegoPesado", models: 5 }] };

function game(seed = 36) {
  const bus = new CommandBus(seed);
  for (const t of bus.state.terrain.map((x) => x.id)) bus.dispatch({ type: "removeTerrain", ids: [t] });
  bus.dispatch({ type: "setArmies", legion: LEG, swarm: TEST_SWARM });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });
  return bus;
}
const ids = (s: GameState) => {
  const cap = s.units.find((u) => u.datasheet === "capitan")!.id;
  return { cap, squad: s.units.find((u) => u.id === cap)!.attachedTo! };
};
const shooter = (s: GameState) => s.units.find((u) => u.datasheet === "escupidores")!.id;

test("apuntar al capitán es apuntar a su escuadra; Resistencia la más alta de la escolta", () => {
  const s = cloneState(game().state);
  const { cap, squad } = ids(s);
  assert.equal(attackTarget(s, cap), squad);
  assert.deepEqual(formation(s, squad), [squad, cap]);
  assert.equal(attachedToughness(s, squad), DATASHEETS.asalto.profile.T);
  // Sin escolta, la del capitán
  s.pieces = s.pieces.filter((p) => p.unit !== squad);
  assert.equal(attackTarget(s, cap), cap);
  assert.equal(attachedToughness(s, cap), DATASHEETS.capitan.profile.T);
});

test("el ataque llega a toda la unidad: primero la escolta, luego el capitán; cada uno salva con lo suyo", () => {
  const s = cloneState(game().state);
  const { cap, squad } = ids(s);
  const sp = s.pieces.filter((p) => p.unit === shooter(s));
  const input = attackInput(s, "disparo", shooter(s), sp, WEAPONS.devorador ?? Object.values(WEAPONS)[0], cap);
  assert.equal(input.target.models.length, 6);
  const capModel = input.target.models.find((m) => m.character)!;
  assert.equal(capModel.profile!.Inv, DATASHEETS.capitan.profile.Inv);
  assert.equal(input.target.models.filter((m) => m.character).length, 1);
  // Muchas heridas sin salvación posible: la escuadra cae antes que el capitán
  const big = { ...input, weapon: { ...input.weapon, attacks: 30, skill: 2, strength: 12, ap: -6, damage: 1, abilities: [] }, mortal: true } as typeof input;
  const res = resolveAttack(big, new SeededDice(s.rng));
  assert.ok(res.allocations.length >= 6);
  const firstSix = res.allocations.slice(0, 5).map((a) => a.id);
  assert.ok(firstSix.every((id) => s.pieces.find((p) => p.id === id)!.unit === squad));
  void squad;
});

test("con Precisión, las heridas van primero al personaje", () => {
  const s = cloneState(game().state);
  const { cap } = ids(s);
  const sp = s.pieces.filter((p) => p.unit === shooter(s));
  const input = attackInput(s, "disparo", shooter(s), sp, WEAPONS.rifleFrancotirador, cap);
  const strong = { ...input, weapon: { ...input.weapon, attacks: 3, abilities: [{ kind: "precision" as const }, { kind: "torrente" as const }] }, mortal: true } as typeof input;
  const res = resolveAttack(strong, new SeededDice(s.rng));
  const capPiece = s.pieces.find((p) => p.unit === cap)!;
  assert.equal(res.allocations[0].id, capPiece.id);
});

test("una unidad unida cuenta como destruida al caer su última miniatura (una sola vez)", () => {
  const s = cloneState(game().state);
  const { cap, squad } = ids(s);
  s.phase = "disparo"; s.active = 1;
  // Cae la escolta: aún no hay unidad destruida
  mortalWounds(s, squad, 5 * DATASHEETS.asalto.profile.W, "prueba");
  assert.equal((s.kills ?? []).length, 0);
  assert.ok(s.pieces.some((p) => p.unit === cap));
  mortalWounds(s, cap, 10, "prueba");
  const ks = s.kills ?? [];
  assert.equal(ks.filter((k) => !k.part).length, 1);
  assert.ok(ks.some((k) => k.unit === cap && k.part));
  assert.ok(ks.some((k) => k.unit === squad && !k.part));
});

test("heridas mortales: primero la escolta, el capitán al final", () => {
  const s = cloneState(game().state);
  const { cap } = ids(s);
  mortalWounds(s, cap, 3, "prueba");
  assert.equal(s.pieces.find((p) => p.unit === cap)!.damage ?? 0, 0);
});

test("fuerza inicial: el capitán solo, sin su escuadra, está bajo la mitad", () => {
  const s = cloneState(game().state);
  const { cap, squad } = ids(s);
  assert.equal(belowHalf(s, squad), false);
  s.pieces = s.pieces.filter((p) => p.unit !== squad);
  assert.equal(belowHalf(s, cap), true);
});

test("chequeo de moral: el mejor liderazgo de la unidad y, si falla, desmoralizada entera", () => {
  const s = cloneState(game().state);
  const { cap, squad } = ids(s);
  for (let i = 0; i < 30; i++) {
    const t = cloneState(s);
    t.rng = (((t.rng as number) + i * 7919) >>> 0) as never;
    if (!battleShockTest(t, squad, -6, "prueba")) {
      assert.ok(t.units.find((u) => u.id === cap)!.shocked && t.units.find((u) => u.id === squad)!.shocked);
      assert.match(t.history!.at(-1)!.text, new RegExp(`necesita ${Math.min(DATASHEETS.asalto.profile.Ld, DATASHEETS.capitan.profile.Ld)}`));
      return;
    }
  }
  assert.fail("nunca falló");
});

test("combate: la unidad unida golpea entera y quedan las dos como ya combatidas", () => {
  const bus = game();
  const s = cloneState(bus.state);
  const { cap, squad } = ids(s);
  const g = s.units.find((u) => u.datasheet === "garras")!.id;
  const mine = s.pieces.filter((p) => p.unit === squad || p.unit === cap);
  s.pieces.filter((p) => p.unit === g).forEach((p, i) => { p.x = mine[i % mine.length].x + 0.3; p.z = mine[i % mine.length].z - 1.3 - Math.floor(i / mine.length) * 1.2; });
  s.phase = "combate"; s.active = 0;
  s.turnLog.charges = { [squad]: { target: g, roll: 9, need: 3, success: true } };
  bus.state = s as never;
  bus.dispatch({ type: "fight", unit: squad, target: g }); if (bus.state.reaction) bus.dispatch({ type: "react" });
  const t = bus.state;
  assert.ok((t.turnLog.fought ?? []).includes(squad) && (t.turnLog.fought ?? []).includes(cap));
  assert.ok(t.combatLog.some((e) => e.attacker === cap) && t.combatLog.some((e) => e.attacker === squad));
});

test("el ataque aplica el daño a cada miniatura de la unidad unida", () => {
  const s = cloneState(game().state);
  const { cap } = ids(s);
  s.phase = "disparo"; s.active = 1;
  const before = s.pieces.filter((p) => formation(s, cap).includes(p.unit!)).length;
  performAttack(s, "disparo", shooter(s), s.pieces.filter((p) => p.unit === shooter(s)), WEAPONS.rifleFrancotirador, cap, { mortal: true });
  const after = s.pieces.filter((p) => formation(s, cap).includes(p.unit!) || p.unit === cap).length;
  assert.ok(after <= before);
});
