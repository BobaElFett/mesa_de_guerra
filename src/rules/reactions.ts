import { note } from "./history";
import { GameState, factionAt, seatOf } from "../core/state";
import { applyCharge } from "./melee";
import { applyStratagem, STRATAGEMS, StratId, stratBlocked, snapTargets, heroicTargets, ReactionKind } from "./stratagems";
import type { Command } from "../core/commands";
import { unitModels } from "./movement";
import { formation } from "./leaders";
import { disc, gap } from "./geometry";

// Ventanas de reacción (11.ª, fase 32): en ciertos momentos del turno del rival, el jugador que no
// juega puede usar una estratagema: Fuego defensivo al acabar el movimiento, Cortina de humo al
// empezar el disparo e Intervención heroica al acabar la carga. La partida espera a que decida.

/** Qué estratagemas se usan en cada ventana. */
export const WINDOW_STRATS: Record<ReactionKind, StratId[]> = {
  finMovimiento: ["fuegoDefensivo", "tacticas", "llegadaRapida"],
  inicioDisparo: ["humo"],
  finCarga: ["intervencion"],
  objetivo: ["blindaje", "muerteDigna", "regeneracion", "frenesiMortal"],
};

export const WINDOW_NAME: Record<ReactionKind, string> = {
  finMovimiento: "El rival ha acabado de mover",
  inicioDisparo: "El rival va a disparar",
  finCarga: "El rival ha acabado de cargar",
  objetivo: "El rival va a atacar a tu unidad",
};

export interface ReactionOption { id: StratId; unit: string; target?: string }

/** Lo que puede hacer el jugador `player` en la ventana `kind` (sin comprobar PM de más). */
export function reactionOptions(s: GameState, kind: ReactionKind, player: 0 | 1, ctx?: { target?: string; attacker?: string }): ReactionOption[] {
  const saved = s.reaction;
  s.reaction = { kind, player, ...(ctx ?? (saved?.kind === kind ? { target: saved.target, attacker: saved.attacker } : {})) };
  const out: ReactionOption[] = [];
  for (const id of WINDOW_STRATS[kind]) for (const u of s.units) {
    if (u.faction !== factionAt(s, player) || stratBlocked(s, id, u.id)) continue;
    if (kind === "objetivo" && formation(s, u.id)[0] !== u.id) continue;   // la unidad unida, una vez
    const targets = id === "fuegoDefensivo" ? snapTargets(s, u.id) : id === "intervencion" ? heroicTargets(s, u.id) : id === "tacticas" ? responsiveTargets(s, u.id) : [undefined];
    for (const t of targets) out.push({ id, unit: u.id, target: t });
  }
  s.reaction = saved;
  return out;
}

/**
 * Abre la ventana si el rival del jugador activo tiene algo que hacer en ella y aún no se ha
 * abierto este turno. Devuelve true si la ha abierto (la partida espera). Muta `s`.
 */
export function openReaction(s: GameState, kind: ReactionKind): boolean {
  if (!s.rulesMode || s.gameOver || s.reaction) return false;
  if ((s.turnLog.reacted ?? []).includes(kind)) return false;
  const other = (1 - s.active) as 0 | 1;
  if (!reactionOptions(s, kind, other).length) return false;
  s.reaction = { kind, player: other };
  return true;
}

/** El jugador de la ventana decide (una estratagema o nada) y la ventana se cierra. Devuelve su tipo. */
export function resolveReactionWindow(s: GameState, choice?: ReactionOption): ReactionKind | null {
  const r = s.reaction;
  if (!r) return null;
  if (choice && WINDOW_STRATS[r.kind].includes(choice.id)) {
    if (!applyStratagem(s, choice.id, choice.unit, choice.target)) note(s, "estratagema", `No se pudo usar ${STRATAGEMS[choice.id].name}`, r.player);
    if (choice.id === "humo") s.turnLog.smoke = [...(s.turnLog.smoke ?? []), choice.unit];
    // Humo velado (Rhino): la ventana sigue abierta mientras quede otra Cortina de humo que usar
    if (choice.id === "humo" && reactionOptions(s, r.kind, r.player).some((o) => o.id === "humo")) return null;
  }
  s.reaction = null;
  // La ventana «objetivo» se abre una vez por atacante y objetivo en cada fase
  if (r.kind !== "objetivo") s.turnLog.reacted = [...(s.turnLog.reacted ?? []), r.kind];
  return r.kind;
}

/**
 * Ventana «objetivo» (11.ª, fase 38): una unidad elige como objetivo a otra del rival. Si su dueño
 * tiene una estratagema que usar en ese momento (y no se le ha preguntado ya por este par en la
 * fase), la partida espera con el ataque en suspenso. Devuelve true si la ha abierto. Muta `s`.
 */
export function openTargetReaction(s: GameState, attacker: string, target: string, pending: Command): boolean {
  if (!s.rulesMode || s.gameOver || s.reaction) return false;
  const a = s.units.find((u) => u.id === attacker), t = s.units.find((u) => u.id === target);
  if (!a || !t || a.faction === t.faction) return false;
  const key = `${s.phase}|${attacker}>${target}`;
  if ((s.turnLog.asked ?? []).includes(key)) return false;
  const player = seatOf(s, t.faction) as 0 | 1;
  if (!reactionOptions(s, "objetivo", player, { target, attacker }).length) return false;
  s.turnLog.asked = [...(s.turnLog.asked ?? []), key];
  s.reaction = { kind: "objetivo", player, target, attacker, pending };
  return true;
}

/** Tácticas de respuesta: enemigos que han acabado de mover a 8" o menos de esta unidad. */
export function responsiveTargets(s: GameState, unitId: string): string[] {
  const mine = unitModels(s, unitId);
  return Object.keys(s.turnLog.moves).filter((id) => {
    const e = s.units.find((u) => u.id === id);
    if (!e || e.faction === s.units.find((u) => u.id === unitId)?.faction) return false;
    return unitModels(s, id).some((b) => mine.some((a) => gap(disc(a), disc(b)) <= RESPONSIVE_RANGE + 1e-6));
  });
}
export const RESPONSIVE_RANGE = 8;

/** La orden de carga (11.ª: ya no hay fuego defensivo al declararla). */
export function declareCharge(s: GameState, unit: string, target: string) {
  applyCharge(s, unit, target);
}
