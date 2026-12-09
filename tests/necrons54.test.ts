import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { BOARD, FACTIONS, GameState, seatOf } from "../src/core/state";
import { DATASHEETS, unitPoints, WEAPONS } from "../src/rules/datasheets";
import { listPoints, TEST_LEGION, TEST_NECRONS, TEST_SWARM, testLists, validateList } from "../src/rules/armies";
import { randomList } from "../src/rules/randomList";
import { randomMap } from "../src/rules/maps";
import { aiPlayPhase } from "../src/ai/tactics";
import { stateHash } from "../src/net/protocol";
import { resolveAttack } from "../src/rules/attack";
import { attackInput } from "../src/rules/shooting";
import { activateReanimation, reanimateUnit } from "../src/rules/necrons54";
import { objectiveStatus } from "../src/rules/missions";
import { unitModels } from "../src/rules/movement";
import { canRide, transportErrors } from "../src/rules/transports";
import { quickPlayers } from "../src/ui/menu";

// Fase 54: los Necrones, la primera facción nueva. Hojas, puntos y armas de la 11.ª (Wahapedia),
// Protocolos de reanimación y las habilidades sencillas de sus unidades.

const NEC_VS_LEGION = (seed = 54, necrons = TEST_NECRONS, legion = TEST_LEGION) => {
  const bus = new CommandBus(seed);
  bus.dispatch({ type: "setArmies", legion, swarm: necrons, players: ["legion", "necrons"] });
  bus.dispatch({ type: "setRulesMode", on: true });
  return bus;
};
const unitOf = (s: GameState, ds: string) => s.units.find((u) => u.datasheet === ds)!;
const dice = (rolls: number[]) => { let i = 0; return { d6: () => rolls[i++ % rolls.length], d3: () => Math.ceil(rolls[i++ % rolls.length] / 2) }; };

test("16 hojas necronas con perfil, puntos y armas conocidas", () => {
  const sheets = Object.values(DATASHEETS).filter((d) => d.faction === "necrons");
  assert.equal(sheets.length, 16);
  for (const d of sheets) {
    for (const w of [...d.weapons, ...(d.options ?? []).flatMap((o) => [o.with].flat())]) assert.ok(WEAPONS[w], `${d.id}: arma ${w}`);
    assert.ok(d.abilities.includes("reanimacion"), `${d.id}: Protocolos de reanimación`);
  }
  // Algunos puntos de la 11.ª
  assert.equal(unitPoints(DATASHEETS.overlord, 1), 90);
  assert.equal(unitPoints(DATASHEETS.guerrerosNecron, 20), 190);
  assert.equal(unitPoints(DATASHEETS.lokhustPesados, 3), 165);
  assert.equal(unitPoints(DATASHEETS.arcaJuicio, 1, 3), 230);
  // Technomancer y Wraiths encarecen desde la 2.ª
  assert.equal(unitPoints(DATASHEETS.tecnomante, 1, 2), 90);
  assert.equal(unitPoints(DATASHEETS.espectros, 3, 2), 115);
  assert.equal(unitPoints(DATASHEETS.skorpekh, 3, 2), 85);
  assert.equal(DATASHEETS.overlord.profile.Sv, 2);
  assert.equal(WEAPONS.canonJuicio.strength, 18);
});

test("la lista de prueba necrona vale a 500 y a 1000 puntos", () => {
  assert.deepEqual(validateList(TEST_NECRONS, "necrons", 500), []);
  assert.ok(listPoints(TEST_NECRONS) <= 500);
  assert.deepEqual(validateList(testLists(1000).necrons, "necrons", 1000), []);
  for (const seed of [1, 2, 3, 4, 5]) assert.deepEqual(validateList(randomList("necrons", seed, 1000), "necrons", 1000), [], `semilla ${seed}`);
});

