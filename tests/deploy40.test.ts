import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandBus } from "../src/core/commands";
import { BOARD, DEPLOY_DEPTH } from "../src/core/state";
import { randomList } from "../src/rules/randomList";
import { randomMap } from "../src/rules/maps";
import { aiDeploy, exposure } from "../src/ai/deploy";
import { roleOf } from "../src/ai/tactics";
import { formation, formationModels } from "../src/rules/leaders";

// Fase 40: la IA despliega fuera de la vista de la zona rival (aún no se sabe quién empieza)

const probesFor = (sign: number) => [-24, -12, 0, 12, 24].flatMap((x) => [0, 4].map((dz) => ({ x, z: -sign * (BOARD.d / 2 - DEPLOY_DEPTH + dz), r: 0.6 })));

function blockExposure(bus: CommandBus, unitId: string, sign: number) {
  const ms = formationModels(bus.state, unitId);
  const xs = ms.map((p) => p.x), zs = ms.map((p) => p.z);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  return exposure(bus.state, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0 + 1, z1 - z0 + 1, probesFor(sign));
}

test("las de choque del Enjambre despliegan más tapadas que en la línea delantera a la vista", () => {
  let hidden = 0, open = 0, n = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const bus = new CommandBus(seed);
    bus.dispatch({ type: "setTerrain", pieces: randomMap(seed * 13) });
    bus.dispatch({ type: "setArmies", legion: randomList("legion", seed * 7 + 1), swarm: randomList("swarm", seed * 7 + 2) });
    bus.dispatch({ type: "setRulesMode", on: true });
    bus.dispatch({ type: "moveMany", moves: aiDeploy(bus.state, "swarm") });
    for (const u of bus.state.units.filter((u) => u.faction === "swarm" && formation(bus.state, u.id)[0] === u.id && !u.reserve)) {
      if (roleOf(bus.state, u.id) !== "melee" || !bus.state.pieces.some((p) => p.unit === u.id)) continue;
      hidden += blockExposure(bus, u.id, -1);
      // Lo que habría en la línea delantera, de media a lo ancho
      open += [-20, -10, 0, 10, 20].reduce((t, x) => t + exposure(bus.state, x, -(BOARD.d / 2 - DEPLOY_DEPTH) - 2, 10, 4, probesFor(-1)), 0) / 5;
      n++;
    }
  }
  assert.ok(n > 10, `unidades: ${n}`);
  assert.ok(hidden / n < 0.7 * (open / n), `tapadas ${(hidden / n).toFixed(2)} contra ${(open / n).toFixed(2)} a la vista`);
});

test("el despliegue es el mismo con la misma mesa (determinista)", () => {
  const run = () => {
    const bus = new CommandBus(5);
    bus.dispatch({ type: "setTerrain", pieces: randomMap(65) });
    bus.dispatch({ type: "setArmies", legion: randomList("legion", 36), swarm: randomList("swarm", 37) });
    return [aiDeploy(bus.state, "legion"), aiDeploy(bus.state, "swarm")];
  };
  assert.deepEqual(run(), run());
});
