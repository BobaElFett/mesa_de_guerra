import { canRide } from "../rules/transports";
import { randomList } from "../rules/randomList";
import { canReserve, deepStrikes, entryInReserve } from "../rules/reserves";
import { ENHANCEMENT_IDS, ENHANCEMENTS, EnhancementId } from "../rules/detachments";
import { mapFor } from "../rules/maps";
import { MISSIONS, MissionId } from "../rules/missions";
import { FD_INFO, ForceDisposition, READY_DISPOSITIONS } from "../rules/primaries";
import { AiLevel, saveSettings, settings } from "../ai/settings";
import { CommandBus } from "../core/commands";
import { DEFAULT_PLAYERS, Faction, FACTION_IDS, FACTIONS, PLAYABLE_FACTIONS } from "../core/state";
import { DATASHEETS, DatasheetId, optionPoints, unitPoints } from "../rules/datasheets";
import { ArmyList, entryPoints, listPoints, validateList, POINTS_LIMIT, TEST_LEGION, TEST_SWARM, testLists, warlordIndex } from "../rules/armies";
import { modal } from "./modal";

// Diálogo «Ejércitos»: una lista por bando con las hojas de datos de ese bando, puntos,
// validación del reglamento, listas guardadas en el navegador y botón para desplegar.

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const LISTS_KEY = "mesa-de-guerra.listas";
/** Las dos facciones de la partida (fase 54); en línea, de momento, Legión contra Enjambre. */
const sides = (online: boolean): [Faction, Faction] => {
  const p = settings.players;
  return online || !p || p[0] === p[1] || !p.every((f) => PLAYABLE_FACTIONS.includes(f)) ? [...DEFAULT_PLAYERS] : p;
};

type Saved = Record<Faction, ArmyList[]>;

function readSaved(): Saved {
  try {
    const d = JSON.parse(localStorage.getItem(LISTS_KEY) ?? "null") as Saved | null;
    if (d && typeof d === "object") return Object.fromEntries(FACTION_IDS.map((f) => [f, Array.isArray(d[f]) ? d[f] : []])) as Saved;
  } catch { /* nada */ }
  return Object.fromEntries(FACTION_IDS.map((f) => [f, []])) as unknown as Saved;
}
function writeSaved(d: Saved) {
  try { localStorage.setItem(LISTS_KEY, JSON.stringify(d)); } catch { /* nada */ }
}

const clone = (l: ArmyList): ArmyList => JSON.parse(JSON.stringify(l));

/** Pone el mapa elegido en Ejércitos (#51) antes de desplegar. */
export function applyMap(bus: CommandBus) {
  if (settings.map === "actual") return;
  bus.dispatch({ type: "setTerrain", pieces: mapFor(settings.map, Math.floor(Math.random() * 2 ** 31), bus.state.terrain) });
}

export class ArmyDialog {
  private lists: Record<Faction, ArmyList> = JSON.parse(JSON.stringify(testLists(settings.gameSize)));
  onDeployed: () => void = () => {};
  onClosed: () => void = () => {};
  /** Cambió la misión o la IA. */
  onSettings: () => void = () => {};
  /** En línea: el invitado manda su lista en vez de desplegar. */
  onSendList: (f: Faction, list: ArmyList) => void = () => {};
  /** En línea: quién soy (null = sin red). */
  private online: { role: "host" | "guest"; side: Faction; got?: boolean } | null = null;

