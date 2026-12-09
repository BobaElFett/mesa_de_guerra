import { DISEMBARK_NAME, disembarkMode, embarkOptions, load, passengers } from "../rules/transports";
import { CUNNING_UNITS, pendingDeploy, redeployBlocked } from "../rules/deployment";
import { ACTIONS, actionBlocked, actionChoices, ActionId } from "../rules/operations";
import { primaryAction } from "../rules/primaries";
import { previewAttacks, chance2d6, expectText } from "../rules/preview";
import { outcome } from "../rules/missions";
import { adjustingArrival, arrivalBlocked, ENEMY_ZONE_ROUND, groupDeepStrikes, reserveUnits, LAST_ARRIVAL_ROUND } from "../rules/reserves";
import { pieceW, pieceWeaponIds, unitCost, abilityLabel, withProfiles } from "../rules/datasheets";
import { isPsyker, powerOf, psychicBlocked } from "../rules/psychic";
import { CHOICE_NAME, hasStrat, STRAT_IDS, StratId, STRATAGEMS, stratBlocked, stratCost } from "../rules/stratagems";
import { formation, underCommand } from "../rules/leaders";
import { DOCTRINES, turnIndex } from "../rules/eleventh";
import { burrowBlocked, hasAutoReaction, inMinefield, restrained } from "../rules/swarm48";
import { homerOf, seedBlocked, wingedBlocked } from "../rules/abilities49";
import { shadowBlocked } from "../rules/eleventh";
import { acumenBlocked, ADAPTATION_IDS, ADAPTATIONS, adaptationOf, adaptationOpen, AdaptationId, doctrineAvailable, DOCTRINE_IDS, DoctrineId, ENHANCEMENTS } from "../rules/detachments";
import { CommandBus } from "../core/commands";
import { Faction, FACTIONS, GameState, RollRecord, TERRAIN, factionAt, playersOf, seatOf, factionDefAt } from "../core/state";
import { PHASES, PHASE_INFO, MAX_ROUNDS, Phase } from "../rules/turn";
import { DATASHEETS } from "../rules/datasheets";
import { allowance, flies, FLY_PENALTY, isEngaged, movedSoFar, MoveKind } from "../rules/movement";
import { shootingOptions, shootSteps } from "../rules/shooting";
import { chargeOptions, fightOptions, pendingChargers } from "../rules/melee";
import { belowHalf, inSynapse } from "../rules/morale";
import { Weapon, WEAPONS, Profile, UNIT_ABILITY_TEXT, unitPoints } from "../rules/datasheets";

/** Tamaño de la interfaz (#69): las posiciones en píxeles de pantalla, en las del panel ampliado. */
const uiZ = () => Number(getComputedStyle(document.documentElement).getPropertyValue("--ui")) || 1;

// Interfaz: turno, deshacer/rehacer, dados y medida al arrastrar.

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** En modo reglas, con una sola unidad seleccionada: su hoja y, en movimiento, cómo mueve. */
/** ¿Se ve la hoja de datos completa? (se recuerda mientras dura la sesión) */
let sheetOpen = true;
export function toggleSheet() { sheetOpen = !sheetOpen; }

function unitCard(s: GameState, selected: Set<string>): string {
  const units = [...new Set(s.pieces.filter((p) => selected.has(p.id)).map((p) => p.unit))];
  if (units.some((u) => !u)) return "";
  // Un líder con su escuadra: las dos fichas, la escuadra primero (el movimiento se elige en ella)
  if (units.length === 2) {
    const f = formation(s, units[0]!);
    if (f.length !== 2 || !f.includes(units[1]!)) return "";
    return singleCard(s, f[0]) + singleCard(s, f[1], true);
  }
  if (units.length !== 1) return "";
  return singleCard(s, units[0]!) + selectionHint(s, selected, units[0]!);
}

/** Cómo elegir y mover miniaturas sueltas (modo reglas). */
function selectionHint(s: GameState, selected: Set<string>, uid: string): string {
  if (!s.rulesMode) return "";
  const all = s.pieces.filter((p) => p.unit === uid);
  const picked = all.filter((p) => selected.has(p.id)).length;
  if (all.length < 2) return "";
  if (picked < all.length) return `<div class="sel-hint">Miniatura suelta: arrástrala sola. <span class="dim">Mayús+clic añade otra; clic en la mesa vacía o Esc, nada.</span></div>`;
  return `<div class="sel-hint dim">Clic otra vez en una miniatura para moverla sola (o <kbd>Alt</kbd>+clic).</div>`;
}

function singleCard(s: GameState, uid: string, inFormation = false): string {
  const unit = s.units.find((u) => u.id === uid);
  if (!unit) return "";
  const ds = DATASHEETS[unit.datasheet];
  const one = s.pieces.filter((p) => p.unit === uid);
  const P = one.length === 1 && one[0].bonusW ? { ...ds.profile, W: pieceW(ds, one[0]) } : ds.profile;   // Escudo de reliquia
  const alive = one.length;
  const badges = [
    unit.shocked ? `<span class="badge bad">Desmoralizada</span>` : "",
    belowHalf(s, uid) && !unit.shocked ? `<span class="badge warnb">A la mitad o menos</span>` : "",
    unit.faction === "swarm" && inSynapse(s, uid) ? `<span class="badge syn" title="${UNIT_ABILITY_TEXT.sinaptico.text}">En sinapsis</span>` : "",
    unit.faction === "legion" && s.rulesMode && s.doctrine ? `<span class="badge" title="${DOCTRINES[s.doctrine].text}">${DOCTRINES[s.doctrine].name}</span>` : "",
    unit.faction === "legion" && s.unitDoctrines?.[uid] ? `<span class="badge lead" title="Doctrina propia (Estrategia adaptativa o Perspicacia estratégica): ${DOCTRINES[s.unitDoctrines[uid]].text}">${DOCTRINES[s.unitDoctrines[uid]].name} (propia)</span>` : "",
    (() => { const a = adaptationOf(s, uid); return a ? `<span class="badge${s.unitAdaptations?.[uid] ? " lead" : ""}" title="Flota de invasión: ${ADAPTATIONS[a].text}">${ADAPTATIONS[a].name}</span>` : ""; })(),
    unit.enhancement ? `<span class="badge lead" title="${ENHANCEMENTS[unit.enhancement].text}">${ENHANCEMENTS[unit.enhancement].name}</span>` : "",
    unit.warlord ? `<span class="badge lead" title="Señor de la guerra${ds.abilities.includes("estratega") ? ": Estratega transhumano, 1 PM al empezar cada ronda" : ""}">Señor de la guerra</span>` : "",
    (unit.domeUntil ?? 0) > turnIndex(s) ? `<span class="badge lead" title="${UNIT_ABILITY_TEXT.cupula.text}">Cúpula 4+</span>` : "",
    leaderBadge(s, uid),
  ].join("");
  const F = FACTIONS[unit.faction];
  const pts = unitCost(unit);
  let html = `<div class="unit-card"><div class="uc-head"><b style="color:${F.color}">${ds.name}</b> <span class="dim">· ${alive}/${unit.startingModels} miniaturas${pts !== null ? ` · ${pts} pts` : ""}</span>`
    + ` <button class="sheet-toggle" data-toggle="sheet" title="Mostrar u ocultar la hoja de datos">${sheetOpen ? "Ocultar hoja" : "Hoja de datos"}</button>`
    + ` <button class="sheet-toggle" data-codex="${unit.datasheet}" title="Ver la unidad en el Códice">Códice</button></div>`
    + (badges ? `<div class="badges">${badges}</div>` : "")
    + statGrid(P);
  const actions = s.rulesMode ? phaseActions(s, uid, inFormation) : "";
  html += actions;
  if (sheetOpen) html += sheetDetails(s, uid);
  return html + "</div>";
}