test("Ghost Ark: solo guerreros necrones y un personaje de infantería", () => {
  assert.ok(canRide(DATASHEETS.guerrerosNecron, DATASHEETS.arcaFantasma));
  assert.ok(canRide(DATASHEETS.overlord, DATASHEETS.arcaFantasma));
  assert.ok(!canRide(DATASHEETS.inmortales, DATASHEETS.arcaFantasma));
  assert.ok(!canRide(DATASHEETS.asalto, DATASHEETS.arcaFantasma));
  assert.ok(!canRide(DATASHEETS.guerrerosNecron, DATASHEETS.transporte));
  const list = { units: [{ datasheet: "overlord" as const, models: 1, leads: 1 }, { datasheet: "guerrerosNecron" as const, models: 10, embark: 2 }, { datasheet: "arcaFantasma" as const, models: 1 }] };
  assert.deepEqual(transportErrors(list), []);
  const bad = { units: [{ datasheet: "inmortales" as const, models: 5, embark: 1 }, { datasheet: "arcaFantasma" as const, models: 1 }] };
  assert.ok(transportErrors(bad).length);
});

test("Necrones contra la Legión: cada uno en su lado, con su prefijo", () => {
  const s = NEC_VS_LEGION().state;
  assert.equal(seatOf(s, "necrons"), 1);
  for (const p of s.pieces) {
    assert.ok(seatOf(s, p.faction) === 0 ? p.z > 0 : p.z < 0);
    assert.ok(p.id.startsWith(FACTIONS[p.faction].prefix), p.id);
  }
});

test("Protocolos de reanimación: curan primero las heridas y luego levantan caídos", () => {
  const s = NEC_VS_LEGION().state;
  const w = unitOf(s, "guerrerosNecron");
  const ms = unitModels(s, w.id);
  // Caen tres guerreros
  const gone = ms.slice(-3).map((p) => p.id);
  s.pieces = s.pieces.filter((p) => !gone.includes(p.id));
  const r = reanimateUnit(s, w.id, 2);
  assert.deepEqual(r, { healed: 0, back: 2 });
  assert.equal(unitModels(s, w.id).length, ms.length - 1);
  // Una miniatura de varias heridas: primero se cura
  const l = unitOf(s, "lokhustPesados");
  const lp = unitModels(s, l.id)[0];
  lp.damage = 3;
  assert.deepEqual(reanimateUnit(s, l.id, 2), { healed: 2, back: 0 });
  assert.equal(lp.damage, 1);
  // Y la activación tira D3 y lo apunta
  lp.damage = 3;
  activateReanimation(s, l.id);
  assert.ok(lp.damage! < 3);
  assert.ok((s.history ?? []).some((h) => /Protocolos de reanimación/.test(h.text)));
});

test("al acabar el mando necrón se reaniman sus unidades", () => {
  const bus = NEC_VS_LEGION(7);
  // Llegar al mando de los Necrones
  for (let g = 0; g < 20 && !(bus.state.phase === "mando" && bus.state.active === 1); g++) bus.dispatch({ type: "nextPhase" });
  const s = bus.state;
  const w = unitOf(s, "guerrerosNecron");
  const gone = unitModels(s, w.id).slice(-4).map((p) => p.id);
  s.pieces = s.pieces.filter((p) => !gone.includes(p.id));
  const before = unitModels(s, w.id).length;
  bus.dispatch({ type: "nextPhase" });
  assert.equal(bus.state.phase, "movimiento");
  assert.ok(unitModels(bus.state, w.id).length > before, "vuelven guerreros");
});