  constructor(private bus: CommandBus, private notify: (m: string) => void) {
    $("armies-open").addEventListener("click", () => this.show());
    $("armies-close").addEventListener("click", () => this.hide());
    $("armies-backdrop").addEventListener("pointerdown", (e) => { if (e.target === $("armies-backdrop")) this.hide(); });
    $("armies-deploy").addEventListener("click", () => this.deploy());
    window.addEventListener("keydown", (e) => { if (e.code === "Escape" && !$("armies-backdrop").hidden) this.hide(); });
    $("armies").addEventListener("click", (e) => this.click(e));
    $("armies").addEventListener("change", (e) => this.change(e));
    // Misión y rival (IA) de la próxima partida
    const pick = $<HTMLSelectElement>("mission-pick");
    pick.innerHTML = Object.values(MISSIONS).map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
    pick.value = settings.mission;
    const facOpts = PLAYABLE_FACTIONS.map((f) => `<option value="${f}">${FACTIONS[f].name}</option>`).join("");
    $("p0-pick").innerHTML = facOpts; $("p1-pick").innerHTML = facOpts;
    this.syncSides();
    $<HTMLSelectElement>("ai-level").value = settings.aiLevel;
    $<HTMLSelectElement>("map-pick").value = settings.map;
    $<HTMLSelectElement>("cond-pick").value = settings.conditions;
    $<HTMLInputElement>("sec-pick").checked = settings.secondaries;
    $<HTMLSelectElement>("size-pick").value = String(settings.gameSize);
    const fdOpts = `<option value="azar">Al azar</option>` + READY_DISPOSITIONS.map((f) => `<option value="${f}">${FD_INFO[f].name}</option>`).join("");
    $("fd-legion").innerHTML = fdOpts; $("fd-swarm").innerHTML = fdOpts;
    $<HTMLSelectElement>("fd-legion").value = settings.dispositions[0];
    $<HTMLSelectElement>("fd-swarm").value = settings.dispositions[1];
    const desc = () => {
      $("mission-desc").textContent = MISSIONS[settings.mission].summary;
      for (const el of document.querySelectorAll<HTMLElement>(".fd-pick")) el.hidden = settings.mission !== "disposicion";
    };
    desc();
    $("armies-setup").addEventListener("change", (e) => {
      e.stopPropagation();
      settings.mission = pick.value as MissionId;
      settings.dispositions = [$<HTMLSelectElement>("fd-legion").value as ForceDisposition | "azar", $<HTMLSelectElement>("fd-swarm").value as ForceDisposition | "azar"];
      const p0 = $<HTMLSelectElement>("p0-pick").value as Faction, p1 = $<HTMLSelectElement>("p1-pick").value as Faction;
      const prev = settings.players;
      // La misma facción en los dos lados no vale: la otra pasa a la que había en ese lado
      settings.players = p0 !== p1 ? [p0, p1] : p0 !== prev[0] ? [p0, prev[0]] : [prev[1], p1];
      settings.aiSide = ($<HTMLSelectElement>("ai-side").value || null) as Faction | null;
      if (settings.aiSide && !settings.players.includes(settings.aiSide)) settings.aiSide = settings.players[1];
      this.syncSides();
      settings.aiLevel = $<HTMLSelectElement>("ai-level").value as AiLevel;
      settings.map = $<HTMLSelectElement>("map-pick").value as typeof settings.map;
      settings.conditions = $<HTMLSelectElement>("cond-pick").value as typeof settings.conditions;
      settings.secondaries = $<HTMLInputElement>("sec-pick").checked;
      settings.gameSize = Number($<HTMLSelectElement>("size-pick").value) === 500 ? 500 : 1000;
      this.render();
      saveSettings();
      desc();
      this.onSettings();
    });
    $("armies").addEventListener("input", (e) => {
      const t = e.target as HTMLInputElement;
      if (t.dataset.name) this.lists[t.dataset.name as Faction].name = t.value;
    });
  }

  /** Pone los selectores de facción, rival y disposición según los asientos elegidos. */
  private syncSides() {
    const [a, b] = sides(!!this.online);
    $<HTMLSelectElement>("p0-pick").value = a; $<HTMLSelectElement>("p1-pick").value = b;
    $("fd-name0").textContent = FACTIONS[a].short; $("fd-name1").textContent = FACTIONS[b].short;
    $("ai-side").innerHTML = `<option value="">Dos jugadores (sin IA)</option>` + [b, a].map((f) => `<option value="${f}">IA lleva ${FACTIONS[f].the}</option>`).join("");
    $<HTMLSelectElement>("ai-side").value = settings.aiSide && [a, b].includes(settings.aiSide) ? settings.aiSide : "";
  }

  show() {
    this.syncSides();
    modal.open = true;
    $("armies-backdrop").hidden = false;
    this.render();
  }

  hide() {
    modal.open = false;
    $("armies-backdrop").hidden = true;
    this.onClosed();
  }

  /** Listas actuales (para pruebas). */
  current() { return this.lists; }

