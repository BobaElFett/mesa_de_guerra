import { aiDeploy, aiDeployNext } from "./deploy";
import { unitName } from "../rules/history";
import { CommandBus } from "../core/commands";
import { Faction, GameState, factionAt, seatOf, opponentOf } from "../core/state";
import { fightPicker } from "../rules/melee";
import { aiIngress, aiLastAction, aiLastActor, aiPlayPhase, aiReactionChoice, aiStep, canFight, fightStep } from "./tactics";
import { STRATAGEMS } from "../rules/stratagems";
import { AI_LEVEL_NAME, runtime, settings } from "./settings";

// Jugar contra la IA (#38): cuando le toca al bando de la IA, juega sus fases paso a paso,
// esperando a que acaben las animaciones de los dados. En combate, además, golpea con sus
// unidades cuando le toca en la alternancia (también en el turno del jugador).

const STEP_MS = 650;

export class AiController {
  get paused() { return runtime.aiPaused; }
  set paused(v: boolean) { runtime.aiPaused = v; }
  private wait = 0;
  onAction: (text: string) => void = () => {};
  /** La IA acaba de actuar con esta unidad (para llevar la cámara). */
  onFocus: (unit: string) => void = () => {};
  onStatus: (text: string | null) => void = () => {};

  constructor(private bus: CommandBus, private busy: () => boolean) {}

  get side(): Faction | null {
    if (runtime.online) return null;
    // Modo espectador (#67): la IA lleva siempre al bando activo
    return runtime.spectate ? factionAt(this.bus.state, this.bus.state.active) : settings.aiSide;
  }

  /** ¿Le toca jugar a la IA ahora (y por tanto el jugador no debería tocar)? */
  isAiTurn(s: GameState = this.bus.state): boolean {
    return !!this.side && s.rulesMode && !s.gameOver && s.phase !== "despliegue" && factionAt(s, s.active) === this.side;
  }

  /** En combate: ¿le toca golpear a la IA según la alternancia? */
  private aiFightTurn(s: GameState): boolean {
    const ai = this.side!, human: Faction = opponentOf(s, ai);
    if (runtime.spectate) return canFight(s, factionAt(s, 0)) || canFight(s, factionAt(s, 1));
    void human;
    return canFight(s, ai);   // fightOptions ya respeta a quién le toca elegir (11.ª)
  }

  /** Espectador: quién golpea ahora (cargas pendientes primero; luego se alternan). */
  private fighter(s: GameState): Faction {
    const p = fightPicker(s);
    return p === null ? factionAt(s, s.active) : factionAt(s, p);
  }

  /** Antes de que el jugador pase de fase: que la IA acabe sus combates pendientes. */
  flushFights() {
    this.bus.byAi = true;
    try { this.flush(); } finally { this.bus.byAi = false; }
  }
  private flush() {
    const s = this.bus.state;
    if (!this.side || !s.rulesMode || s.phase !== "combate") return;
    for (let g = 0; g < 30 && canFight(this.bus.state, this.side); g++) fightStep(this.bus, this.side, settings.aiLevel);
  }

  /** Ya ha colocado su ejército en este despliegue. */
  private deployed = false;

  update(dt: number) {
    this.bus.byAi = true;
    try { this.tick(dt); } finally { this.bus.byAi = false; }
  }