function statGrid(P: Profile): string {
  const cells: [string, string][] = [["M", `${P.M}"`], ["R", `${P.T}`], ["Sv", `${P.Sv}+`], ...(P.Inv ? [["Inv", `${P.Inv}+`] as [string, string]] : []), ["H", `${P.W}`], ["L", `${P.Ld}+`], ["CO", `${P.OC}`]];
  return `<div class="stat-grid">${cells.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("")}</div>`;
}

/** Armas, habilidades, heridas por miniatura y lo hecho este turno. */
function sheetDetails(s: GameState, uid: string): string {
  const unit = s.units.find((u) => u.id === uid)!;
  const ds = DATASHEETS[unit.datasheet];
  const models = s.pieces.filter((p) => p.unit === uid);
  const leaderName = FACTIONS[unit.faction].leaderName;
  // Las armas que llevan de verdad (con equipo opcional, #63): cuántas miniaturas llevan cada una
  const carriers = new Map<string, { n: number; leader: boolean }>();
  for (const p of models.length ? models : [{ leader: false }]) for (const id of withProfiles(pieceWeaponIds(ds, p))) {
    const e = carriers.get(id) ?? { n: 0, leader: false };
    e.n++; if ((p as { leader?: boolean }).leader) e.leader = true;
    carriers.set(id, e);
  }
  const ids = models.length ? [...carriers.keys()] : withProfiles([...ds.weapons, ...(ds.leaderWeapons ?? [])]);
  let html = `<table class="wtable"><tr><th>Arma</th><th>Alc.</th><th>A</th><th>HP</th><th>F</th><th>FP</th><th>D</th></tr>`;
  for (const id of ids) {
    const w = WEAPONS[id];
    const c = carriers.get(id);
    const who = c && models.length > 1 && c.n < models.length ? ` <span class="dim">(${c.n === 1 && c.leader ? leaderName : `×${c.n}`})</span>` : "";
    const ab = weaponLine(w).match(/\((.*)\)$/)?.[1];
    html += `<tr><td>${w.name}${who}${ab ? `<div class="dim">${ab}</div>` : ""}</td><td>${w.range === "CC" ? "CC" : `${w.range}"`}</td><td>${w.attacks}</td><td>${w.skill ? `${w.skill}+` : "—"}</td><td>${w.strength}</td><td>${w.ap === 0 ? "0" : `−${-w.ap}`}</td><td>${w.damage}</td></tr>`;
  }
  html += `</table>`;
  if (unit.veteran) html += `<div class="abil"><div><b style="color:#e8b84a">Veterana:</b> sobrevivió a una batalla de la campaña; repite los 1 al herir.</div></div>`;
  if (ds.abilities.length) html += `<div class="abil">${ds.abilities.map((a) => `<div><b>${UNIT_ABILITY_TEXT[a].name}:</b> ${UNIT_ABILITY_TEXT[a].text}</div>`).join("")}</div>`;
  const hurt = models.filter((p) => (p.damage ?? 0) > 0);
  if (hurt.length) html += `<div class="dim">Heridas: ${hurt.map((p) => `${p.leader ? leaderName : p.id} ${pieceW(ds, p) - (p.damage ?? 0)}/${pieceW(ds, p)}`).join(" · ")}</div>`;
  if (s.rulesMode) {
    const t = s.turnLog, done: string[] = [];
    const mv = t.moves[uid];
    if (mv) done.push(mv.kind === "avanzar" ? `avanzó (+${mv.advance}")` : mv.kind === "retirarse" ? "se retiró" : `movió ${fmtIn(movedSoFar(s, uid))}`);
    if (t.shot?.[uid]?.length) done.push(`disparó (${t.shot[uid].map((w) => WEAPONS[w].name).join(", ")})`);
    const c = t.charges?.[uid];
    if (c) done.push(`cargó: ${c.roll} → ${c.success ? "en combate" : "falló"}`);
    if (t.fought?.includes(uid)) done.push("combatió");
    if (isEngaged(s, uid)) done.push("trabada");
    if (done.length) html += `<div class="dim">Este turno: ${done.join(" · ")}</div>`;
  }
  return html;
}

/** Botones y estado de la fase en curso (modo reglas). */
/** Líder unido a escuadra: con quién va y qué gana. */
function leaderBadge(s: GameState, uid: string): string {
  const cmd = underCommand(s, uid) ? `<span class="badge" title="${UNIT_ABILITY_TEXT.sabiduria.text}">Repite 1 al impactar</span>` : "";
  const f = formation(s, uid);
  if (f.length < 2) return cmd;
  const u = s.units.find((x) => x.id === uid)!;
  const names = f.filter((id) => id !== uid).map((id) => DATASHEETS[s.units.find((x) => x.id === id)!.datasheet].name).join(" y ");
  const sup = DATASHEETS[u.datasheet].support;
  return (u.attachedTo
    ? `<span class="badge lead" title="Se mueve y carga con su escuadra; no se le puede disparar mientras quede alguien en ella">${sup ? "Acompaña" : "Lidera"}: ${names}</span>`
    : `<span class="badge lead" title="Los personajes se mueven y cargan con la escuadra">Con ${names}</span>`) + cmd;
}