  /** Modo en línea (o null para volver a jugar en un solo ordenador). */
  setOnline(o: { role: "host" | "guest"; side: Faction } | null) {
    this.online = o ? { ...o } : null;
    $("ai-side").closest("label")!.toggleAttribute("hidden", !!o);
    $("p0-pick").closest("label")!.toggleAttribute("hidden", !!o);
    this.syncSides();
    $("ai-level").closest("label")!.toggleAttribute("hidden", !!o);
    $("mission-pick").toggleAttribute("disabled", o?.role === "guest");
    const btn = $("armies-deploy");
    btn.textContent = o?.role === "guest" ? "Enviar mi lista a la sala" : "Desplegar";
    if (!$("armies-backdrop").hidden) this.render();
  }

  /** El anfitrión recibe la lista del invitado para su bando. */
  setList(f: Faction, list: ArmyList) {
    this.lists[f] = clone(list);
    if (this.online) this.online.got = true;
    if (!$("armies-backdrop").hidden) this.render();
  }

  private deploy() {
    if (this.online?.role === "guest") {
      const f = this.online.side;
      if (validateList(this.lists[f], f, settings.gameSize).length) { this.notify("Corrige tu lista antes de enviarla."); return; }
      this.onSendList(f, clone(this.lists[f]));
      this.notify(`Lista enviada al anfitrión (${listPoints(this.lists[f])} puntos). Él despliega la partida.`);
      this.hide();
      return;
    }
    const [a, b] = sides(!!this.online);
    const errs = [a, b].flatMap((f) => validateList(this.lists[f], f, settings.gameSize));
    if (errs.length) { this.notify("Corrige las listas antes de desplegar."); return; }
    applyMap(this.bus);
    this.bus.dispatch({ type: "setArmies", legion: clone(this.lists[a]), swarm: clone(this.lists[b]), ...(a === DEFAULT_PLAYERS[0] && b === DEFAULT_PLAYERS[1] ? {} : { players: [a, b] as [Faction, Faction] }), mission: settings.mission, dispositions: settings.dispositions.map((f) => (f === "azar" ? null : f)) as [ForceDisposition | null, ForceDisposition | null], secondaries: settings.secondaries, firstTurn: "tirada", deployment: "alterno", ...(settings.conditions ? { conditions: settings.conditions } : {}) });
    if (!this.bus.state.rulesMode) this.bus.dispatch({ type: "setRulesMode", on: true });
    this.hide();
    this.notify(`Ejércitos desplegados: ${listPoints(this.lists[a])} y ${listPoints(this.lists[b])} puntos`);
    this.onDeployed();
  }

  private click(e: Event) {
    const b = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
    if (!b) return;
    const f = b.dataset.side as Faction | undefined;
    if (!f) return;
    const list = this.lists[f];
    if (b.dataset.act === "add") {
      const sel = $<HTMLSelectElement>(`add-${f}`);
      const ds = DATASHEETS[sel.value as DatasheetId];
      if (ds) list.units.push({ datasheet: ds.id, models: ds.sizes[0].models });
    } else if (b.dataset.act === "remove") {
      const gone = Number(b.dataset.i);
      list.units.splice(gone, 1);
      // Los líderes siguen apuntando a la misma escuadra (o a ninguna si era esa)
      for (const u of list.units) if (u.leads !== undefined) {
        if (u.leads === gone) delete u.leads;
        else if (u.leads > gone) u.leads--;
      }
      // Igual con el transporte en el que empiezan
      for (const u of list.units) if (u.embark !== undefined) {
        if (u.embark === gone) delete u.embark;
        else if (u.embark > gone) u.embark--;
      }
    } else if (b.dataset.act === "save") {
      const saved = readSaved();
      const name = (list.name ?? "").trim() || `${FACTIONS[f].name} ${listPoints(list)} pts`;
      list.name = name;
      saved[f] = [clone(list), ...saved[f].filter((x) => x.name !== name)].slice(0, 20);
      writeSaved(saved);
      this.notify(`Lista guardada: «${name}»`);
    } else if (b.dataset.act === "random") {
      this.lists[f] = randomList(f, Math.floor(Math.random() * 2 ** 31), settings.gameSize);
      this.render();
    } else if (b.dataset.act === "clear") {
      this.lists[f] = { name: "", units: [] };
    } else if (b.dataset.act === "delete-saved") {
      const sel = $<HTMLSelectElement>(`load-${f}`);
      const saved = readSaved();
      saved[f] = saved[f].filter((x) => x.name !== sel.value);
      writeSaved(saved);
    }
    this.render();
  }

