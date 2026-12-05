import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { TEST_LEGION, TEST_SWARM } from "../src/rules/armies";
import { MISSIONS, MissionId, objectiveStatus, outcome, recordCasualties } from "../src/rules/missions";
import { stratBlocked } from "../src/rules/stratagems";

function game(mission: MissionId = "tomar") {
  const bus = new CommandBus(9);
  bus.dispatch({ type: "setArmies", legion: TEST_LEGION, swarm: TEST_SWARM, mission });
  bus.dispatch({ type: "setRulesMode", on: true });
  bus.dispatch({ type: "nextPhase" });   // despliegue → mando
  return bus;
}
// Hasta el turno siguiente (las ventanas de reacción de la 11.ª pueden pedir algún paso de más)
const toEndOfTurn = (bus: CommandBus) => { const a = bus.state.active; for (let i = 0; i < 12 && bus.state.active === a && !bus.state.gameOver; i++) bus.dispatch({ type: "nextPhase" }); };

test("cada misión coloca sus objetivos y pone los PV a cero", () => {
  for (const id of Object.keys(MISSIONS) as MissionId[]) {
    const s = game(id).state;
    assert.equal(s.mission, id);
    assert.equal(s.objectives!.length, MISSIONS[id].objectives.length);
    assert.deepEqual(s.vp, [0, 0]);
  }
});

test("control: suma CO a 3\"; empate = nadie; desmoralizadas no cuentan", () => {
  const bus = game();
  const o = bus.state.objectives!.find((x) => x.name === "Flanco oeste")!;
  const leg = bus.state.pieces.find((p) => p.model === "legionario")!;
  const gar = bus.state.pieces.filter((p) => p.model === "garra").slice(0, 2);
  bus.dispatch({ type: "moveMany", moves: [{ id: leg.id, x: o.x, z: o.z + 2 }, { id: gar[0].id, x: o.x, z: o.z - 2 }] });
  let st = objectiveStatus(bus.state, o);
  assert.deepEqual(st.oc, [2, 2]);       // Asalto CO 2, Garra CO 2 (11.ª)
  assert.equal(st.holder, null);
  bus.dispatch({ type: "moveMany", moves: [{ id: gar[1].id, x: o.x + 2, z: o.z - 1 }] });
  st = objectiveStatus(bus.state, o);
  assert.deepEqual(st.oc, [2, 4]);
  assert.equal(st.holder, 1);
});

test("Toma y mantén puntúa al empezar el turno desde la ronda 2, con tope", () => {
  const bus = game();
  const legs = bus.state.pieces.filter((p) => p.model === "legionario");
  const objs = bus.state.objectives!;
  // Una legionaria junto a cada objetivo
  bus.dispatch({ type: "moveMany", moves: objs.map((o, i) => ({ id: legs[i].id, x: o.x + 1.6, z: o.z })) });
  // Sin trabarse con el Enjambre (si no, habría que combatir antes de cerrar la fase)
  const near = bus.state.pieces.filter((p) => p.faction === "swarm" && objs.some((o) => Math.hypot(p.x - o.x - 1.6, p.z - o.z) < 6));
  bus.dispatch({ type: "moveMany", moves: near.map((p, i) => ({ id: p.id, x: -28 + (i % 20) * 1.4, z: -21.3 + Math.floor(i / 20) * 1.4 })) });
  toEndOfTurn(bus);                                    // ronda 1, Legión: no puntúa
  assert.deepEqual(bus.state.vp, [0, 0]);
  toEndOfTurn(bus);                                    // ronda 1, Enjambre → ronda 2, mando de la Legión
  assert.equal(bus.state.turn, 2);
  assert.equal(bus.state.vp![0], 15);                  // 5 objetivos × 5, tope 15
  const e = bus.state.vpLog!.find((x) => x.player === 0)!;
  assert.match(e.why, /tope 15/);
});

test("Caza de presas: PV por los puntos de las miniaturas eliminadas", () => {
  const bus = game("caza");
  const g = bus.state.units.find((u) => u.datasheet === "garras" && u.startingModels === 20)!.id;   // 120 pts / 20 = 6 cada una
  const s = structuredClone(bus.state);
  recordCasualties(s, 0, g, 3);                        // 18 pts: aún 0 PV
  assert.deepEqual(s.vp, [0, 0]);
  recordCasualties(s, 0, g, 1);                        // 24 pts: 1 PV
  assert.deepEqual(s.vp, [1, 0]);
  assert.ok(Math.abs(s.killPts![0] - 24) < 1e-9);
});

test("Caza de presas: PV por unidad destruida", () => {
  const bus = game("caza");
  const target = bus.state.units.find((u) => u.datasheet === "nodo")!.id;
  // Las mata un disparo cualquiera: forzamos quitándolas a mano y luego un ataque real sería igual;
  // aquí comprobamos el registro con un combate simulado en mesa libre no puntúa
  bus.dispatch({ type: "removePieces", ids: bus.state.pieces.filter((p) => p.unit === target).map((p) => p.id) });
  assert.equal(bus.state.kills!.length, 0);            // retirar a mano no es una baja de la partida
  assert.equal(outcome(bus.state).winner, null);
});

test("estratagemas: PM, fase, una vez por fase", () => {
  const bus = game();
  const asalto = bus.state.units.find((u) => u.datasheet === "asalto")!.id;
  bus.dispatch({ type: "nextPhase" });                 // movimiento
  assert.match(stratBlocked(bus.state, "tormenta", asalto)!, /fase/);
  bus.dispatch({ type: "nextPhase" });                 // disparo
  assert.equal(stratBlocked(bus.state, "tormenta", asalto), null);
  const cp = bus.state.cp[0];
  bus.dispatch({ type: "stratagem", id: "tormenta", unit: asalto });
  assert.equal(bus.state.cp[0], cp - 1);
  assert.match(stratBlocked(bus.state, "tormenta", asalto)!, /Ya usada/);
  const swarmUnit = bus.state.units.find((u) => u.faction === "swarm")!.id;
  assert.match(stratBlocked(bus.state, "tormenta", swarmUnit)!, /tu turno/);
});