test("Resistencia implacable: el Overlord resta 1 al daño (mínimo 1)", () => {
  const s = NEC_VS_LEGION().state;
  const ov = unitOf(s, "overlord"), leg = unitOf(s, "fuegoPesado");
  const inp = attackInput(s, "disparo", leg.id, unitModels(s, leg.id).slice(0, 1), { ...WEAPONS.canonLaser ?? WEAPONS.flechaTaquion, damage: 3, abilities: [{ kind: "precision" }] }, ov.id);
  const m = inp.target.models.find((x) => x.id === unitModels(s, ov.id)[0].id)!;
  assert.equal(m.dmgReduce, 1);
  // Un ataque de daño 3 con precisión: le quita 2
  const res = resolveAttack({ ...inp, attackers: 1, weapon: { ...inp.weapon, attacks: 1 } }, dice([6, 6, 1, 1]));
  const dealt = res.allocations.find((a) => a.id === m.id);
  assert.equal(dealt?.damage, 2);
});

test("Erradicación implacable: repite los 1 al herir, o todo si el objetivo está en un marcador", () => {
  const s = NEC_VS_LEGION().state;
  const im = unitOf(s, "inmortales"), leg = unitOf(s, "asalto");
  const inp = attackInput(s, "disparo", im.id, unitModels(s, im.id), WEAPONS.blasterGauss, leg.id);
  assert.ok(inp.rerollWoundOnes || inp.rerollWounds);
  // Poniendo al objetivo encima de un marcador
  const o = s.objectives![0];
  for (const p of unitModels(s, leg.id)) { p.x = o.x; p.z = o.z; }
  const inp2 = attackInput(s, "disparo", im.id, unitModels(s, im.id), WEAPONS.blasterGauss, leg.id);
  assert.ok(inp2.rerollWounds);
});

test("Heraldo de la destrucción y Ritos de reanimación al liderar", () => {
  // Los dos son de apoyo: uno por unidad
  const two = { units: [{ datasheet: "plasmante" as const, models: 1, leads: 2 }, { datasheet: "tecnomante" as const, models: 1, leads: 2 }, { datasheet: "inmortales" as const, models: 5 }] };
  assert.ok(validateList(two, "necrons", 500).some((e) => /dos personajes de apoyo/.test(e)));
  const p = NEC_VS_LEGION(5, { units: [{ datasheet: "plasmante" as const, models: 1, leads: 1 }, { datasheet: "inmortales" as const, models: 5 }] }).state;
  const pim = unitOf(p, "inmortales");
  assert.equal(attackInput(p, "disparo", pim.id, unitModels(p, pim.id), WEAPONS.blasterGauss, unitOf(p, "asalto").id).critHitOn, 5);
  const s = NEC_VS_LEGION(5, { units: [{ datasheet: "tecnomante" as const, models: 1, leads: 1 }, { datasheet: "inmortales" as const, models: 5 }] }).state;
  const im = unitOf(s, "inmortales"), leg = unitOf(s, "asalto");
  assert.equal(attackInput(s, "disparo", im.id, unitModels(s, im.id), WEAPONS.blasterGauss, leg.id).critHitOn, undefined);
  const back = attackInput(s, "disparo", leg.id, unitModels(s, leg.id), WEAPONS[DATASHEETS.asalto.weapons[0]], im.id);
  assert.ok(back.target.models.every((m) => m.fnp === 5), "No hay dolor 5+");
});

test("Escudo de dispersión: invulnerable 4+ para los Lychguard que lo llevan", () => {
  const nec = { units: [{ datasheet: "overlord" as const, models: 1, leads: 1 }, { datasheet: "lychguard" as const, models: 5, options: ["escudo"] }] };
  const s = NEC_VS_LEGION(5, nec).state;
  const ly = unitOf(s, "lychguard"), leg = unitOf(s, "asalto");
  assert.ok(unitModels(s, ly.id).every((p) => p.invuln === 4 && p.weapons?.includes("espadaHiperfase")));
  const inp = attackInput(s, "disparo", leg.id, unitModels(s, leg.id), WEAPONS[DATASHEETS.asalto.weapons[0]], ly.id);
  const lm = inp.target.models.filter((m) => unitModels(s, ly.id).some((p) => p.id === m.id));
  assert.ok(lm.every((m) => m.profile?.Inv === 4));
  // Protocolos de guardián: con el Overlord, F > R tiene −1 para herir
  const big = attackInput(s, "disparo", leg.id, unitModels(s, leg.id), { ...WEAPONS[DATASHEETS.asalto.weapons[0]], strength: 8 }, ly.id);
  assert.ok(big.notes.some((n) => /Protocolos de guardián/.test(n)));
  assert.equal(big.woundMod, -1);
});

