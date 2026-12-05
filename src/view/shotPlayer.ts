import { AttackLogEntry } from "../rules/shooting";
import { DATASHEETS, WEAPONS } from "../rules/datasheets";
import { GameState } from "../core/state";
import { DiceTray } from "./dice";

// Reproduce un ataque resuelto paso a paso: impactar → herir → salvar, cada uno con sus
// dados rodando en la bandeja y una línea en el informe. Al acabar avisa (para tumbar las bajas).

/** Los dados como fichas pequeñas, de mayor a menor; verdes los éxitos. */
function chips(dice: number[], good: (v: number) => boolean): string {
  if (!dice.length) return "";
  const shown = dice.slice().sort((a, b) => b - a);
  const max = 40;
  return `<div class="chips">${shown.slice(0, max).map((v) => `<span class="chip${good(v) ? " ok" : ""}">${v}</span>`).join("")}${shown.length > max ? ` <span class="dim">+${shown.length - max}</span>` : ""}</div>`;
}

interface Step {
  /** Qué se tira (sin el resultado), para mostrarlo mientras ruedan los dados. */
  head: string;
  dice: number[];
  /** Qué dados son éxito para el que tira (verde en la bandeja). */
  good: (v: number) => boolean;
  line: string;
}

const PAUSE = 1.3;   // segundos entre pasos, con los dados quietos (#175: antes 0,9, se leía mal)

export class ShotPlayer {
  private steps: Step[] = [];
  private i = -1;
  private wait = 0;
  private settled = false;
  private entry: AttackLogEntry | null = null;
  private header = "";
  private lines: string[] = [];
  private footer = "";
  onDone: () => void = () => {};
  /** Multiplicador de velocidad (Rápida = 2,5). */
  speed = 1;
  /** Al instante: se resuelve sin animación. */
  instant = false;
  /** Cada vez que empieza un paso con dados. */
  onStep: (dice: number) => void = () => {};