  private change(e: Event) {
    const t = e.target as HTMLSelectElement;
    if (t.dataset.warlord !== undefined) {
      const [f, i] = t.dataset.warlord.split("|");
      this.lists[f as Faction].warlord = Number(i);
      this.render();
      return;
    }
    if (t.dataset.enh !== undefined) {
      const [f, i] = t.dataset.enh.split("|");
      const u = this.lists[f as Faction].units[Number(i)];
      if (t.value) u.enhancement = t.value as EnhancementId; else delete u.enhancement;
      this.render();
      return;
    }
    if (t.dataset.option !== undefined) {
      const [f, i, id] = t.dataset.option.split("|");
      const u = this.lists[f as Faction].units[Number(i)];
      const ds = DATASHEETS[u.datasheet];
      const o = ds.options?.find((x) => x.id === id);
      let ids = (u.options ?? []).filter((x) => x !== id);
      if ((t as unknown as HTMLInputElement).checked && o) {
        // Las que cambian la misma arma de las mismas miniaturas se excluyen: se quita la otra
        ids = ids.filter((x) => { const q = ds.options?.find((y) => y.id === x); return !(q && o.who !== "uno" && q.who === o.who && q.replace === o.replace)
          && !o.excludes?.includes(x) && !q?.excludes?.includes(id); });
        // Cupo «una cada N»: si se pasa, se quita la más antigua del mismo cupo
        if (o.quota) while (ids.filter((x) => ds.options?.find((y) => y.id === x)?.quota?.key === o.quota!.key).length >= Math.floor(u.models / o.quota.per)) {
          const k = ids.findIndex((x) => ds.options?.find((y) => y.id === x)?.quota?.key === o.quota!.key);
          if (k < 0) break;
          ids.splice(k, 1);
        }
        ids.push(id);
      }
      if (ids.length) u.options = ids; else delete u.options;
      this.render();
      return;
    }
    if (t.dataset.embark !== undefined) {
      const [f, i] = t.dataset.embark.split("|");
      const u = this.lists[f as Faction].units[Number(i)];
      if (t.value === "") delete u.embark; else { u.embark = Number(t.value); delete u.reserve; }
      this.render();
      return;
    }
    if (t.dataset.reserve !== undefined) {
      const [f, i] = t.dataset.reserve.split("|");
      const u = this.lists[f as Faction].units[Number(i)];
      if ((t as unknown as HTMLInputElement).checked) u.reserve = true; else delete u.reserve;
      this.render();
      return;
    }
    if (t.dataset.leads !== undefined) {
      const [f, i] = t.dataset.leads.split("|");
      const u = this.lists[f as Faction].units[Number(i)];
      if (t.value === "") delete u.leads; else u.leads = Number(t.value);
      this.render();
    } else if (t.dataset.size !== undefined) {
      const [f, i] = t.dataset.size.split("|");
      this.lists[f as Faction].units[Number(i)].models = Number(t.value);
      this.render();
    } else if (t.id.startsWith("load-") && t.value) {
      const f = t.id.slice(5) as Faction;
      const found = readSaved()[f].find((x) => x.name === t.value);
      if (found) { this.lists[f] = clone(found); this.render(); }
    }
  }