function phaseActions(s: GameState, uid: string, inFormation = false): string {
  const unit = s.units.find((u) => u.id === uid)!;
  const ds = DATASHEETS[unit.datasheet], P = ds.profile;
  let html = "";
  if (ds.transport) {
    const inside = passengers(s, uid).map((p) => DATASHEETS[s.units.find((x) => x.id === p)!.datasheet].name);
    html += `<div><span class="badge" title="Transporte (11.ª): caben ${ds.transport.capacity} de infantería de la Legión (sin armadura pesada, retrorreactores ni de abordaje)">Lleva ${load(s, uid)}/${ds.transport.capacity}</span>${inside.length ? ` <span class="dim">Dentro: ${inside.join(", ")}</span>` : ` <span class="dim">Vacío</span>`}</div>`;
  }
  // Astucia alienígena: redesplegar a la reserva estratégica
  if (s.phase === "despliegue" && s.redeploy && !s.redeploy.closed && s.deploy?.next === null && !redeployBlocked(s, uid) && formation(s, uid)[0] === uid)
    html += `<div><button data-redeploy="${uid}" title="${ENHANCEMENTS.astucia.text}">A la reserva (Astucia alienígena)</button></div>`;
  // Reacciones automáticas (oleadas, Horrores acechantes): el jugador puede desactivarlas
  if (s.rulesMode && !s.gameOver && hasAutoReaction(s, uid)) {
    const off = restrained(s, uid);
    html += `<div><label title="Líder bestial agresivo, Asalto abrasador y Horrores acechantes son opcionales: si lo desmarcas, la unidad no los hace."><input type="checkbox" data-restrain="${uid}"${off ? "" : " checked"}> Reaccionar sola (oleadas / apartarse)</label></div>`;
  }
  // Muerte desde abajo (11.ª, Raveners): se marca para volver a la reserva al acabar el turno del rival
  if (!burrowBlocked(s, uid) && !s.gameOver) html += `<div><button data-burrow="${uid}|${unit.burrow ? "" : "1"}"${unit.burrow ? ' class="on"' : ""} title="${UNIT_ABILITY_TEXT.muerteDesdeAbajo.text}">${unit.burrow ? "Volverá a la reserva al acabar el turno rival (anular)" : "Muerte desde abajo: volver a la reserva"}</button></div>`;
  if (s.phase === "movimiento" && inFormation) html += `<div class="dim">Mueve con su escuadra.</div>`;
  else if (s.phase === "movimiento" && unit.faction === factionAt(s, s.active) && !s.gameOver) {
    const mv = s.turnLog.moves[uid];
    const used = movedSoFar(s, uid), max = allowance(s, uid, mv);
    const engagedNow = isEngaged(s, uid);
    const fixed = mv?.kind === "avanzar" || used > 0.01 || !!mv?.arrived;
    const label: Record<MoveKind, string> = { normal: "Mueve", avanzar: "Avanza", retirarse: "Se retira" };
    html += mv?.arrived
      ? `<div>Acaba de llegar${adjustingArrival(s, uid) ? `. <span class="dim">Hasta acabar la fase puedes <b>recolocar sus miniaturas</b> arrastrándolas (siguen valiendo las condiciones de llegada).</span>` : "."}</div>`
      : mv
      ? `<div>${label[mv.kind]}${mv.fly ? " volando" : ""}${mv.kind === "avanzar" ? ` (${allowance(s, uid, undefined)}" + ${mv.advance}"${mv.fly ? " − 2\"" : ""})` : ""}: <b>${fmtIn(used)}</b> de ${fmtIn(max)}</div>`
      : `<div class="dim">${engagedNow ? "Trabada: solo puede retirarse o quedarse quieta." : "Elige cómo mueve, o arrástrala para un movimiento normal."}</div>`;
    if (!fixed) {
      const b = (k: MoveKind, text: string, on: boolean, fly = false) =>
        `<button data-move="${k}" data-unit="${uid}"${fly ? ' data-fly="1"' : ""}${on ? "" : " disabled"}${mv?.kind === k && !!mv.fly === fly ? ' class="on"' : ""}${fly ? ' title="Surca los cielos: 2&quot; menos, pero pasa por encima de miniaturas y escenografía"' : ""}>${text}</button>`;
      const M = allowance(s, uid, undefined);
      const mined = inMinefield(s, uid);   // Biocampo de minas (11.ª): no puede avanzar
      html += `<div class="move-btns">${b("normal", `Mover ${M}"`, !engagedNow)}${b("avanzar", "Avanzar +D6", !engagedNow && !mined)}${b("retirarse", "Retirarse", engagedNow)}</div>`;
      if (flies(s, uid)) html += `<div class="move-btns">${b("normal", `Volar ${Math.max(0, M - FLY_PENALTY)}"`, !engagedNow, true)}${b("avanzar", "Avanzar volando", !engagedNow && !mined, true)}${b("retirarse", "Retirarse volando", engagedNow, true)}</div>`;
      if (mined) html += `<div class="dim">Biocampo de minas: a 6" o menos de unas Spore Mines no puede avanzar (ni acabar un avance).</div>`;
    }
    const dis = s.turnLog.disembarked?.[uid];
    if (dis) html += `<div class="dim">Ha desembarcado (${DISEMBARK_NAME[dis]})${dis === "tactico" ? ": ahora hace su movimiento normal o de avance" : ": este turno ya no mueve ni carga"}.</div>`;
    // Transportes (11.ª): embarcar tras moverse; y si es un transporte, bajar a los de dentro
    const eo = embarkOptions(s, uid);
    if (eo.transports.length) html += `<div class="move-btns">${eo.transports.map((t) => `<button data-embark-to="${uid}|${t}" title="Toda la unidad está a 3&quot; o menos: sube con sus personajes">Embarcar en ${DATASHEETS[s.units.find((x) => x.id === t)!.datasheet].name}</button>`).join("")}</div>`;
    if (ds.transport) for (const p of passengers(s, uid)) {
      const m = disembarkMode(s, p);
      const n = DATASHEETS[s.units.find((x) => x.id === p)!.datasheet].name;
      html += `<div class="move-btns"><button data-disembark="${p}"${m.mode ? "" : ` disabled title="${(m.blocked ?? "").replace(/"/g, "&quot;")}"`}${m.mode ? ` title="${m.mode === "rapido" ? "El transporte ha movido: baja a 3&quot; y ya no mueve ni carga este turno" : m.mode === "tactico" ? "El transporte está quieto: baja a 3&quot; y luego hace su movimiento" : "No cabe sin trabarse: baja a 6&quot;, tirada de peligro, acobardada y sin cargar"}"` : ""}>Desembarcar ${n}${m.mode ? ` (${DISEMBARK_NAME[m.mode]})` : ""}</button></div>`;
    }
    if (mv?.kind === "avanzar") html += `<div class="dim">Tras avanzar no dispara (salvo armas de Asalto) ni carga${ds.abilities.includes("rapidez") ? " (Rapidez: esta sí puede cargar)" : ""}.</div>`;
    if (mv?.kind === "retirarse") html += `<div class="dim">Tras retirarse no dispara ni carga este turno.</div>`;
  }
  if (s.phase === "disparo" && unit.faction === factionAt(s, s.active) && !s.gameOver) {
    const o = shootingOptions(s, uid);
    if (o.blocked) html += `<div class="dim">${o.blocked}</div>`;
    if (!o.weapons.length) html += `<div class="dim">Sin armas a distancia.</div>`;
    // Armas, en una línea cada una; los objetivos, debajo, con las bajas esperadas (#127)
    html += `<div class="weapon">${o.weapons.map((w) => `<div${w.fired ? ' class="dim"' : ""}><b>${w.weapon.name}</b> <span class="dim">${weaponLine(w.weapon)} · ${w.carriers.length}×${w.deck ? ` (${w.deck === w.carriers.length ? "" : `${w.deck} `}de la plataforma de tiro)` : ""}${w.fired ? " · ya disparó" : w.blocked ? ` · ${w.blocked}` : ""}</span></div>`).join("")}</div>`;
    if (!o.blocked && o.weapons.some((w) => !w.fired && !w.blocked)) {
      const ids = o.weapons.map((w) => w.weapon.id);
      const rows = s.units.filter((e) => e.faction !== unit.faction && s.pieces.some((p) => p.unit === e.id)).map((e) => {
        const steps = shootSteps(s, uid, e.id, ids);
        if (!steps.length) return null;
        const pv = previewAttacks(s, steps, 120);
        const d = Math.min(...steps.map((st) => st.extra.distance ?? 99));
        return { e: e.id, kills: pv.kills, html: `<div class="shoot-row"><button data-aim="${e.id}" data-target="${e.id}">${DATASHEETS[e.datasheet].name}</button> <span class="dim">${fmtIn(d)}${steps.some((st) => st.extra.cover) ? " · cobertura" : ""} · ${expectText(pv.kills, pv.damage, DATASHEETS[e.datasheet].profile.W)}</span></div>` };
      }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.kills - a.kills);
      html += rows.length ? `<div class="dim" style="margin-top:4px">Objetivos (clic para apuntar):</div>${rows.map((r) => r.html).join("")}` : `<div class="dim">Ningún enemigo a tiro.</div>`;
    }
  }
  if (s.phase === "carga" && !s.gameOver) {
    const o = chargeOptions(s, uid);
    if (o.done) {
      const c = o.done;
      const tName = DATASHEETS[s.units.find((u) => u.id === c.target)!.datasheet].name;
      html += `<div>Carga a ${tName}: 2D6 = <b>${c.roll}</b> (necesitaba ${c.need}) → ${c.success ? `<b class="ok">¡en combate!</b>` : `<b class="bad">falla</b>`}</div>`;
    } else if (unit.faction === factionAt(s, s.active)) {
      if (o.blocked) html += `<div class="dim">${o.blocked}</div>`;
      else if (!o.targets.length) html += `<div class="dim">No hay enemigos.</div>`;
      else for (const t of o.targets) {
        const p = chance2d6(t.need, hasStrat(s, "repeticion", uid));
        html += `<div class="shoot-row"><button data-aim="${t.unit}" data-target="${t.unit}"${t.blocked ? " disabled" : ""}>${t.name}</button> <span class="dim">${fmtIn(t.distance)}${t.blocked ? ` · ${t.blocked}` : ` · ${t.need}+ en 2D6 · ${Math.round(p * 100)} %`}</span></div>`;
      }
    }
  }
  if (s.phase === "combate" && !s.gameOver) {
    const o = fightOptions(s, uid);
    const ds2 = DATASHEETS[unit.datasheet];
    const melee = [...new Set(s.pieces.filter((p) => p.unit === uid).flatMap((p) => pieceWeaponIds(ds2, p)))].map((id) => WEAPONS[id]).filter((w) => w.range === "CC");
    html += `<div class="weapon">${melee.map((w) => `<b>${w.name}</b> <span class="dim">${weaponLine(w)}</span>`).join("<br>")}</div>`;
    if (o.fought) html += `<div class="dim">Ya ha combatido.</div>`;
    else if (o.blocked && !o.targets.length) html += `<div class="dim">${o.blocked}</div>`;
    else {
      if (o.blocked) html += `<div class="dim">${o.blocked}</div>`;
      if (o.overrun) html += `<div class="dim" title="11.ª, 12.06: podía combatir (estaba trabada al empezar la fase o ha cargado) pero ya no está trabada">Combate arrollador: se agrupa hasta 3" hacia un enemigo a 5" o menos y golpea si llega.</div>`;
      for (const t of o.targets) html += `<div class="shoot-row"><button data-aim="${t.unit}" data-target="${t.unit}"${o.blocked ? " disabled" : ""}>Combatir contra ${t.name}…</button></div>`;
    }
    const first = pendingChargers(s);
    if (first.length && !first.includes(uid)) html += `<div class="dim">Pendientes de combatir primero: ${first.map((u) => DATASHEETS[s.units.find((x) => x.id === u)!.datasheet].name).join(", ")}.</div>`;
  }
  // Fase 49: Enjambre alado, Sembrar minas y Munición y ópticas especiales
  if (s.phase === "disparo" && unit.faction === factionAt(s, s.active) && !s.gameOver && s.rulesMode) {
    if (ds.abilities.includes("enjambreAlado")) {
      const why = wingedBlocked(s, uid);
      html += s.turnLog.wingedNow === uid ? `<div class="dim">Enjambre alado: arrastra la unidad hasta 6" (ya no carga este turno).</div>`
        : `<div><button data-winged="${uid}"${why ? ` disabled title="${why}"` : ` title="${UNIT_ABILITY_TEXT.enjambreAlado.text}"`}>Enjambre alado: mover 6"</button></div>`;
    }
    if (ds.abilities.includes("sembrarMinas")) {
      const why = seedBlocked(s, uid);
      html += `<div><button data-seed="${uid}"${why ? ` disabled title="${why}"` : ` title="${UNIT_ABILITY_TEXT.sembrarMinas.text}"`}>Sembrar minas (en vez de disparar)</button></div>`;
    }
  }
  if (ds.abilities.includes("opticasEspeciales") && s.rulesMode && !s.gameOver)
    html += `<div title="${UNIT_ABILITY_TEXT.opticasEspeciales.text}">Ópticas: <button data-optics="${uid}|"${unit.opticsMark ? "" : ' class="on"'}>Ignorar cobertura</button> <button data-optics="${uid}|1"${unit.opticsMark ? ' class="on"' : ""}>Marcar (+6" detección)</button></div>`;
  if (s.phase === "disparo" && isPsyker(s, uid) && unit.faction === factionAt(s, s.active) && !s.gameOver) {
    const why = psychicBlocked(s, uid);
    html += `<div class="strats"><span class="badge${why ? "" : " lead"}" title="${"Poder psíquico"}">${powerOf(s, uid).name}: ${why ?? "haz clic en el enemigo"}</span></div>`;
  }
  html += actionButtons(s, uid);
  html += stratButtons(s, uid);
  return html;
}

