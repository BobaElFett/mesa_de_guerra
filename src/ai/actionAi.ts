import type { CommandBus } from "../core/commands";
import { GameState, factionAt, seatOf } from "../core/state";
import { ActionChoice, actionBlocked, actionChoices, ActionId, unitsInArea } from "../rules/operations";
import { controller, objectiveStatus } from "../rules/missions";
import { primaryAction } from "../rules/primaries";

// IA de las acciones de la 11.ª: en la fase de disparo, antes de disparar, decide qué unidades
// dejan de disparar para hacer la acción de su misión primaria. Compara los PV que daría la acción
// (×10, en la escala de valor de los disparos) con lo que valen los disparos de esa unidad.

/** PV aproximados que da completar una vez la acción. */
const ACTION_VP: Record<ActionId, number> = {
  trampa: 3, senuelo: 3, barridoSensores: 3, triangular: 4, vigilar: 4, extraer: 7,
  asegurarActivo: 4, mantenerControl: 2, vanguardia: 4, sabotaje: 4,
};

/** ¿Saldrá bien? Para las que piden controlar el objetivo al acabar el turno: hoy, ¿somos más? */
function likely(s: GameState, p: 0 | 1, id: ActionId, c: ActionChoice): number {
  if (id === "vigilar" || id === "trampa") return 1;
  if (id === "vanguardia") return c.area && !unitsInArea(s, c.area, factionAt(s, 1 - p)).length ? 0.85 : 0.2;
  const o = (s.objectives ?? []).find((x) => x.id === c.objective);
  if (!o) return 0;
  const st = objectiveStatus(s, o);
  if (st.oc[p] > st.oc[1 - p]) return 0.85;
  if (controller(s, o) === p && st.oc[p] >= st.oc[1 - p]) return 0.6;
  return 0.15;
}

/**
 * Empieza una acción si compensa (una por llamada). `shotValue` da lo que vale disparar con esa unidad.
 * Devuelve el texto de lo hecho, o null.
 */
export function aiAction(bus: CommandBus, shotValue: (unitId: string) => number): string | null {
  const s = bus.state;
  const p = s.active;
  const id = primaryAction(s, p);
  if (!id || s.phase !== "disparo") return null;
  let best: { unit: string; c: ActionChoice; net: number } | null = null;
  for (const u of s.units.filter((x) => x.faction === factionAt(s, p) && !x.attachedTo)) {
    if (actionBlocked(s, u.id, id)) continue;
    const shots = shotValue(u.id);
    for (const c of actionChoices(s, u.id, id)) {
      const net = ACTION_VP[id] * 10 * likely(s, p, id, c) - shots;
      if (net > 5 && (!best || net > best.net)) best = { unit: u.id, c, net };
    }
  }
  if (!best) return null;
  bus.dispatch({ type: "startAction", unit: best.unit, action: id, objective: best.c.objective, area: best.c.area, target: best.c.target });
  return `${best.c.label}`;
}