  private render() {
    $("armies-rules").textContent = `${settings.gameSize} puntos por bando · como mucho 2 unidades iguales (4 de línea de batalla; la 3.ª y siguientes pueden costar más) · al menos un personaje`;
    const saved = readSaved();
    let allOk = true;
    $("armies-cols").innerHTML = sides(!!this.online).map((f) => {
      const F = FACTIONS[f], list = this.lists[f];
      const pts = listPoints(list), errs = validateList(list, f, settings.gameSize);
      if (errs.length) allOk = false;
      const rows = list.units.map((u, i) => {
        const ds = DATASHEETS[u.datasheet];
        const sizes = ds.sizes.map((s) => `<option value="${s.models}"${s.models === u.models ? " selected" : ""}>${s.models}</option>`).join("");
        // Personaje que puede liderar: a qué escuadra de la lista se une
        const squads = ds.leads ? list.units.map((x, j) => ({ x, j })).filter(({ x }) => ds.leads!.includes(x.datasheet)) : [];
        const leads = ds.leads ? `<div class="lead-pick">${ds.support ? "Acompaña a" : "Lidera a"} <select data-leads="${f}|${i}"><option value="">— nadie —</option>`
          + squads.map(({ x, j }) => `<option value="${j}"${u.leads === j ? " selected" : ""}>${j + 1}. ${DATASHEETS[x.datasheet].name} (${x.models})</option>`).join("")
          + `</select></div>` : "";
        return `<tr><td><span class="dim">${i + 1}.</span> ${ds.name}${ds.character ? ' <span class="dim">(personaje)</span>' : ""}${leads}${u.leads !== undefined ? (entryInReserve(list, i) ? `<div class="dim">En reserva con su escuadra</div>` : "")
          : canReserve(ds) ? `<label class="reserve-pick" title="${deepStrikes(ds) ? "Despliegue profundo: llega desde la ronda 2 a cualquier punto a más de 8&quot; de los enemigos" : "Reserva estratégica: llega desde la ronda 2 por un borde de la mesa (a 6&quot; o menos), a más de 8&quot; de los enemigos y, hasta la ronda 3, fuera de la zona rival"}. Si al acabar la ronda 3 no ha llegado, se pierde. Sus personajes van con ella."><input type="checkbox" data-reserve="${f}|${i}"${u.reserve ? " checked" : ""}> En reserva${deepStrikes(ds) ? " (despliegue profundo)" : " (por un borde)"}</label>` : ""}${embarkPick(list, f as Faction, i)}${enhancementPick(this.lists[f as Faction], f as Faction, i)}${(ds.options ?? []).map((o) => `<label class="reserve-pick"><input type="checkbox" data-option="${f}|${i}|${o.id}"${u.options?.includes(o.id) ? " checked" : ""}> ${o.name}${o.points ? ` <span class="dim">+${o.perModel ? o.points * u.models : o.points}</span>` : ""}</label>`).join("")}</td>`
          + `<td>${ds.sizes.length > 1 ? `<select data-size="${f}|${i}">${sizes}</select>` : u.models}</td>`
          + `<td class="pts">${unitPoints(ds, u.models) === null ? "—" : entryPoints(list, i)}</td>`
          + `<td><button data-side="${f}" data-act="remove" data-i="${i}" title="Quitar">×</button></td></tr>`;
      }).join("");
      const options = Object.values(DATASHEETS).filter((d) => d.faction === f)
        .map((d) => `<option value="${d.id}">${d.name} — ${d.sizes.map((s) => `${s.models}: ${s.points}${s.points3 ? ` (${d.pointsFrom ?? 3}.ª+: ${s.points3})` : ""}`).join(" / ")} pts</option>`).join("");
      const loads = saved[f].map((l) => `<option value="${l.name}">${l.name} (${listPoints(l)} pts)</option>`).join("");
      // En línea: la columna del rival es suya (el invitado no la toca; el anfitrión ve si ha llegado)
      const theirs = this.online && f !== this.online.side;
      const tag = !this.online ? "" : !theirs ? ` <span class="dim" style="font-size:12px">(tu ejército)</span>`
        : this.online.role === "host" ? ` <span class="dim" style="font-size:12px">(rival: ${this.online.got ? "ha enviado su lista" : "aún no ha enviado su lista; se usa esta"})</span>`
        : ` <span class="dim" style="font-size:12px">(la pone el anfitrión)</span>`;
      return `<div class="army-col${theirs && this.online!.role === "guest" ? " theirs" : ""}">
        <div class="title" style="color:${F.color};font-size:17px">${F.name}${tag}</div>
        <input data-name="${f}" value="${(list.name ?? "").replace(/"/g, "&quot;")}" placeholder="Nombre de la lista" maxlength="40">
        <table class="army-table"><tr><th>Unidad</th><th>Mini.</th><th>Pts</th><th></th></tr>${rows || `<tr><td colspan="4" class="dim">Sin unidades</td></tr>`}</table>
        <div class="row"><select id="add-${f}">${options}</select><button data-side="${f}" data-act="add">Añadir</button></div>
        <div class="army-total ${pts > settings.gameSize ? "bad" : ""}"><b>${pts}</b> / ${settings.gameSize} puntos</div>
        ${errs.length ? `<ul class="army-errs">${errs.map((x) => `<li>${x}</li>`).join("")}</ul>` : `<div class="ok">Lista válida</div>`}
        <div class="row army-saved">
          <select id="load-${f}"><option value="">Cargar lista guardada…</option>${loads}</select>
          <button data-side="${f}" data-act="save">Guardar</button>
          <button data-side="${f}" data-act="delete-saved" title="Borra la lista elegida en el desplegable">Borrar</button>
          <button data-side="${f}" data-act="clear" title="Vaciar">Vaciar</button>
          <button data-side="${f}" data-act="random" title="Una lista válida para el tamaño de partida, con equipo y reservas al azar">Al azar</button>
        </div>
      </div>`;
    }).join("");
    const mineOk = this.online?.role === "guest" ? validateList(this.lists[this.online.side], this.online.side, settings.gameSize).length === 0 : allOk;
    $<HTMLButtonElement>("armies-deploy").disabled = !mineOk;
  }
}