/** Acción de la misión primaria (11.ª): en la fase de disparo de su bando. */
function actionButtons(s: GameState, uid: string): string {
  const unit = s.units.find((u) => u.id === uid)!;
  const p = seatOf(s, unit.faction) as 0 | 1;
  const id = primaryAction(s, p);
  if (!id || s.gameOver || p !== s.active) return "";
  const run = (s.turnLog.actions ?? []).find((r) => formation(s, uid).includes(r.unit));
  const a = ACTIONS[id];
  if (run) {
    const st = run.state === "hecha" ? "hecha" : run.state === "fallida" ? "fallida" : "en curso: no dispara ni carga";
    return `<div class="strats"><span class="badge lead" title="${a.text}">Acción ${ACTIONS[run.id].name}: ${st}</span></div>`;
  }
  if (s.phase !== "disparo") return "";
  const why = actionBlocked(s, uid, id);
  if (why) return `<div class="strats"><span class="badge" title="${a.text}">Acción ${a.name}: ${why}</span></div>`;
  const opts = actionChoices(s, uid, id);
  if (!opts.length) return `<div class="strats"><span class="badge" title="${a.text}">Acción ${a.name}: otra unidad ya la hace ahí</span></div>`;
  return `<div class="strats">` + opts.map((c) =>
    `<button data-action="${id}|${uid}|${c.objective ?? ""}|${c.area ?? ""}|${c.target ?? ""}" title="${a.text} Mientras la hace, este turno no dispara ni carga.">Acción ${a.name}: ${c.label}</button>`).join("") + `</div>`;
}

/** Estratagemas de la fase en curso para esta unidad (solo en el turno de su bando). */
function stratButtons(s: GameState, uid: string): string {
  const unit = s.units.find((u) => u.id === uid)!;
  if (s.gameOver) return "";
  const mine = unit.faction === factionAt(s, s.active);
  // 11.ª: en el turno del rival solo las de «rival» o «ambos» (las de ventana van en su diálogo)
  const list = STRAT_IDS.filter((id) => STRATAGEMS[id].phase === s.phase && !STRATAGEMS[id].window
    && (STRATAGEMS[id].turn === "ambos" || (STRATAGEMS[id].turn === "propio") === mine)
    && (!STRATAGEMS[id].faction || STRATAGEMS[id].faction === unit.faction));
  if (!list.length) return "";
  return `<div class="strats">` + list.map((id) => {
    const st = STRATAGEMS[id];
    if (hasStrat(s, id, uid)) return `<span class="badge lead" title="${st.text}">${st.name} activa</span>`;
    const why = stratBlocked(s, id, uid);
    if (st.needsTarget) return `<span class="badge" title="${st.text}${why ? ` — ${why}` : ""}">${st.name} · ${stratCost(s, id, uid)} PM: ${why ?? "haz clic en el enemigo"}</span>`;
    // Con opciones (doctrina, hiperadaptación): un botón por opción
    if (st.choices) return st.choices.filter((c) => !(id === "imperativo" && c === s.adaptation)).map((c) =>
      `<button data-strat="${id}|${uid}|${c}"${why ? " disabled" : ""} title="${st.text}${why ? ` — ${why}` : ""}">${st.name}: ${CHOICE_NAME[c]} · ${stratCost(s, id, uid)} PM</button>`).join(" ");
    return `<button data-strat="${id}|${uid}"${why ? " disabled" : ""} title="${st.text}${why ? ` — ${why}` : ""}">${st.name} · ${stratCost(s, id, uid)} PM</button>`;
  }).join(" ") + `</div>`;
}