  constructor(private tray: DiceTray, private panel: HTMLElement) {
    panel.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest("button");
      if (!b) return;
      if (b.dataset.act === "skip") this.finish();
      if (b.dataset.act === "close") this.panel.hidden = true;
      if (b.dataset.act === "tray") this.onLookTray();
    });
  }

  get playing() { return this.i >= 0; }
  onLookTray: () => void = () => {};

  private queue: AttackLogEntry[] = [];
  private leftAfter = new Map<AttackLogEntry, number>();
  private stateRef: GameState | null = null;

  /** Reproduce uno o varios ataques seguidos (el combate puede tener varias armas). */
  playAll(entries: AttackLogEntry[], s: GameState) {
    if (!entries.length) { if (!this.playing) this.onDone(); return; }
    if (this.playing) {
      // #175: un ataque nuevo (p. ej. la carga tras el fuego defensivo) espera su turno: antes
      // cortaba de golpe el que se estaba viendo
      entries.forEach((e, i) => {
        const later = entries.slice(i + 1).filter((x) => x.target === e.target).reduce((n, x) => n + x.result.slain.length, 0);
        this.leftAfter.set(e, s.pieces.filter((p) => p.unit === e.target).length + later);
      });
      this.queue.push(...entries);
      this.stateRef = s;
      if (this.instant) this.finish();
      return;
    }
    // Miniaturas que le quedaban al objetivo justo después de cada ataque
    this.leftAfter = new Map();
    entries.forEach((e, i) => {
      const later = entries.slice(i + 1).filter((x) => x.target === e.target).reduce((n, x) => n + x.result.slain.length, 0);
      this.leftAfter.set(e, s.pieces.filter((p) => p.unit === e.target).length + later);
    });
    this.queue = entries.slice(1);
    this.stateRef = s;
    this.play(entries[0], s);
    if (this.instant) this.finish();
  }

  play(entry: AttackLogEntry, s: GameState) {
    this.entry = entry;
    const r = entry.result;
    const w = WEAPONS[entry.weapon];
    const tUnit = s.units.find((u) => u.id === entry.target)!;
    const aUnit = s.units.find((u) => u.id === entry.attacker)!;
    const tName = DATASHEETS[tUnit.datasheet].name;
    const verb = entry.kind === "combate" ? "golpea con" : entry.overwatch ? "hace fuego defensivo con" : entry.mortal ? "lanza" : "dispara con";
    this.header = `<b>${DATASHEETS[aUnit.datasheet].name}</b> ${verb} <b>${w.name}</b> (${entry.attackers} ${entry.attackers === 1 ? "miniatura" : "miniaturas"}) a <b>${tName}</b>${entry.cover ? " · <span class=\"cov\">en cobertura</span>" : ""}`;
    this.steps = [];
    const hitOn = entry.hitOn;
    if (hitOn === null) {
      this.lines = [`Impactos automáticos (Torrente): <b>${r.hits}</b>`];
    } else {
      this.lines = [];
      const extra = r.hits - r.hitRolls.filter((v) => v !== 1 && (v === 6 || v >= hitOn)).length;
      this.steps.push({
        head: `Impactar (${hitOn}+)`, dice: r.hitRolls, good: (v) => v !== 1 && (v === 6 || v >= hitOn),
        line: `Impactar (${hitOn}+): ${r.hitRolls.length} dados → <b>${r.hits} impacto${r.hits === 1 ? "" : "s"}</b>${extra > 0 ? ` (${extra} por Sostenida)` : ""}`,
      });
    }
    if (entry.mortal) {
      this.lines.push(`Heridas mortales: <b>${r.wounds}</b> (no se pueden salvar)`);
    } else if (r.woundRolls.length || r.wounds) {
      const on = entry.woundOn;
      this.steps.push({
        head: `Herir (${on}+)`, dice: r.woundRolls, good: (v) => v !== 1 && (v === 6 || v >= on),
        line: `Herir (${on}+): ${r.woundRolls.length} dados → <b>${r.wounds} herida${r.wounds === 1 ? "" : "s"}</b>`,
      });
    }
    if (r.wounds && !entry.mortal) {
      const sv = r.saveTarget;
      this.steps.push({
        head: sv === null ? "Salvar" : `Salvar (${sv}+)`, dice: r.saveRolls, good: (v) => sv !== null && v !== 1 && v >= sv,   // verde = salvada (éxito del defensor)
        line: sv === null
          ? `Sin salvación posible: <b>${r.failedSaves} fallada${r.failedSaves === 1 ? "" : "s"}</b>`
          : `Salvar (${sv}+): ${r.saveRolls.length} dados → <b>${r.failedSaves} fallada${r.failedSaves === 1 ? "" : "s"}</b>`,
      });
    }
    const left = this.leftAfter.get(entry) ?? s.pieces.filter((p) => p.unit === entry.target).length;
    this.footer = r.slain.length
      ? `Bajas: <b class="bad">${r.slain.length}</b> ${tName}${left === 0 ? " · <b class=\"bad\">unidad destruida</b>" : ` · quedan ${left}`}`
      : r.failedSaves ? `Sin bajas (daño repartido: ${r.damageRolls.reduce((a, b) => a + b, 0)})` : "Sin bajas";
    this.i = -1;
    this.panel.hidden = false;
    this.next();
  }

  /** Muestra un aviso en el panel del informe (si no se está reproduciendo un ataque). */
  info(html: string) {
    if (this.playing) return;
    this.panel.innerHTML = `${html}<div class="acts"><button data-act="close">Cerrar</button></div>`;
    this.panel.hidden = false;
  }

  /** Salta al final: el informe completo y los dados del último paso (y los ataques en cola). */
  finish() {
    if (!this.playing) return;
    if (this.queue.length) {
      // Resuelve en el informe los que quedan en cola, sin animación
      const rest = this.queue;
      this.queue = [];
      this.finishCurrent();
      for (const e of rest) { this.addPrev(this.summaryHtml()); this.play(e, this.stateRef!); this.finishCurrent(); }
      this.end();
      return;
    }
    this.finishCurrent();
    this.end();
  }

  private finishCurrent() {
    const full = (st: Step) => st.line + chips(st.dice, st.good);
    if (this.i < this.steps.length && !this.settled) this.lines.push(full(this.steps[this.i]));
    while (this.i < this.steps.length - 1) {
      this.i++;
      this.lines.push(full(this.steps[this.i]));
    }
    const last = this.steps.at(-1);
    if (last) { this.tray.show(this.record(last.dice), false); this.tray.setGood(last.good); }
    this.i = this.steps.length;
  }

  update(dt: number) {
    if (!this.playing) return;
    const step = this.steps[this.i];
    if (!step) return;
    if (!this.settled) {
      if (this.tray.busy) return;
      this.settled = true;
      this.tray.setGood(step.good);
      this.lines.push(step.line + chips(step.dice, step.good));
      this.render(true);
      this.wait = PAUSE;
      return;
    }
    this.wait -= dt * this.speed;
    if (this.wait <= 0) this.next();
  }

  private next() {
    this.i++;
    if (this.i >= this.steps.length) { this.end(); return; }
    const step = this.steps[this.i];
    this.settled = false;
    this.tray.setGood(null);
    if (step.dice.length) { this.tray.show(this.record(step.dice), true); this.onStep(step.dice.length); }
    else { this.settled = true; this.lines.push(step.line); this.wait = 0.3; }
    this.render(true);
  }

  private end() {
    this.i = -1;
    const next = this.queue.shift();
    if (next && this.stateRef) {
      // Siguiente arma: el informe anterior queda arriba como resumen
      this.addPrev(this.summaryHtml());
      this.play(next, this.stateRef);
      return;
    }
    this.render(false);
    this.prev = "";
    this.prevList = [];
    this.onDone();
  }

  private prev = "";
  private prevList: string[] = [];
  /** Resumen de los ataques ya vistos encima del actual: solo los dos últimos, para que no crezca sin fin. */
  private addPrev(html: string) {
    this.prevList = [...this.prevList, html].slice(-2);
    this.prev = this.prevList.join("");
  }
  private summaryHtml() {
    return `<div class="prev">${this.header}<ul>${this.lines.map((l) => `<li>${l}</li>`).join("")}</ul><div class="foot">${this.footer}</div></div>`;
  }

  private record(dice: number[]) {
    return { player: this.entry?.player ?? 0, turn: this.entry?.turn ?? 0, sides: 6, results: dice };
  }

  private render(playing: boolean) {
    // Mientras ruedan los dados del paso en curso: «Impactar (3+): tirando 12 dados…»
    const step = this.steps[this.i];
    const rolling = playing && step && !this.settled && step.dice.length
      ? `<li class="rolling">${step.head}: tirando ${step.dice.length} dado${step.dice.length === 1 ? "" : "s"}…</li>` : "";
    const waiting = playing && this.queue.length ? `<div class="dim">Después: ${this.queue.length} ataque${this.queue.length === 1 ? "" : "s"} más</div>` : "";
    this.panel.innerHTML = this.prev + `<div>${this.header}</div><ul>${this.lines.map((l) => `<li>${l}</li>`).join("")}${rolling}</ul>${waiting}`
      + (playing ? "" : `<div class="foot">${this.footer}</div>`)
      + `<div class="acts"><button data-act="tray">Ver bandeja</button> ${playing ? `<button data-act="skip">Saltar</button>` : `<button data-act="close">Cerrar</button>`}</div>`;
  }
}