/** Transporte en el que empieza (11.ª): solo escuadras que caben, si la lista lleva alguno. */
function embarkPick(list: ArmyList, f: Faction, i: number): string {
  const u = list.units[i], ds = DATASHEETS[u.datasheet];
  if (!ds || u.leads !== undefined || !canRide(ds)) return u.leads !== undefined && list.units[u.leads]?.embark !== undefined ? `<div class="dim">Embarcado con su escuadra</div>` : "";
  const ts = list.units.map((x, j) => ({ x, j })).filter(({ x }) => DATASHEETS[x.datasheet]?.transport);
  if (!ts.length) return "";
  return `<label class="reserve-pick" title="Empieza dentro del transporte (sus personajes, con ella). Baja en el movimiento: a 3&quot; si el transporte está quieto (y luego mueve) o tras moverse él (y ya no mueve ni carga).">Embarcada en <select data-embark="${f}|${i}"><option value="">—</option>`
    + ts.map(({ x, j }) => `<option value="${j}"${u.embark === j ? " selected" : ""}>${j + 1}. ${DATASHEETS[x.datasheet].name}</option>`).join("") + `</select></label>`;
}

/** Selector de mejora del destacamento para un personaje (cada mejora una vez por ejército). */
function enhancementPick(list: ArmyList, f: Faction, i: number): string {
  const u = list.units[i], ds = DATASHEETS[u.datasheet];
  if (!ds?.character) return "";
  // Señor de la guerra (11.ª): uno de los personajes
  const wl = `<label class="reserve-pick" title="Señor de la guerra: un personaje de tu ejército. El Captain, si lo es, da 1 PM al empezar cada ronda (Estratega transhumano)."><input type="radio" name="warlord-${f}" data-warlord="${f}|${i}"${warlordIndex(list) === i ? " checked" : ""}> Señor de la guerra</label>`;
  const taken = new Set(list.units.filter((x, j) => j !== i && x.enhancement).map((x) => x.enhancement));
  const opts = ENHANCEMENT_IDS.filter((id) => ENHANCEMENTS[id].faction === f && ENHANCEMENTS[id].who(ds) && !taken.has(id));
  if (!opts.length && !u.enhancement) return wl;
  const title = u.enhancement ? ENHANCEMENTS[u.enhancement].text : "Mejora del destacamento (Gladius o Flota de invasión), solo para personajes";
  return `<label class="reserve-pick" title="${title.replace(/"/g, "&quot;")}">Mejora <select data-enh="${f}|${i}"><option value="">—</option>`
    + opts.map((id) => `<option value="${id}"${u.enhancement === id ? " selected" : ""}>${ENHANCEMENTS[id].name} (+${ENHANCEMENTS[id].points})</option>`).join("") + `</select></label>` + wl;
}