  private tick(dt: number) {
    const s = this.bus.state;
    const side = this.side;
    // Despliegue (#51): la IA recoloca su ejército una vez; luego empieza el jugador
    if (side && s.rulesMode && s.phase === "despliegue" && !s.gameOver && s.deploy) {
      // Despliegue alterno (11.ª): una unidad cada vez que le toca, con una pausa para verlo
      const d = s.deploy;
      if (s.roleChoice !== undefined) {
        // Quien gana la tirada: la IA ataca (despliega después, viendo dónde pone el rival cada unidad)
        if (!this.paused && (runtime.spectate || factionAt(s, s.roleChoice) === side)) {
          this.wait -= dt * 1000;
          if (this.wait > 0) return;
          this.bus.dispatch({ type: "chooseRole", attack: true });
          this.onAction("elige atacar");
          this.wait = STEP_MS;
        }
        this.onStatus(null);
        return;
      }
      const mine = d.next !== null && (runtime.spectate || factionAt(s, d.next) === side);
      if (this.paused) { this.onStatus(`IA ${AI_LEVEL_NAME[settings.aiLevel]} en pausa`); return; }
      if (d.next === null) {
        this.onStatus(null);
        if (s.roleChoice !== undefined) return;
        if (runtime.spectate) { this.bus.dispatch({ type: "nextPhase" }); this.wait = STEP_MS; }
        return;
      }
      if (!mine) { this.onStatus(null); return; }
      this.wait -= dt * 1000;
      if (this.wait > 0) { this.onStatus("La IA despliega…"); return; }
      const next = aiDeployNext(s, factionAt(s, d.next));
      if (!next) return;
      if (next.moves.length) this.bus.dispatch({ type: "moveMany", moves: next.moves });
      this.bus.dispatch({ type: "deployUnit", unit: next.unit });
      this.onAction(`despliega ${unitName(this.bus.state, next.unit)}`);
      this.wait = STEP_MS;
      return;
    }
    if (side && s.rulesMode && s.phase === "despliegue" && !s.gameOver) {
      if (!this.deployed && !this.paused) {
        this.deployed = true;
        for (const f of runtime.spectate ? (["legion", "swarm"] as Faction[]) : [side]) {
          const mv = aiDeploy(this.bus.state, f);
          if (mv.length) { this.bus.dispatch({ type: "moveMany", moves: mv }); this.onAction("ha colocado su ejército"); }
        }
        if (runtime.spectate) { this.bus.dispatch({ type: "nextPhase" }); this.wait = STEP_MS; }
      }
      this.onStatus(null);
      return;
    }
    if (s.phase !== "despliegue") this.deployed = false;
    if (!side || !s.rulesMode || s.gameOver) { this.onStatus(null); return; }
    const aiTurn = factionAt(s, s.active) === side;
    const name = `IA ${AI_LEVEL_NAME[settings.aiLevel]}`;
    if (this.paused) { this.onStatus(`${name} en pausa`); return; }
    if (this.busy()) { this.wait = Math.max(this.wait, 250); return; }
    if (this.wait > 0) { this.wait -= dt * 1000; return; }

    // Llegada rápida pendiente: la coloca la IA si es suya; si no, espera al jugador
    if (s.pendingIngress) {
      const owner = s.units.find((u) => u.id === s.pendingIngress!.unit)?.faction;
      if (runtime.spectate || owner === side) { aiIngress(this.bus); this.wait = STEP_MS; }
      else this.onStatus("Esperando a que coloques tu llegada rápida");
      return;
    }
    // Ventana de reacción (11.ª): decide la IA si es ella la que no juega; si no, espera al jugador
    const r = s.reaction;
    if (r) {
      if (runtime.spectate || factionAt(s, r.player) === side) {
        const o = aiReactionChoice(s, settings.aiLevel);
        this.bus.dispatch(o ? { type: "react", id: o.id, unit: o.unit, target: o.target } : { type: "react" });
        if (o) this.onAction(`${STRATAGEMS[o.id].name} en el turno del rival`);
        aiIngress(this.bus);
        this.wait = STEP_MS;
      } else this.onStatus("Te toca reaccionar en el turno de la IA");
      return;
    }

    if (s.phase === "combate") {
      if (this.aiFightTurn(s)) {
        this.onStatus(`${name} combate…`);
        if (fightStep(this.bus, runtime.spectate ? this.fighter(s) : side, settings.aiLevel)) { { this.onAction(aiLastAction()); const u = aiLastActor(); if (u) this.onFocus(u); } this.wait = STEP_MS; }
        return;
      }
      if (!aiTurn) { this.onStatus(null); return; }
      const human: Faction = opponentOf(s, side);
      if (canFight(s, human)) { this.onStatus("Te toca combatir con tus unidades trabadas"); return; }
      this.bus.dispatch({ type: "nextPhase" });
      this.wait = STEP_MS;
      return;
    }
    if (!aiTurn) { this.onStatus(null); return; }
    this.onStatus(`${name} juega…`);
    if (settings.aiLevel === "facil") {
      aiPlayPhase(this.bus, "facil", "facil", { humanDefends: true });
      this.wait = STEP_MS * 1.5;
      return;
    }
    if (aiStep(this.bus, settings.aiLevel)) {
      { this.onAction(aiLastAction()); const u = aiLastActor(); if (u) this.onFocus(u); }
      this.wait = s.phase === "movimiento" ? STEP_MS * 0.8 : STEP_MS;
    } else {
      this.bus.dispatch({ type: "nextPhase" });
      this.wait = STEP_MS * 0.6;
    }
  }
}