test("Enjambre chirriante: −1 CO a los enemigos trabados con escarabajos", () => {
  const nec = { units: [{ datasheet: "overlord" as const, models: 1 }, { datasheet: "escarabajos" as const, models: 3 }] };
  const s = NEC_VS_LEGION(5, nec).state;
  const o = s.objectives![0];
  const leg = unitOf(s, "asalto"), sc = unitOf(s, "escarabajos");
  s.pieces = s.pieces.filter((p) => p.faction !== "legion" || p.unit === leg.id);
  const lm = unitModels(s, leg.id);
  lm.forEach((p, i) => { p.x = o.x + (i % 5) * 1.3 - 2.6; p.z = o.z + Math.floor(i / 5) * 1.3; });
  const base = objectiveStatus(s, o).oc[0];
  const sp = unitModels(s, sc.id)[0];
  sp.x = lm[0].x; sp.z = lm[0].z - 1.7;
  for (const p of unitModels(s, sc.id).slice(1)) { p.x = 30; p.z = -20; }
  assert.equal(objectiveStatus(s, o).oc[0], base - lm.length, "cada legionario cuenta 1 en vez de 2");
});

test("partida rápida: el rival elegido y los asientos en el orden de las facciones", () => {
  assert.deepEqual(quickPlayers({ side: "necrons", foe: "auto" }), { players: ["legion", "necrons"], ai: "legion", me: "necrons" });
  assert.deepEqual(quickPlayers({ side: "swarm", foe: "necrons" }).players, ["swarm", "necrons"]);
  assert.deepEqual(quickPlayers({ side: "legion" }).players, ["legion", "swarm"]);
  assert.deepEqual(quickPlayers({ side: "mirar", foe: "necrons" }).players, ["legion", "necrons"]);
  assert.deepEqual(quickPlayers({ side: "swarm", foe: "swarm" }).players, ["legion", "swarm"]);
});

/** Partidas IA contra IA con Necrones contra las otras dos facciones, en los dos asientos. */
test("partidas IA contra IA con Necrones", () => {
  const games: [string, string, number][] = [["legion", "necrons", 3], ["necrons", "swarm", 8], ["swarm", "necrons", 13]];
  for (const [a, b, seed] of games) {
    const bus = new CommandBus(seed);
    bus.dispatch({ type: "setTerrain", pieces: randomMap(seed * 31 + 7) });
    bus.dispatch({ type: "setArmies", legion: randomList(a as never, seed * 2 + 1), swarm: randomList(b as never, seed * 2 + 2), players: [a, b] as never, mission: "tomar" });
    bus.dispatch({ type: "setRulesMode", on: true });
    let g = 0;
    while (!bus.state.gameOver && g++ < 200) {
      if (bus.state.phase === "despliegue") { bus.dispatch({ type: "nextPhase" }); continue; }
      aiPlayPhase(bus, "normal");
      for (const p of bus.state.pieces) assert.ok(Math.abs(p.x) <= BOARD.w / 2 + 1e-6 && Math.abs(p.z) <= BOARD.d / 2 + 1e-6, `${a}/${b}: ${p.id} fuera de la mesa`);
    }
    assert.ok(bus.state.gameOver, `${a}/${b}: no acaba`);
    assert.ok((bus.state.history ?? []).some((h) => /turno de los Necrones/.test(h.text)));
    const h = stateHash(bus.state);
    assert.equal(stateHash(CommandBus.restore(bus.serialize()).state), h);
  }
  void TEST_SWARM;
});
