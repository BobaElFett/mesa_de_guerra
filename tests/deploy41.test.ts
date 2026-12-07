import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { cloneState } from "../src/core/state";
import { TEST_LEGION, TEST_SWARM } from "../src/rules/armies";
import { deployUnitBlocked, pendingDeploy, pieceBand } from "../src/rules/deployment";
import { aiDeployNext } from "../src/ai/deploy";
import { formation, formationModels } from "../src/rules/leaders";

// Fase 41: despliegue alterno (11.ª, pasos 5 y 8): atacante por tirada, coloca primero el defensor,
// una unidad cada vez; la batalla no empieza hasta que estén todas

function game(seed: number, alt = true) {
  const bus = new CommandBus(seed);
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_SWARM, firstTurn: "tirada", ...(alt ? { deployment: "alterno" as const } : {}) });
  bus.dispatch({ type: "setRulesMode", on: true });
  if (bus.state.roleChoice !== undefined) bus.dispatch({ type: "chooseRole", attack: true });
  return bus;
}
const roots = (bus: CommandBus, f: "legion" | "swarm") => bus.state.units.filter((u) => u.faction === f && !u.reserve && formation(bus.state, u.id)[0] === u.id).map((u) => u.id);

test("sin despliegue alterno, todo como antes", () => {
  const bus = game(1, false);
  assert.equal(bus.state.deploy, undefined);
  bus.dispatch({ type: "nextPhase" });
  assert.equal(bus.state.phase, "mando");
});

test("tirada de atacante: empieza a colocar el defensor; las dos posibilidades salen", () => {
  const seen = new Set<number>();
  for (let seed = 1; seed <= 20; seed++) {
    const s = game(seed).state;
    assert.ok(s.defender === 0 || s.defender === 1);
    assert.equal(s.deploy!.next, s.defender);
    assert.ok((s.history ?? []).some((h) => /Tirada de atacante/.test(h.text)));
    assert.ok((s.history ?? []).some((h) => /elige atacar/.test(h.text)));
    seen.add(s.defender!);
  }
  assert.deepEqual([...seen].sort(), [0, 1]);
});

test("se alterna una unidad cada uno; quien se queda sin unidades deja seguir al otro; luego empieza la batalla", () => {
  const bus = game(3);
  const total = roots(bus, "legion").length + roots(bus, "swarm").length;
  const order: number[] = [];
  for (let g = 0; g < 40 && bus.state.deploy!.next !== null; g++) {
    const p = bus.state.deploy!.next!;
    bus.dispatch({ type: "nextPhase" });
    assert.equal(bus.state.phase, "despliegue", "no empieza sin acabar el despliegue");
    order.push(p);
    bus.dispatch({ type: "deployUnit", unit: pendingDeploy(bus.state, p)[0] });
  }
  assert.equal(order.length, total);
  const nL = roots(bus, "legion").length, nS = roots(bus, "swarm").length;
  const alternated = Math.min(nL, nS) * 2;
  for (let i = 1; i < alternated; i++) assert.notEqual(order[i], order[i - 1], `alterna en ${i}: ${order.join("")}`);
  assert.equal(order[0], bus.state.defender);
  assert.equal(new Set(order.slice(alternated)).size <= 1, true, "al final, solo el que tiene más");
  bus.dispatch({ type: "nextPhase" });
  assert.equal(bus.state.phase, "mando");
  assert.equal(bus.state.deploy, undefined);
});

test("no se puede confirmar una unidad del otro, una ya colocada ni una fuera de su zona", () => {
  const bus = game(5);
  const p = bus.state.deploy!.next!;
  const other = pendingDeploy(bus.state, (1 - p) as 0 | 1)[0];
  const before = bus.state;
  bus.dispatch({ type: "deployUnit", unit: other });
  assert.deepEqual(bus.state.deploy, before.deploy, "la del rival no");
  const mine = pendingDeploy(bus.state, p)[0];
  const s = cloneState(bus.state);
  const m = formationModels(s, mine)[0];
  m.z = 0;                                    // al centro de la mesa
  bus.state = s as never;
  assert.match(deployUnitBlocked(bus.state, mine) ?? "", /fuera de su zona/);
  const s2 = cloneState(bus.state);
  formationModels(s2, mine)[0].z = pieceBand(s2, m)[0] + 0.5;
  bus.state = s2 as never;
  bus.dispatch({ type: "deployUnit", unit: mine });
  assert.ok(bus.state.deploy!.done.includes(mine));
  assert.match(deployUnitBlocked(bus.state, mine) ?? "", /ya está desplegada/);
});

test("un personaje unido se coloca con su escuadra, en un solo paso", () => {
  const bus = game(7);
  const lead = bus.state.units.find((u) => u.attachedTo)!;
  const root = formation(bus.state, lead.id)[0];
  assert.notEqual(root, lead.id);
  const pending = [...pendingDeploy(bus.state, 0), ...pendingDeploy(bus.state, 1)];
  assert.ok(pending.includes(root) && !pending.includes(lead.id));
});

test("la IA despliega una a una; todas dentro de su zona", () => {
  const bus = game(9);
  for (let g = 0; g < 40 && bus.state.deploy!.next !== null; g++) {
    const f = bus.state.deploy!.next === 0 ? "legion" : "swarm";
    const n = aiDeployNext(bus.state, f)!;
    assert.ok(n && formation(bus.state, n.unit)[0] === n.unit);
    bus.dispatch({ type: "moveMany", moves: n.moves });
    bus.dispatch({ type: "deployUnit", unit: n.unit });
    assert.ok(bus.state.deploy!.done.includes(n.unit), "colocada");
  }
  assert.equal(bus.state.deploy!.next, null);
  for (const p of bus.state.pieces.filter((x) => x.unit)) {
    const [lo, hi] = pieceBand(bus.state, p);
    assert.ok(p.z >= lo - 0.01 && p.z <= hi + 0.01, `${p.id} en su zona`);
  }
});

test("quien gana la tirada elige: atacar (despliega segundo) o defender (despliega primero)", () => {
  for (const attack of [true, false]) {
    const bus = new CommandBus(11);
    bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_SWARM, deployment: "alterno" });
    bus.dispatch({ type: "setRulesMode", on: true });
    const w = bus.state.roleChoice!;
    assert.ok(w === 0 || w === 1);
    assert.equal(bus.state.defender, undefined);
    // Hasta elegir, ni se despliega ni empieza la batalla
    bus.dispatch({ type: "deployUnit", unit: pendingDeploy(bus.state, w).length ? bus.state.units[0].id : "x" });
    assert.deepEqual(bus.state.deploy!.done, []);
    bus.dispatch({ type: "nextPhase" });
    assert.equal(bus.state.phase, "despliegue");
    bus.dispatch({ type: "chooseRole", attack });
    assert.equal(bus.state.roleChoice, undefined);
    assert.equal(bus.state.defender, attack ? 1 - w : w);
    assert.equal(bus.state.deploy!.next, bus.state.defender);
  }
});

test("en una misión asimétrica no hay elección: atacante y defensor los fija la misión", () => {
  const bus = new CommandBus(4);
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_SWARM, mission: "asalto", deployment: "alterno" });
  assert.equal(bus.state.roleChoice, undefined);
  assert.ok(bus.state.defender === 0 || bus.state.defender === 1);
  assert.equal(bus.state.deploy!.next, bus.state.defender);
});