const fmtIn = (v: number) => `${v.toFixed(1).replace(".", ",")}"`;

/** Perfil corto de un arma: 24" A2 3+ F5 FP−1 Daño 1 (Ráfaga 1, Asalto). */
export function weaponLine(w: Weapon): string {
  const ab = w.abilities.map(abilityLabel);
  return `${w.range === "CC" ? "CC" : `${w.range}"`} A${typeof w.attacks === "number" ? w.attacks : ` ${w.attacks}`} ${w.skill ? `${w.skill}+` : "—"} F${w.strength} FP${w.ap === 0 ? "0" : `−${-w.ap}`} Daño ${w.damage}${ab.length ? ` (${ab.join(", ")})` : ""}`;
}

export interface HudActions {
  toggleGrid(): boolean;
  toggleTopDown(): boolean;
  newTable(): void;
}

export class Hud {
  private diceCount = 5;
  private confirmNew = 0;

  constructor(private bus: CommandBus, private actions: HudActions) {
    $("undo").addEventListener("click", () => this.onUndo());
    $("redo").addEventListener("click", () => bus.redo());
    $("end-turn").addEventListener("click", () => this.advance());
    $("mode").addEventListener("click", () => bus.dispatch({ type: "setRulesMode", on: !bus.state.rulesMode }));
    $("sel").addEventListener("click", (e) => {
      const any = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
      const d = any?.dataset;
      const actor = d ? (d.unit ?? d.shoot?.split("|")[0] ?? d.charge?.split("|")[0] ?? d.fight?.split("|")[0] ?? d.strat?.split("|")[1]) : undefined;
      if (actor && !this.canAct(actor)) return;
      const em = (e.target as HTMLElement).closest("button[data-embark-to]") as HTMLButtonElement | null;
      if (em && !em.disabled) { const [u, t] = em.dataset.embarkTo!.split("|"); this.onEmbark(u, t); return; }
      const de = (e.target as HTMLElement).closest("button[data-disembark]") as HTMLButtonElement | null;
      if (de && !de.disabled) { this.onDisembark(de.dataset.disembark!); return; }
      const b = (e.target as HTMLElement).closest("button[data-move]") as HTMLButtonElement | null;
      if (b && !b.disabled) this.onDeclareMove(b.dataset.unit!, b.dataset.move as MoveKind, !!b.dataset.fly);
      if ((e.target as HTMLElement).closest("button[data-toggle=sheet]")) { toggleSheet(); this.onSheetToggle(); return; }
      const cx = (e.target as HTMLElement).closest("button[data-codex]") as HTMLButtonElement | null;
      if (cx) { this.onCodex(cx.dataset.codex!); return; }
      const sh = (e.target as HTMLElement).closest("button[data-shoot]") as HTMLButtonElement | null;
      if (sh && !sh.disabled) { const [u, w, t] = sh.dataset.shoot!.split("|"); this.onShoot(u, w, t); }
      const ch = (e.target as HTMLElement).closest("button[data-charge]") as HTMLButtonElement | null;
      if (ch && !ch.disabled) { const [u, t] = ch.dataset.charge!.split("|"); this.onCharge(u, t); }
      const fi = (e.target as HTMLElement).closest("button[data-fight]") as HTMLButtonElement | null;
      if (fi && !fi.disabled) { const [u, t] = fi.dataset.fight!.split("|"); this.onFight(u, t); }
      const am = (e.target as HTMLElement).closest("button[data-aim]") as HTMLButtonElement | null;
      if (am && !am.disabled) this.onAim(am.dataset.aim!);
      const rd = (e.target as HTMLElement).closest("button[data-redeploy]") as HTMLButtonElement | null;
      if (rd && this.canAct(rd.dataset.redeploy!)) bus.dispatch({ type: "redeployReserve", unit: rd.dataset.redeploy! });
      const rs = (e.target as HTMLElement).closest("input[data-restrain]") as HTMLInputElement | null;
      if (rs && this.canAct(rs.dataset.restrain!)) bus.dispatch({ type: "restrain", unit: rs.dataset.restrain!, on: !rs.checked });
      const wg = (e.target as HTMLElement).closest("button[data-winged]") as HTMLButtonElement | null;
      if (wg && !wg.disabled) bus.dispatch({ type: "winged", unit: wg.dataset.winged! });
      const sd = (e.target as HTMLElement).closest("button[data-seed]") as HTMLButtonElement | null;
      if (sd && !sd.disabled) bus.dispatch({ type: "seedMines", unit: sd.dataset.seed! });
      const op = (e.target as HTMLElement).closest("button[data-optics]") as HTMLButtonElement | null;
      if (op) { const [u, m] = op.dataset.optics!.split("|"); bus.dispatch({ type: "optics", unit: u, mark: m === "1" }); }
      const bw = (e.target as HTMLElement).closest("button[data-burrow]") as HTMLButtonElement | null;
      if (bw) { const [u, on] = bw.dataset.burrow!.split("|"); bus.dispatch({ type: "burrow", unit: u, on: on === "1" }); }
      const st = (e.target as HTMLElement).closest("button[data-strat]") as HTMLButtonElement | null;
      if (st && !st.disabled) { const [id, u, choice] = st.dataset.strat!.split("|"); bus.dispatch({ type: "stratagem", id: id as StratId, unit: u, ...(choice ? { choice } : {}) }); }
      const ac = (e.target as HTMLElement).closest("button[data-action]") as HTMLButtonElement | null;
      if (ac && !ac.disabled) {
        const [id, u, objective, area, target] = ac.dataset.action!.split("|");
        bus.dispatch({ type: "startAction", unit: u, action: id as ActionId, objective: objective || undefined, area: area || undefined, target: target || undefined });
      }
    });
    $("reserves").addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest("button[data-arrive]") as HTMLButtonElement | null;
      if (b && !b.disabled) this.onArrive(b.dataset.arrive!);
      const d = (e.target as HTMLElement).closest("button[data-doctrine]") as HTMLButtonElement | null;
      if (d && !d.disabled) bus.dispatch({ type: "setDoctrine", doctrine: (d.dataset.doctrine || null) as DoctrineId | null });
      if ((e.target as HTMLElement).closest("button[data-shadow]")) bus.dispatch({ type: "shadow" });
      const hm = (e.target as HTMLElement).closest("button[data-homer]") as HTMLButtonElement | null;
      if (hm) this.onHomer(hm.dataset.homer!);
      const ac = (e.target as HTMLElement).closest("button[data-acumen]") as HTMLButtonElement | null;
      if (ac) { const [u, dd] = ac.dataset.acumen!.split("|"); bus.dispatch({ type: "unitDoctrine", unit: u, doctrine: (dd || null) as DoctrineId | null }); }
      const ig = (e.target as HTMLElement).closest("button[data-ingress]") as HTMLButtonElement | null;
      if (ig) this.onIngress(ig.dataset.ingress as "place" | "cancel" | "homer");
      const ro = (e.target as HTMLElement).closest("button[data-role]") as HTMLButtonElement | null;
      if (ro && !ro.disabled) bus.dispatch({ type: "chooseRole", attack: ro.dataset.role === "attack" });
      const dp = (e.target as HTMLElement).closest("button[data-deploy]") as HTMLButtonElement | null;
      if (dp && !dp.disabled) this.onDeploy(dp.dataset.deploy as "confirm" | "rest");
      const a = (e.target as HTMLElement).closest("button[data-adapt]") as HTMLButtonElement | null;
      if (a && !a.disabled) bus.dispatch({ type: "setAdaptation", adaptation: a.dataset.adapt as AdaptationId });
    });
    $("sel").addEventListener("mouseover", (e) => {
      const b = (e.target as HTMLElement).closest("button[data-target]") as HTMLButtonElement | null;
      this.onTargetHover(b ? b.dataset.target! : null);
    });
    $("sel").addEventListener("mouseleave", () => this.onTargetHover(null));
    $("grid").addEventListener("click", () => $("grid").classList.toggle("on", actions.toggleGrid()));
    $("topdown").addEventListener("click", () => $("topdown").classList.toggle("on", actions.toggleTopDown()));
    $("new").addEventListener("click", () => {
      const now = performance.now();
      if (this.confirmNew > 0 && now - this.confirmNew < 3000) {
        this.confirmNew = 0;
        $("new").textContent = "Nueva mesa";
        actions.newTable();
      } else {
        this.confirmNew = now;
        $("new").textContent = "¿Seguro? Otra vez";
        setTimeout(() => { if (this.confirmNew === now) { this.confirmNew = 0; $("new").textContent = "Nueva mesa"; } }, 3000);
      }
    });
    $("dice-minus").addEventListener("click", () => this.setCount(this.diceCount - 1));
    $("dice-plus").addEventListener("click", () => this.setCount(this.diceCount + 1));
    $("roll").addEventListener("click", () => bus.dispatch({ type: "roll", count: this.diceCount, sides: 6 }));
    for (const b of document.querySelectorAll<HTMLButtonElement>("button")) {
      b.addEventListener("mouseup", () => b.blur());   // que Espacio no vuelva a pulsar el botón
    }
    this.setCount(this.diceCount);
  }

  private setCount(n: number) {
    this.diceCount = Math.max(1, Math.min(40, n));
    $("dice-count").textContent = String(this.diceCount);
    $("roll").textContent = `Tirar ${this.diceCount}D6`;
  }

  rollMore(delta: number) { this.setCount(this.diceCount + delta); }
  rollNow() { this.bus.dispatch({ type: "roll", count: this.diceCount, sides: 6 }); }

  /** Intro / botón: siguiente fase en modo reglas; siguiente turno en mesa libre. */
  /** Lo que queda por hacer en la fase (lo pone main, que sabe qué bandos manda el jugador). */
  guideText: () => string | null = () => null;
  /** ¿Puede el jugador dar órdenes a esta unidad? (no a las de la IA) */
  canAct: (unit: string) => boolean = () => true;
  /** Antes de pasar de fase o de turno; false lo impide. */
  beforeAdvance: () => boolean = () => true;

  advance() {
    if (!this.beforeAdvance()) return;
    this.bus.dispatch(this.bus.state.rulesMode ? { type: "nextPhase" } : { type: "endTurn" });
  }

  render(s: GameState) {
    const f = FACTIONS[factionAt(s, s.active)];
    const who = f.of.replace(f.name.replace(/^(El|La|Los|Las) /, ""), `<b style="color:${f.color}">$&</b>`);
    const rounds = s.rulesMode ? `${s.turn}/${MAX_ROUNDS}` : `${s.turn}`;
    const deploying = s.phase === "despliegue" && !s.gameOver;
    const res = outcome(s);
    const endText = !s.mission ? "5 rondas jugadas"
      : res.winner ? `gana ${FACTIONS[res.winner].name.replace(/^(.*)$/, `<b style="color:${FACTIONS[res.winner].color}">$1</b>`)} ${res.vp[0]}–${res.vp[1]}` : `empate ${res.vp[0]}–${res.vp[1]}`;
    $("turn-text").innerHTML = s.gameOver ? `<b>Fin de la partida</b> · ${endText}`
      : deploying ? (s.deploy ? (s.roleChoice !== undefined ? `<b>Despliegue</b> · ¿quién ataca?` : s.deploy.next === null ? `<b>Despliegue</b> · terminado` : `<b>Despliegue</b> · coloca ${factionDefAt(s, s.deploy.next).the}`) : `<b>Despliegue</b> · los dos bandos colocan`) : `Ronda ${rounds} · Turno ${who}`;
    $("mode").textContent = s.rulesMode ? "Modo reglas" : "Mesa libre";
    $("mode").classList.toggle("on", s.rulesMode);
    const btn = $<HTMLButtonElement>("end-turn");
    btn.textContent = deploying ? "Empezar partida" : s.rulesMode ? (s.phase === "combate" ? "Terminar turno" : "Siguiente fase") : "Pasar turno";
    // Despliegue alterno: no se puede empezar hasta que estén todas colocadas
    const deployPending = deploying && !!s.deploy && (s.roleChoice !== undefined || s.deploy.next !== null);
    btn.disabled = s.gameOver || deployPending;
    btn.title = deployPending ? "Antes hay que acabar de desplegar las dos listas" : "";
    const bot = $<HTMLButtonElement>("bot-phase");
    bot.hidden = !s.rulesMode;
    bot.disabled = s.gameOver;
    const phases = $("phases");
    phases.hidden = !s.rulesMode;
    if (s.rulesMode) {
      phases.innerHTML = (deploying ? [<Phase>"despliegue", ...PHASES] : PHASES).map((p) => `<span class="ph${p === s.phase && !s.gameOver ? " now" : ""}">${PHASE_INFO[p].name}</span>`).join("")
        + `<span class="cp" title="Puntos de mando">PM <b style="color:${FACTIONS[factionAt(s, 0)].color}">${s.cp[0]}</b> · <b style="color:${FACTIONS[factionAt(s, 1)].color}">${s.cp[1]}</b></span>`
        + (s.mission ? `<span class="cp" title="Puntos de victoria">PV <b style="color:${FACTIONS[factionAt(s, 0)].color}">${res.vp[0]}</b> · <b style="color:${FACTIONS[factionAt(s, 1)].color}">${res.vp[1]}</b></span>` : "");
      const guide = s.gameOver ? null : this.guideText();
      $("phase-hint").innerHTML = s.gameOver ? "Partida terminada. Deshacer (Ctrl+Z) vuelve atrás; Nueva mesa empieza otra."
        : s.phase === "despliegue" && s.deploy ? "Despliegue alterno (11.ª): una unidad cada vez, empezando el defensor; las reservas no se colocan. Cuando estén todas, Empezar partida tira quién juega primero."
        : PHASE_INFO[s.phase].hint + (guide ? `<br><b class="guide">${guide}</b>` : "");
    }
    $("phase-hint").hidden = !s.rulesMode;
    this.renderReserves(s);
    ($("undo") as HTMLButtonElement).disabled = !this.bus.canUndo;
    ($("redo") as HTMLButtonElement).disabled = !this.bus.canRedo;

    const last = s.rolls.at(-1);
    $("dice-result").innerHTML = last ? rollHtml(s, last, true) : `<span class="dim">Sin tiradas todavía</span>`;
    $("dice-history").innerHTML = s.rolls.slice(-6, -1).reverse()
      .map((r) => `<li>${rollHtml(s, r, false)}</li>`).join("");
  }

  /** Unidades en reserva: en el despliegue, solo se avisa; en el movimiento, botón «Llegar». */
  private renderReserves(s: GameState) {
    const el = $("reserves");
    const list = s.rulesMode && !s.gameOver ? reserveUnits(s) : [];
    const det = this.ingressBar(s) + this.deployBar(s) + this.detachmentChoices(s);
    if (!list.length && !det) { el.hidden = true; el.innerHTML = ""; return; }
    if (!list.length) { if (el.innerHTML !== det) el.innerHTML = det; el.hidden = false; return; }
    const name = (u: (typeof list)[number]) => `<b style="color:${FACTIONS[u.faction].color}">${DATASHEETS[u.datasheet]?.name ?? u.datasheet}</b>`;
    let html = "";
    if (s.phase === "despliegue") {
      html = `<span>En reserva (llegan desde la ronda 2): ${list.map(name).join(", ")}</span>`;
    } else {
      const mine = list.filter((u) => u.faction === factionAt(s, s.active) && this.canAct(u.id));
      const ready = mine.filter((u) => !arrivalBlocked(s, u.id));
      if (ready.length) {
        html = `<span>En reserva${s.turn === LAST_ARRIVAL_ROUND ? ` (<b class="warn">última ronda: si no llegan, se pierden</b>)` : ""}:</span> `
          + ready.map((u) => `<button data-arrive="${u.id}" title="Elige en la mesa dónde llega: a más de 8&quot; de todo enemigo${groupDeepStrikes(s, u.id) ? "" : ", entera a 6&quot; o menos de un borde" + (s.turn < ENEMY_ZONE_ROUND ? " y fuera de la zona rival" : "")}">Llegar: ${DATASHEETS[u.datasheet]?.name ?? u.datasheet}</button>`).join(" ");
      } else {
        html = `<span class="dim">En reserva: ${list.map(name).join(", ")}</span>`;
      }
    }
    html = det + html;
    if (el.innerHTML !== html) el.innerHTML = html;
    el.hidden = false;
  }

  /** Llegada rápida pendiente (11.ª): colocarla o renunciar (se devuelve el PM). */
  private ingressBar(s: GameState): string {
    const pi = s.pendingIngress;
    if (!pi) return "";
    const u = s.units.find((x) => x.id === pi.unit);
    if (!u) return "";
    const name = DATASHEETS[u.datasheet].name;
    if (pi.kind === "semillas") {
      if (!this.controls(u.faction)) return `<div class="deploy-bar">Sembrar minas: el rival coloca sus Spore Mines…</div>`;
      return `<div class="deploy-bar">Sembrar minas: haz clic en la mesa donde caen las <b>${name}</b> (a 48" o menos de los Biovores, a más de 8" de los enemigos). <button data-ingress="place">Colocar</button> <button data-ingress="cancel" title="No se siembran">Renunciar</button></div>`;
    }
    if (!this.controls(u.faction)) return `<div class="deploy-bar">Llegada rápida: el rival coloca ${name}…</div>`;
    const me = seatOf(s, u.faction);
    const homer = !pi.homer && homerOf(s, u.id) && s.cp[me] >= 1 ? ` <button data-ingress="homer" title="1 PM más: llega a 3&quot; de su baliza">Junto a la baliza (+1 PM)</button>` : "";
    return `<div class="deploy-bar">Llegada rápida: haz clic en la mesa donde llega <b>${name}</b>${pi.homer ? " (a 3\" de su baliza)" : ""}. <button data-ingress="place">Colocar</button>${homer} <button data-ingress="cancel" title="No llega ahora y se devuelve lo pagado">Renunciar</button></div>`;
  }
  onIngress: (what: "place" | "cancel" | "homer") => void = () => {};
  /** Baliza de teletransporte: elegir en la mesa dónde va. */
  onHomer: (unit: string) => void = () => {};

  /** Despliegue alterno (11.ª): a quién le toca, cuántas quedan y, si te toca, confirmar o dejar el resto. */
  private deployBar(s: GameState): string {
    const d = s.deploy;
    if (!d || !s.rulesMode || s.gameOver || s.phase !== "despliegue") return "";
    if (s.roleChoice !== undefined) {
      const w = factionAt(s, s.roleChoice);
      const who = `<b style="color:${FACTIONS[w].color}">${FACTIONS[w].name}</b>`;
      if (!this.controls(w)) return `<div class="deploy-bar">${who} ganó la tirada de atacante y elige si ataca o defiende…</div>`;
      return `<div class="deploy-bar">Has ganado la tirada de atacante, ${who}: ¿atacas o defiendes? El defensor despliega primero; el atacante, después (ve dónde ha puesto el rival cada unidad).`
        + ` <button data-role="attack">Atacar</button> <button data-role="defend">Defender</button></div>`;
    }
    const n = [pendingDeploy(s, 0).length, pendingDeploy(s, 1).length];
    const left = `quedan <b style="color:${FACTIONS[factionAt(s, 0)].color}">${n[0]}</b> · <b style="color:${FACTIONS[factionAt(s, 1)].color}">${n[1]}</b>`;
    if (d.next === null && s.redeploy && !s.redeploy.closed) {
      const r = s.redeploy, f = factionAt(s, r.player), left = CUNNING_UNITS - r.units.length;
      const who = `<b style="color:${FACTIONS[f].color}">${FACTIONS[f].name}</b>`;
      if (!this.controls(f)) return `<div class="deploy-bar">Astucia alienígena: ${who} puede redesplegar unidades…</div>`;
      return `<div class="deploy-bar"><b>Astucia alienígena</b>: ${who}, puedes redesplegar ${left} unidad${left === 1 ? "" : "es"} más: arrástralas en tu zona o, en su panel, «A la reserva». Pulsa «Empezar partida» cuando acabes.</div>`;
    }
    if (d.next === null) return `<div class="deploy-bar"><b>Despliegue terminado.</b> Pulsa «Empezar partida»: se tira quién juega primero.</div>`;
    const f = factionAt(s, d.next);
    const who = `<b style="color:${FACTIONS[f].color}">${FACTIONS[f].name}</b>`;
    if (!this.controls(f)) return `<div class="deploy-bar">Despliegue alterno: coloca ${who} (${left}).</div>`;
    return `<div class="deploy-bar">Despliegue alterno: te toca, ${who} (${left}). Arrastra una unidad a su sitio, déjala seleccionada y confírmala.`
      + ` <button data-deploy="confirm">Confirmar la unidad seleccionada</button> <button data-deploy="rest" title="Tus unidades que quedan se confirman donde están, una en cada turno tuyo">Dejar el resto como están</button></div>`;
  }

  /** ¿Lleva este bando quien está en esta pantalla? (sin avisos; lo pone main) */
  controls: (f: Faction) => boolean = () => true;
  onDeploy: (what: "confirm" | "rest") => void = () => {};

  /** Doctrina de la Legión (en su mando) e hiperadaptación del Enjambre (en la ronda 1). */
  private detachmentChoices(s: GameState): string {
    if (!s.rulesMode || s.gameOver) return "";
    const can = (f: Faction) => this.controls(f);   // sin avisos (canAct avisa en cada pintado)
    let html = "";
    if (factionAt(s, s.active) === "legion" && s.phase === "mando" && can("legion")) {
      html += `<span title="Disciplina del Códice: cada doctrina una vez por partida y una de ellas dos veces">Doctrina:</span> `
        + DOCTRINE_IDS.map((d) => `<button data-doctrine="${d}"${s.doctrine === d ? ' class="on"' : ""}${doctrineAvailable(s, d) || s.doctrine === d ? "" : " disabled"} title="${DOCTRINES[d].text} (usada ${s.doctrineUses?.[d] ?? 0} vez/veces)">${DOCTRINES[d].name.replace("Doctrina ", "")}</button>`).join(" ")
        + ` <button data-doctrine=""${!s.doctrine ? ' class="on"' : ""}>Ninguna</button> `;
      // Perspicacia estratégica: una doctrina más para la unidad de cada capitán
      for (const u of s.units.filter((x) => x.faction === "legion" && !acumenBlocked(s, x.id))) {
        const cur = s.unitDoctrines?.[u.id];
        html += `<br><span title="${UNIT_ABILITY_TEXT.acumen.text}">${DATASHEETS[u.datasheet].name} (Perspicacia):</span> `
          + DOCTRINE_IDS.map((d) => `<button data-acumen="${u.id}|${d}"${cur === d ? ' class="on"' : ""} title="${DOCTRINES[d].text}">${DOCTRINES[d].name.replace("Doctrina ", "")}</button>`).join(" ")
          + ` <button data-acumen="${u.id}|"${!cur ? ' class="on"' : ""}>Ninguna</button> `;
      }
    }
    // Baliza de teletransporte: se coloca en el despliegue
    if (s.phase === "despliegue") for (const u of s.units.filter((x) => (DATASHEETS[x.datasheet].abilities as string[]).includes("baliza") && can(x.faction)))
      html += `<button data-homer="${u.id}" title="${UNIT_ABILITY_TEXT.baliza.text}">${homerOf(s, u.id) ? "Mover" : "Colocar"} la baliza de ${DATASHEETS[u.datasheet].name}</button> `;
    if (s.phase === "mando" && playersOf(s).includes("swarm") && can("swarm") && !shadowBlocked(s))
      html += `<button data-shadow="1" title="Una vez por partida, en cualquier fase de mando: cada unidad enemiga chequea moral (−1 a 6&quot; de una sináptica)">Sombra en la disformidad</button> `;
    if (adaptationOpen(s) && can("swarm")) {
      html += `<span title="Flota de invasión: se elige al empezar la ronda 1 y vale toda la partida">Hiperadaptación:</span> `
        + ADAPTATION_IDS.map((a) => `<button data-adapt="${a}"${s.adaptation === a ? ' class="on"' : ""} title="${ADAPTATIONS[a].text}">${ADAPTATIONS[a].name}</button>`).join(" ") + " ";
    }
    return html;
  }

  /** Abrir el Códice en una unidad (#91). */
  onCodex: (datasheet: string) => void = () => {};

  /** Deshacer (main decide si es una orden o «mi jugada» contra la IA). */
  onUndo: () => void = () => this.bus.undo();

  /** El jugador quiere traer una unidad de la reserva (main entra en modo colocación). */
  onArrive: (unit: string) => void = () => {};
  onEmbark: (unit: string, transport: string) => void = () => {};
  onDisembark: (unit: string) => void = () => {};

  /** Resumen de la selección, abajo a la izquierda. */
  /** El jugador elige cómo mueve una unidad (botones del panel de unidad). */
  onDeclareMove: (unit: string, kind: MoveKind, fly?: boolean) => void = () => {};
  /** El jugador dispara un arma de una unidad a una unidad enemiga. */
  onShoot: (unit: string, weapon: string, target: string) => void = () => {};
  onCharge: (unit: string, target: string) => void = () => {};
  /** Se ha plegado o desplegado la hoja de datos (hay que volver a pintar la selección). */
  onSheetToggle: () => void = () => {};
  onFight: (unit: string, target: string) => void = () => {};
  /** Abre el panel de ataque contra esa unidad enemiga (#127). */
  onAim: (target: string) => void = () => {};
  /** El ratón pasa por encima de un botón de objetivo (para resaltar esa unidad). */
  onTargetHover: (unit: string | null) => void = () => {};

  renderSelection(s: GameState, selected: Set<string>, incoherent: Set<string> = new Set()) {
    const el = $("sel");
    if (!selected.size) { el.hidden = true; return; }
    const by = new Map<string, number>();
    for (const p of s.pieces) if (selected.has(p.id)) by.set(p.faction, (by.get(p.faction) ?? 0) + 1);
    const parts = [...by].map(([f, n]) => {
      const F = FACTIONS[f as keyof typeof FACTIONS];
      return `<b style="color:${F.color}">${n}</b> ${F.name}`;
    });
    const terr = s.terrain.filter((t) => selected.has(t.id));
    if (terr.length) parts.push(`<b style="color:#c9c3b4">${terr.length}</b> ${terr.length === 1 ? TERRAIN[terr[0].kind].name.toLowerCase() : "piezas de escenografía"}`);
    el.innerHTML = `${selected.size === 1 ? "1 seleccionada" : `${selected.size} seleccionadas`} · ${parts.join(" · ")}`
      + unitCard(s, selected)
      + (incoherent.size ? `<div class="warn">${incoherent.size} fuera de coherencia (más de 2" de su unidad)</div>` : "")
      + `<div class="dim">Arrastra para mover · <kbd>R</kbd> girar · <kbd>Esc</kbd> soltar</div>`;
    el.hidden = false;
  }

  /** Distancia recorrida junto al cursor mientras se arrastra una miniatura. */
  showMeasure(text: string | null, x: number, y: number) {
    const el = $("measure");
    if (text === null) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = text;
    el.style.left = `${(x + 16) / uiZ()}px`;
    el.style.top = `${(y - 10) / uiZ()}px`;
  }
}

function rollHtml(s: GameState, r: RollRecord, big: boolean): string {
  const f = FACTIONS[factionAt(s, r.player)];
  const sorted = r.results.slice().sort((a, b) => b - a);
  const dice = sorted.map((v) => `<span class="die${v === 6 ? " six" : v === 1 ? " one" : ""}">${v}</span>`).join("");
  const counts: string[] = [];
  for (let v = r.sides; v >= 1; v--) {
    const n = r.results.filter((x) => x === v).length;
    if (n) counts.push(`${n}×${v}`);
  }
  const re = r.rerolled?.length ? ` · ${r.rerolled.length} repetido${r.rerolled.length > 1 ? "s" : ""}` : "";
  const who = `<span style="color:${f.color}">${f.name}</span> · ronda ${r.turn}${re}`;
  return big
    ? `<div class="dice">${dice}</div><div class="dim">${counts.join("  ")} — ${who}</div>`
    : `<span class="dim">${r.results.length}D${r.sides}:</span> ${counts.join("  ")}`;
}
