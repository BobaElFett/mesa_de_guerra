import { COMBAT_DISEMBARK_RANGE, DISEMBARK_NAME, DISEMBARK_RANGE, disembarkMode, disembarkPlacement, embarkOptions } from "./rules/transports";
import { deployUnitBlocked, pendingDeploy } from "./rules/deployment";
import { StatusIcons } from "./view/statusIcons";
import { attackTarget } from "./rules/shooting";
import type { ForceDisposition } from "./rules/primaries";
import { WoundBars } from "./view/woundBars";
import { createRoom } from "./app/room";
import { TurnRecapBox } from "./ui/turnRecap";
import { setupHelpSearch, setupKeysSheet } from "./ui/helpPanel";
import { playAttackFx } from "./app/battleFx";
import { formation, formationModels } from "./rules/leaders";
import * as THREE from "three";
import { CommandBus } from "./core/commands";
import { freshSeed } from "./core/rng";
import { clearTable, readTable, saveToLibrary, writeTable } from "./core/save";
import { APP_VERSION, shortVersion } from "./core/version";
import { BASE_RADIUS, GameState, factionDefAt } from "./core/state";
import { hasStrat, STRATAGEMS, stratCost } from "./rules/stratagems";
import { TableCamera } from "./camera/tableCamera";
import { Table } from "./world/table";
import { PiecesView } from "./view/piecesView";
import { PieceControls } from "./input/pieceControls";
import { Picker } from "./input/picker";
import { TapeMeasure } from "./tools/tapeMeasure";
import { RangeRings } from "./view/rangeRings";
import { RANGES } from "./core/measure";
import { ENGAGEMENT, outOfCoherency } from "./rules/geometry";
import { createRulesGate } from "./input/rulesGate";
import { CircleSet } from "./view/rangeRings";
import { allowance, originOf, movedSoFar } from "./rules/movement";
import { toast } from "./ui/tablesDialog";
import { ShotPlayer } from "./view/shotPlayer";
import { DATASHEETS, pieceWeaponIds, WEAPONS } from "./rules/datasheets";
import { aiPlayPhase, aiStep, canFight, fightStep } from "./ai/tactics";
import { stateHash } from "./net/protocol";
import { chargeOptions, fightOptions, fightPicker, fightSteps, pendingChargers, unfought } from "./rules/melee";
import { NetDialog } from "./ui/netDialog";
import { AttackPanel } from "./ui/attackPanel";
import { chance2d6, expectText, previewAttacks } from "./rules/preview";
import { shootingOptions, shootSteps } from "./rules/shooting";
import { ActionMenu } from "./ui/actionMenu";
import { Effects } from "./view/effects";
import { SolidsView } from "./view/solidsView";
import { ArrivalView } from "./view/arrivalView";
import { SuggestView } from "./view/suggestView";
import { LosView } from "./view/losView";
import { Replay } from "./ui/replay";
import { CampaignDialog, loadCampaign, saveCampaign } from "./ui/campaign";
import { loadRecords, recordGame, RecordDialog } from "./ui/record";
import { unlock } from "./ui/achievements";
import { unitCost } from "./rules/datasheets";
import { campaignScore } from "./rules/campaign";
import { Codex } from "./ui/codex";
import { ChallengeDialog, loadStars } from "./ui/challenges";
import { CHALLENGES, setupChallenge } from "./rules/challenges";
import { CAMPAIGN, recordBattle } from "./rules/campaign";
import { randomMap } from "./rules/maps";
import { randomList } from "./rules/randomList";
import { suggest } from "./ai/suggest";
import { arrivalBlocked, arrivalPlacement, arrivalSpotError } from "./rules/reserves";
import { Tutorial } from "./ui/tutorial";
import { quickPlayers, SettingsDialog, StartMenu } from "./ui/menu";
import { validateList } from "./rules/armies";
import { BattleLog } from "./ui/battleLog";
import { sfx } from "./audio/sfx";
import { saveSettings } from "./ai/settings";
import { reactionOptions, ReactionOption, WINDOW_NAME, WINDOW_STRATS } from "./rules/reactions";
import { expectedAttack } from "./ai/evaluate";
import { actionsAgainst, pendingText, pendingUnits, selectedFormation, validTargets } from "./rules/actions";
import { ChatPanel } from "./ui/chat";
import { runtime } from "./ai/settings";
import { DEFAULT_PLAYERS, Faction, factionAt, opponentOf, playersOf, seatOf } from "./core/state";
import { listPoints } from "./rules/armies";
import { AiController } from "./ai/controller";
import { TEST_LEGION, TEST_SWARM, testLists } from "./rules/armies";
import { applyMap, ArmyDialog } from "./ui/armyDialog";
import { DiceTray } from "./view/dice";
import { TRAY } from "./world/table";
import { Command } from "./core/commands";
import { TERRAIN, TerrainKind, BOARD as B } from "./core/state";
import { Hud } from "./ui/hud";
import { TablesDialog } from "./ui/tablesDialog";
import { modal } from "./ui/modal";
import { ObjectivesView } from "./view/objectivesView";
import { OpMarkersView } from "./view/opMarkersView";
import { homerBlocked } from "./rules/abilities49";
import { MissionPanel } from "./ui/missionPanel";
import { EndDialog } from "./ui/endDialog";
import { MISSIONS } from "./rules/missions";
import { AI_LEVEL_NAME, settings } from "./ai/settings";
import { FACTIONS } from "./core/state";
import { useColorblindPalette, useSchemes } from "./models/miniatures";

// --- Renderer y escena ---------------------------------------------------
const app = document.getElementById("app")!;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
// El mapa de sombras solo se vuelve a pintar cuando algo que hace sombra se mueve (#58)
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// Desafíos (#92): banderas al principio (refresh las mira antes de crear el diálogo)
let challengeOn = false, challengeEnding = false;
// Colores para daltónicos (#74): antes de crear ninguna miniatura ni panel
// Pinta tu ejército (#77); los colores para daltónicos mandan sobre los esquemas
const PALETTE_AT_START = `${settings.palette}|${settings.legionScheme}|${settings.swarmScheme}`;
{
  const daltonico = settings.palette === "daltonico";
  const c = useSchemes(daltonico ? "azul" : settings.legionScheme, daltonico ? "morado" : settings.swarmScheme);
  if (daltonico) { useColorblindPalette(); c.swarm = "#f08a24"; }
  FACTIONS.legion.color = c.legion; FACTIONS.swarm.color = c.swarm;
  document.documentElement.style.setProperty("--legion", c.legion);
  document.documentElement.style.setProperty("--swarm", c.swarm);
}
const BG = new THREE.Color("#17191e");
scene.background = BG;
scene.fog = new THREE.Fog(BG, 140, 420);

const { key, applyAtmosphere, stormTick } = createRoom(scene, BG);

/** Firma de todo lo que proyecta sombra: si cambia, hay que repintar el mapa de sombras. */
let shadowSig = NaN;
function shadowSignature(): number {
  let h = 0, n = 0;
  scene.traverseVisible((o) => {
    if (!(o as THREE.Mesh).isMesh || !o.castShadow) return;
    const e = o.matrixWorld.elements;
    h = (h * 31 + Math.round(e[12] * 200) * 7 + Math.round(e[13] * 200) * 13 + Math.round(e[14] * 200) * 17 + Math.round(e[0] * 1000) + Math.round(e[2] * 1000) * 3) | 0;
    n++;
  });
  return h ^ (n << 20);
}
/** Gráficos (#58): calidad alta o rápidos (sin sombras y a resolución 1×). */
function applyUiScale() { document.documentElement.style.setProperty("--ui", String(settings.uiScale ?? 1)); placeAboveTurn(); }

// Columna de arriba (#175): lo que salía en el centro de arriba, en orden y sin pisarse
{
  const top = document.createElement("div");
  top.id = "topstack";
  document.body.appendChild(top);
  for (const id of ["replay", "challenge-box", "report", "toast"]) top.appendChild(document.getElementById(id)!);
}
/** El panel del ataque y el resumen del turno, justo encima del panel del turno (según su alto real). */
function placeAboveTurn() {
  const turn = document.getElementById("turn");
  if (!turn || turn.hidden) return;
  const z = Number(getComputedStyle(document.documentElement).getPropertyValue("--ui")) || 1;
  const r = turn.getBoundingClientRect();
  if (!r.height) return;
  document.documentElement.style.setProperty("--above-turn", `${Math.round((window.innerHeight - r.top) / z + 10)}px`);
}
new ResizeObserver(placeAboveTurn).observe(document.getElementById("turn")!);
window.addEventListener("resize", placeAboveTurn);
function applyGraphics() {
  applyUiScale();
  const fast = settings.graphics === "rapida";
  renderer.setPixelRatio(fast ? 1 : Math.min(window.devicePixelRatio, 2));
  if (key.castShadow === fast) {
    key.castShadow = !fast;
    scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
  }
  renderer.shadowMap.needsUpdate = true;
}

// --- Mesa, estado y miniaturas -------------------------------------------
const table = new Table();
scene.add(table.group);

// La mesa a medias se rehace con sus órdenes. Si la guardó otra versión (otras reglas), no se rehace:
// se aparta a Mesas guardadas y se empieza con la mesa limpia; si algo falla al rehacerla, igual.
let startupNotice: string | null = null;
const bus = (() => {
  const saved = readTable();
  if (!saved) return new CommandBus(freshSeed());
  const keep = (why: string) => {
    const from = saved.app ? shortVersion(saved.app) : "una versión anterior";
    const name = `Partida a medias (${from})`;
    saveToLibrary(name, saved, { round: 0, active: 0, commands: saved.log.length });
    clearTable();
    startupNotice = `${why} Está en Mesas guardadas como «${name}».`;
    return new CommandBus(freshSeed());
  };
  if (saved.app !== APP_VERSION && APP_VERSION !== "dev") return keep("La partida a medias era de otra versión del juego y no se puede seguir con las reglas de ahora.");
  try { return CommandBus.restore(saved); } catch (err) {
    console.error(err);
    return keep("No se pudo rehacer la partida a medias.");
  }
})();

const pieces = new PiecesView();
scene.add(pieces.group);
const objectives = new ObjectivesView();
scene.add(objectives.group);
const opMarkers = new OpMarkersView();
scene.add(opMarkers.group);
const effects = new Effects();
scene.add(effects.group);
const statusIcons = new StatusIcons();
scene.add(statusIcons.group);
const woundBars = new WoundBars();
scene.add(woundBars.group);
const solids = new SolidsView();
scene.add(solids.group);
const battleLog = new BattleLog();
let lastVp = 0, lastTurnSound = "";
const missionPanel = new MissionPanel();
const endDialog = new EndDialog();

const cam = new TableCamera(renderer.domElement);
const picker = new Picker(renderer.domElement, cam.camera, pieces);
const tape = new TapeMeasure(renderer.domElement, picker, pieces);
scene.add(tape.group);
const controls = new PieceControls(renderer.domElement, picker, pieces, bus);
controls.blocked = () => tape.active || replay.active || (runtime.spectate && bus.state.rulesMode && !bus.state.gameOver);
const ranges = new RangeRings();
scene.add(ranges.group);

// Herramientas: cinta métrica (M) y círculos de alcance (C)
const tapeBtn = document.getElementById("tape")!, rangeBtn = document.getElementById("range")!;
tape.onActiveChange = (on) => tapeBtn.classList.toggle("on", on);
tapeBtn.addEventListener("click", () => tape.toggle());
function cycleRange(dir = 1) {
  const i = RANGES.indexOf(ranges.range as (typeof RANGES)[number]);
  ranges.range = RANGES[(i + dir + RANGES.length) % RANGES.length];
  rangeBtn.textContent = ranges.range ? `Alcance ${ranges.range}"` : "Alcance";
  rangeBtn.classList.toggle("on", ranges.range > 0);
}
rangeBtn.addEventListener("click", () => cycleRange());

let gridOn = true;
const hud = new Hud(bus, {
  toggleGrid: () => { gridOn = !gridOn; table.setGridVisible(gridOn); return gridOn; },
  toggleTopDown: () => { cam.topDown = !cam.topDown; return cam.topDown; },
  newTable: () => { bus.reset(freshSeed()); cam.reset(); tables.setName(""); },
});
tape.terrain = () => bus.state.terrain;

/** Miniaturas fuera de coherencia en las unidades que tienen algo seleccionado. */
function coherencyWarnings(): Set<string> {
  const units = new Set(bus.state.pieces.filter((p) => controls.selected.has(p.id) && p.unit).map((p) => formation(bus.state, p.unit!)[0]));
  const out = new Set<string>();
  for (const u of units) for (const id of outOfCoherency(formationModels(bus.state, u))) out.add(id);   // el líder cuenta con su escuadra
  return out;
}

// Modo reglas: las fases mandan sobre lo que se puede mover
controls.gate = createRulesGate(bus, pieces, toast);
const moveRings = new CircleSet("#7fb2ff", 0.55);
scene.add(moveRings.group);
/** En movimiento: hasta dónde puede llegar cada miniatura de la unidad seleccionada. */
function updateMoveRings() {
  const s = bus.state;
  const circles: { x: number; z: number; r: number }[] = [];
  if (s.rulesMode && (s.phase === "movimiento" || (s.phase === "disparo" && s.turnLog.wingedNow)) && !s.gameOver) {
    const units = new Set(s.pieces.filter((p) => controls.selected.has(p.id) && p.unit).map((p) => p.unit!));
    if (units.size === 1) {
      const u = [...units][0];
      const unit = s.units.find((x) => x.id === u);
      if (unit && unit.faction === (s.active === 0 ? "legion" : "swarm")) {
        const winged = s.phase === "disparo";
        if (winged && s.turnLog.wingedNow !== u) { moveRings.update([]); return; }
        const max = allowance(s, u, winged ? undefined : s.turnLog.moves[u]);
        for (const p of s.pieces.filter((q) => q.unit === u)) {
          const [x, z] = originOf(s, p);
          circles.push({ x, z, r: max });
        }
      }
    }
  }
  moveRings.update(circles);
}

const tables = new TablesDialog(bus);
tables.onLoaded = () => { cam.reset(); tape.clear(); };
controls.onDragInfo = (inches, x, y) => hud.showMeasure(inches, x, y);
controls.onSelectionChange = () => hud.renderSelection(bus.state, controls.selected, coherencyWarnings());
hud.onDeclareMove = (unit, kind, fly) => {
  const s = bus.state;
  const cur = s.turnLog.moves[unit];
  if (cur?.arrived) { toast("Acaba de llegar: este turno ya no mueve."); return; }
  if (cur?.kind === "avanzar" || formation(s, unit).some((u) => movedSoFar(s, u) > 0.01)) { toast("Esta unidad ya ha movido."); return; }
  bus.dispatch({ type: "declareMove", unit, kind, fly });
};

// Bandeja de dados: clic en un dado lo marca para repetir (antes que seleccionar o medir)
const tray = new DiceTray();
scene.add(tray.group);
renderer.domElement.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || tape.active) return;
  picker.set(e);
  if (tray.toggleAt(picker.intersect(tray.pickables()))) e.stopImmediatePropagation();
}, true);
const $btn = (id: string) => document.getElementById(id) as HTMLButtonElement;
function renderTray() {
  const n = tray.marked.size;
  $btn("tray-reroll").disabled = n === 0;
  $btn("tray-reroll").textContent = n ? `Repetir ${n}` : "Repetir marcados";
  for (const id of ["tray-sort", "tray-ones", "tray-clear"]) $btn(id).disabled = tray.count === 0;
}
tray.onMarkedChange = renderTray;
$btn("tray-sort").addEventListener("click", () => tray.sort());
$btn("tray-ones").addEventListener("click", () => tray.markAtMost(1));
$btn("tray-reroll").addEventListener("click", () => {
  if (tray.marked.size) bus.dispatch({ type: "reroll", indices: [...tray.marked] });
});
$btn("tray-clear").addEventListener("click", () => { tray.remove(); renderTray(); });
$btn("tray-look").addEventListener("click", () => cam.focus(TRAY.x, TRAY.z, 24));

// Escenografía: bloqueada por defecto (se cogen las miniaturas que hay detrás); T la desbloquea
const terrainBtn = $btn("terrain-edit"), terrainPanel = document.getElementById("terrain-panel")!;
function setTerrainEdit(on: boolean) {
  pieces.terrainLocked = !on;
  terrainBtn.classList.toggle("on", on);
  terrainPanel.hidden = !on;
  missionPanel.hiddenByTerrain = on;
  missionPanel.render(bus.state);
  if (!on) controls.prune((id) => !!pieces.pieceOf(id));
}
terrainBtn.addEventListener("click", () => setTerrainEdit(pieces.terrainLocked));
for (const kind of Object.keys(TERRAIN) as TerrainKind[]) {
  const b = document.createElement("button");
  b.textContent = TERRAIN[kind].name;
  b.title = `${TERRAIN[kind].w}" × ${TERRAIN[kind].d}"`;
  b.addEventListener("click", () => {
    const id = `T${bus.state.nextTerrainId}`;
    const x = Math.round(Math.max(-B.w / 2 + 3, Math.min(B.w / 2 - 3, cam.target.x)));
    const z = Math.round(Math.max(-B.d / 2 + 3, Math.min(B.d / 2 - 3, cam.target.z)));
    bus.dispatch({ type: "addTerrain", kind, x, z, rot: 0 });
    controls.selectOnly(id);
  });
  document.getElementById("terrain-add")!.appendChild(b);
}
function deleteSelectedTerrain() {
  const ids = [...controls.selected].filter((id) => pieces.terrainOf(id));
  if (ids.length) bus.dispatch({ type: "removeTerrain", ids });
}
$btn("terrain-delete").addEventListener("click", deleteSelectedTerrain);

// Disparos: los dados ruedan paso a paso y las bajas caen al terminar
const shots = new ShotPlayer(tray, document.getElementById("report")!);
let trayAfterShots: (() => void) | null = null;
shots.onDone = () => {
  pieces.release(bus.state);
  const t = trayAfterShots;
  trayAfterShots = null;
  t?.();
};
shots.onLookTray = () => cam.focus(TRAY.x, TRAY.z, 24);
let logLen = bus.state.combatLog.length;
let moraleLen = bus.state.moraleLog.length;
let targetHover: string | null = null;
hud.onShoot = (unit, weapon, target) => bus.dispatch({ type: "shoot", unit, weapon, target });
hud.onCharge = (unit, target) => {
  bus.dispatch({ type: "charge", unit, target });
  const c = bus.state.turnLog.charges?.[unit];
  if (c) toast(`Carga: 2D6 = ${c.roll} (necesitaba ${c.need}) — ${c.success ? "¡entra en combate!" : "no llega"}`);
};
hud.onFight = (unit, target) => bus.dispatch({ type: "fight", unit, target });
hud.onAim = (target) => aim(target);
// IA: con un bando a cargo de la IA, el botón la pausa o la reanuda; sin IA, juega la fase
// en curso por el bando activo (para probar o para ver una partida entera)
const replay = new Replay(bus);
const ai = new AiController(bus, () => shots.playing || endDialog.open || modal.open || replay.active);
ai.onAction = (t) => toast(`IA · ${t}`);
ai.onFocus = (u) => {
  if (!settings.followAi) return;
  const ms = bus.state.pieces.filter((p) => p.unit === u);
  if (ms.length) cam.panTo(ms.reduce((n, p) => n + p.x, 0) / ms.length, ms.reduce((n, p) => n + p.z, 0) / ms.length);
};
ai.onStatus = (t) => {
  const el = document.getElementById("ai-status")!;
  el.hidden = !t;
  if (t && el.textContent !== t) el.textContent = t;
};
document.getElementById("bot-phase")!.addEventListener("click", () => {
  if (!bus.state.rulesMode || bus.state.gameOver) return;
  if (settings.aiSide) { ai.paused = !ai.paused; refresh(); return; }
  if (bus.state.phase === "despliegue") { bus.dispatch({ type: "nextPhase" }); return; }
  aiPlayPhase(bus, settings.aiLevel, settings.aiLevel, { humanDefends: true });
});
// Línea de visión al apuntar (#60)
const los = new LosView();
scene.add(los.group);
setupHelpSearch();
// Ambiente sonoro (#86): arranca con el primer gesto (el navegador no deja sonar antes)
window.addEventListener("pointerdown", () => sfx.setAmbient(settings.ambient), { once: true });
setupKeysSheet();
// Deshacer mi jugada (#75): contra la IA, un Ctrl+Z vuelve a antes de tu última acción
// (con todo lo que hizo la IA después). Ctrl+Alt+Z deshace una sola orden.
function undoMine() {
  if (!settings.aiSide || runtime.online || runtime.spectate || !bus.state.rulesMode) { bus.undo(); return; }
  const n = bus.undoMine();
  if (n > 1) {
    // Si al volver atrás sigue siendo su turno, la IA se pausa (si no, lo rehace todo enseguida)
    const theirs = ai.isAiTurn();
    if (theirs) ai.paused = true;
    toast(`Deshecha tu última jugada y ${n - 1} orden${n > 2 ? "es" : ""} de la IA.${theirs ? " La IA queda en pausa: Reanudar IA cuando quieras." : ""}`);
  }
  refresh();
}
hud.onUndo = undoMine;
// Sugerir jugada (#59)
const suggestView = new SuggestView();
scene.add(suggestView.group);
let suggestAt = -1;
function showSuggestion() {
  const s = bus.state;
  if (!s.rulesMode || s.gameOver) return;
  if (ai.isAiTurn() && !ai.paused) { toast("Ahora juega la IA."); return; }
  const sg = suggest(bus);
  suggestView.show(s, sg.unit, sg.cmds);
  suggestAt = bus.length;
  toast(`Sugerencia: ${sg.text}`);
  tutorial.flag("suggest"); tutorialTick();
  if (sg.unit) {
    const ps = s.pieces.filter((p) => p.unit === sg.unit);
    if (ps.length) cam.panTo(ps.reduce((a, p) => a + p.x, 0) / ps.length, ps.reduce((a, p) => a + p.z, 0) / ps.length, 40);
  }
}
document.getElementById("suggest")!.addEventListener("click", showSuggestion);
// Modo espectador (#67): dejar de mirar devuelve la mesa; la IA sigue con su bando, en pausa
document.getElementById("stop-watch")!.addEventListener("click", () => {
  runtime.spectate = false; ai.paused = true; refresh();
  toast(`Ya no miras: juegas con ${FACTIONS[opponentOf(bus.state, settings.aiSide!)].name}. La IA está en pausa (Reanudar IA).`);
});
// Acciones sobre el tablero (#46) y guía de la fase (#47)
/** ¿Puede este jugador mandar sobre ese bando? (no sobre el de la IA ni, en línea, el del rival) */
function controllable(f: Faction): boolean {
  if (runtime.online) return runtime.localSide === f;
  if (runtime.spectate && !ai.paused) return false;   // mirando IA contra IA: los dos bandos son de la IA
  return !(settings.aiSide === f && !ai.paused);
}
const actionMenu = new ActionMenu(bus);
actionMenu.canRun = (a) => !a.cmd || !("unit" in a.cmd) || hud.canAct((a.cmd as { unit: string }).unit);
// Panel de ataque (#127): al elegir un enemigo para disparar, cargar o combatir
const attackPanel = new AttackPanel(bus);
attackPanel.canAct = (u) => hud.canAct(u);
// Mesa despejada (#126): la ayuda y los dados se muestran u ocultan con su botón. Si no se ha
// elegido, la ayuda sale en la mesa libre y se recoge en las partidas con reglas; los dados, igual.
const PANELS_KEY = "mesa-de-guerra.paneles";
const panelPref: { help?: boolean; dice?: boolean } = (() => { try { return JSON.parse(localStorage.getItem(PANELS_KEY) ?? "{}"); } catch { return {}; } })();
function applyPanels() {
  const rules = bus.state.rulesMode;
  const help = panelPref.help ?? !rules, dice = panelPref.dice ?? !rules;
  document.body.classList.toggle("no-help", !help);
  document.body.classList.toggle("no-dice", !dice);
  document.getElementById("help-btn")!.classList.toggle("on", help);
  document.getElementById("dice-toggle")!.classList.toggle("on", dice);
}
function togglePanel(k: "help" | "dice") {
  const now = !document.body.classList.contains(k === "help" ? "no-help" : "no-dice");
  panelPref[k] = !now;
  try { localStorage.setItem(PANELS_KEY, JSON.stringify(panelPref)); } catch { /* nada */ }
  applyPanels();
}
document.getElementById("help-toggle")!.addEventListener("click", () => togglePanel("help"));
document.getElementById("help-btn")!.addEventListener("click", () => togglePanel("help"));
document.getElementById("dice-toggle")!.addEventListener("click", () => togglePanel("dice"));
window.addEventListener("keydown", (e) => { if (e.code === "F1") { e.preventDefault(); togglePanel("help"); } });
// «Más ▾»: lo que se usa poco durante la partida
{
  const btn = document.getElementById("more-btn")!, menu = document.getElementById("more-menu")!;
  btn.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; });
  menu.addEventListener("click", () => { menu.hidden = true; });
  window.addEventListener("pointerdown", (e) => { if (!menu.hidden && !(e.target as HTMLElement).closest(".more-wrap")) menu.hidden = true; });
}

/** Orden de combate (#128): quién combate primero y quién queda, de los dos bandos. */
function renderFightOrder() {
  const el = document.getElementById("fight-order")!;
  const s = bus.state;
  if (!s.rulesMode || s.gameOver || s.phase !== "combate") { el.hidden = true; return; }
  const engagedUnits = s.units.filter((u) => s.pieces.some((p) => p.unit === u.id) && fightOptions(s, u.id).targets.length);
  if (!engagedUnits.length) { el.hidden = true; return; }
  const first = new Set(pendingChargers(s));
  const fought = new Set(s.turnLog.fought ?? []);
  const chip = (u: (typeof engagedUnits)[number]) => {
    const why = first.has(u.id) ? (s.turnLog.charges?.[u.id]?.success ? "ha cargado" : "contraataque") : "";
    return `<button data-fo="${u.id}" class="${u.faction}${first.has(u.id) ? " first" : ""}${fought.has(u.id) ? " done" : ""}" title="${why ? `Combate primero: ${why}` : fought.has(u.id) ? "Ya ha combatido" : "Pendiente"}">${DATASHEETS[u.datasheet].name}${why ? " ★" : ""}</button>`;
  };
  const firstList = engagedUnits.filter((u) => first.has(u.id));
  const rest = engagedUnits.filter((u) => !first.has(u.id));
  el.innerHTML = (firstList.length ? `<span class="fo-label">Primero:</span>${firstList.map(chip).join("")}<span class="fo-label">· Después:</span>` : `<span class="fo-label">Combaten:</span>`)
    + rest.map(chip).join("");
  el.hidden = false;
}
document.getElementById("fight-order")!.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button[data-fo]") as HTMLButtonElement | null;
  if (!b) return;
  const s = bus.state, u = b.dataset.fo!;
  controls.selected.clear();
  for (const p of formationModels(s, u)) controls.selected.add(p.id);
  controls.onSelectionChange();
  const ms = formationModels(s, u);
  if (ms.length) cam.panTo(ms.reduce((n, p) => n + p.x, 0) / ms.length, ms.reduce((n, p) => n + p.z, 0) / ms.length, 34);
  // Si solo tiene un enemigo y es tuya, abre directamente el panel de combate
  const o = fightOptions(s, u);
  if (!o.blocked && o.targets.length === 1 && hud.canAct(u)) aim(o.targets[0].unit, [u]);
});
/** Abre el panel de ataque de la selección contra `target` (si la selección es tuya). */
function aim(target: string, actor = actor0()) {
  const s = bus.state;
  if (!actor || !["disparo", "carga", "combate"].includes(s.phase)) return;
  actionMenu.hideTip();
  // 11.ª: apuntar a un personaje con escolta es apuntar a la unidad unida entera
  attackPanel.open(s.phase as "disparo" | "carga" | "combate", actor, attackTarget(s, target));
}
function actor0() { return actor(); }
let canTargetIds = new Set<string>();
let pendingIds = new Set<string>();
let guideKey = "";
/** La formación elegida, si es de un bando que manda este jugador. */
function actor(): string[] | null {
  const s = bus.state;
  const f = selectedFormation(s, controls.selected);
  if (!f) return null;
  const fac = s.units.find((u) => u.id === f[0])!.faction;
  return controllable(fac) ? f : null;
}
const enemyAt = (id: string, a: string[]) => {
  const s = bus.state;
  const p = s.pieces.find((x) => x.id === id);
  const mine = s.units.find((u) => u.id === a[0])?.faction;
  return p?.unit && p.faction !== mine ? p.unit : null;
};
controls.interceptClick = (id, x, y) => {
  const s = bus.state;
  if (!s.rulesMode || s.gameOver || !["disparo", "carga", "combate"].includes(s.phase)) return false;
  const a = actor();
  if (!a) return false;
  const target = enemyAt(id, a);
  if (!target) return false;
  const acts = actionsAgainst(s, a, target);
  if (!acts.length) return false;
  void x; void y;
  aim(target, a);
  return true;
};
controls.onHover = (id, x, y) => {
  const s = bus.state;
  const a = id && s.rulesMode && ["disparo", "carga", "combate"].includes(s.phase) && !actionMenu.isOpen ? actor() : null;
  const target = a && id ? enemyAt(id, a) : null;
  if (!a || !target || !settings.hoverTips) { actionMenu.hideTip(); if (hoverFromBoard) { targetHover = null; hoverFromBoard = false; } return; }
  targetHover = target; hoverFromBoard = true;
  actionMenu.tip(DATASHEETS[s.units.find((u) => u.id === target)!.datasheet].name, actionsAgainst(s, a, target), x, y);
};
let hoverFromBoard = false;

// --- Llegada desde la reserva (#56) ---------------------------------------
const arrival = new ArrivalView();
scene.add(arrival.group);
let arriving: string | null = null;
function stopArrival() {
  if (!arriving) return;
  arriving = null;
  arrival.show(null);
  document.body.classList.remove("placing");
}
hud.onArrive = (unit) => {
  const s = bus.state;
  const why = arrivalBlocked(s, unit);
  if (why) { toast(why); return; }
  if (arriving === unit) { stopArrival(); return; }
  arriving = unit;
  controls.selected.clear();
  arrival.show(s, s.units.find((u) => u.id === unit)!.faction);
  document.body.classList.add("placing");
  toast("Haz clic en la mesa donde quieras que llegue (fuera de lo rojo: 9\" de cualquier enemigo). Esc cancela.");
};
// Llegada rápida (11.ª): al elegirla en la ventana de reacción, a colocar la unidad enseguida
hud.onIngress = (what) => {
  const pi = bus.state.pendingIngress;
  if (!pi) return;
  if (what === "cancel") { stopArrival(); bus.dispatch({ type: "cancelIngress" }); return; }
  if (what === "homer") { bus.dispatch({ type: "useHomer" }); stopArrival(); hud.onArrive(pi.unit); return; }
  if (arriving !== pi.unit) hud.onArrive(pi.unit);
};
let ingressSeen = "";
bus.onChange(() => {
  const pi = bus.state.pendingIngress;
  if (!pi) { ingressSeen = ""; return; }
  const u = bus.state.units.find((x) => x.id === pi.unit);
  if (!u || !controllable(u.faction) || ingressSeen === pi.unit) return;
  ingressSeen = pi.unit;
  window.setTimeout(() => { if (bus.state.pendingIngress?.unit === pi.unit && arriving !== pi.unit) hud.onArrive(pi.unit); }, 0);
});
// Desembarco (fase 42): como la llegada, se elige en la mesa dónde baja la unidad
let disembarking: string | null = null;
function stopDisembark() {
  if (!disembarking) return;
  disembarking = null;
  arrival.show(null);
  document.body.classList.remove("placing");
}
hud.onDisembark = (unit) => {
  const s = bus.state;
  if (!hud.canAct(unit)) return;
  const { mode, blocked } = disembarkMode(s, unit);
  if (!mode) { toast(blocked ?? "No puede desembarcar."); return; }
  if (disembarking === unit) { stopDisembark(); return; }
  stopArrival();
  disembarking = unit;
  controls.selected.clear(); controls.onSelectionChange();
  const t = s.pieces.find((p) => p.unit === s.units.find((u) => u.id === unit)!.embarkedIn)!;
  const range = mode === "combate" ? COMBAT_DISEMBARK_RANGE : DISEMBARK_RANGE;
  arrival.showAround(s, s.units.find((u) => u.id === unit)!.faction, t.x, t.z, BASE_RADIUS[t.model] + range, mode === "combate" ? 0 : ENGAGEMENT);
  document.body.classList.add("placing");
  toast(`Desembarco ${DISEMBARK_NAME[mode]}: haz clic en la zona verde, junto al transporte. Esc cancela.`);
};
hud.onEmbark = (unit, transport) => {
  if (!hud.canAct(unit)) return;
  const o = embarkOptions(bus.state, unit);
  if (!o.transports.includes(transport)) { toast(o.blocked ?? "No puede embarcar ahí."); return; }
  bus.dispatch({ type: "embark", unit, transport });
  controls.selected.clear(); controls.onSelectionChange();
};
// Baliza de teletransporte (11.ª): en el despliegue, un clic en la mesa la coloca
let homing: string | null = null;
hud.onHomer = (unit) => {
  if (homing === unit) { homing = null; document.body.classList.remove("placing"); return; }
  homing = unit;
  document.body.classList.add("placing");
  toast("Haz clic en la mesa donde va la baliza (fuera de la zona de despliegue rival). Esc cancela.");
};
controls.interceptBoard = (x, z) => {
  if (homing) {
    const unit = homing, why = homerBlocked(bus.state, unit, x, z);
    if (why) { toast(why); return true; }
    homing = null;
    document.body.classList.remove("placing");
    bus.dispatch({ type: "setHomer", unit, x, z });
    return true;
  }
  if (disembarking) {
    const unit = disembarking, { mode } = disembarkMode(bus.state, unit);
    if (!mode || !disembarkPlacement(bus.state, unit, x, z, mode)) {
      toast(mode === "combate" ? `No cabe ahí: entera a ${COMBAT_DISEMBARK_RANGE}" del transporte y fuera de la escenografía.` : `No cabe ahí: entera a ${DISEMBARK_RANGE}" del transporte, sin trabarse con enemigos ni pisar escenografía.`);
      return true;
    }
    stopDisembark();
    bus.dispatch({ type: "disembark", unit, x, z });
    return true;
  }
  if (!arriving) return false;
  const unit = arriving;
  if (!arrivalPlacement(bus.state, unit, x, z)) {
    const s = bus.state, r = BASE_RADIUS[(s.reserves ?? []).find((p) => p.unit === unit)?.model ?? "legionario"];
    toast(`No cabe ahí. ${arrivalSpotError(s, unit, x, z, r) ?? "Tiene que quedar a más de 8\" de todo enemigo y fuera de la escenografía sólida."}`);
    return true;
  }
  stopArrival();
  bus.dispatch({ type: "arrive", unit, x, z });
  return true;
};
let lastPreview = 0;
controls.onBoardHover = (x, z) => {
  if (disembarking) {
    const now = performance.now();
    if (now - lastPreview < 60) return;
    lastPreview = now;
    const s = bus.state, { mode } = disembarkMode(s, disembarking);
    const m = (s.reserves ?? []).find((p) => p.unit === disembarking);
    arrival.preview(x, z, mode ? disembarkPlacement(s, disembarking, x, z, mode) : null, m ? BASE_RADIUS[m.model] : 0.6);
    return;
  }
  if (!arriving) return;
  const now = performance.now();
  if (now - lastPreview < 60) return;
  lastPreview = now;
  const s = bus.state;
  const m = (s.reserves ?? []).find((p) => p.unit === arriving);
  arrival.preview(x, z, arrivalPlacement(s, arriving, x, z), m ? BASE_RADIUS[m.model] : 0.6);
};
// Etiquetas sobre los objetivos (#129): bajas esperadas o probabilidad de carga, encima de cada
// enemigo al que puede atacar la selección. Clic en una abre el panel de ataque.
const labelsEl = document.getElementById("target-labels")!;
let labelUnits: { unit: string; el: HTMLElement }[] = [];
function buildTargetLabels(s: GameState, a: string[] | null, targets: string[]) {
  labelsEl.innerHTML = "";
  labelUnits = [];
  if (!a || !targets.length || !settings.hoverTips) return;
  const W = (u: string) => DATASHEETS[s.units.find((x) => x.id === u)!.datasheet].profile.W;
  for (const t of targets) {
    let text = "";
    if (s.phase === "disparo") {
      const steps = a.flatMap((u) => shootSteps(s, u, t, shootingOptions(s, u).weapons.map((w) => w.weapon.id)));
      const pv = previewAttacks(s, steps, 100);
      text = expectText(pv.kills, pv.damage, W(t));
    } else if (s.phase === "carga") {
      const o = chargeOptions(s, a[0]).targets.find((x) => x.unit === attackTarget(s, t) || x.unit === t);
      if (o) text = `${o.need}+ · ${Math.round(chance2d6(o.need, hasStrat(s, "repeticion", a[0])) * 100)} %`;
    } else if (s.phase === "combate") {
      const u = a.find((x) => fightOptions(s, x).targets.some((y) => y.unit === attackTarget(s, t)));
      if (u) { const { state, steps } = fightSteps(s, u, t); const pv = previewAttacks(state, steps, 100); text = expectText(pv.kills, pv.damage, W(t)); }
    }
    if (!text) continue;
    const el = document.createElement("button");
    el.className = "tlabel";
    el.textContent = text;
    el.title = "Clic: panel de ataque";
    el.addEventListener("click", () => aim(t));
    labelsEl.appendChild(el);
    labelUnits.push({ unit: t, el });
  }
}
const _v = new THREE.Vector3();
function placeTargetLabels() {
  if (!labelUnits.length) return;
  const z = Number(getComputedStyle(document.documentElement).getPropertyValue("--ui")) || 1;
  const r = renderer.domElement.getBoundingClientRect();
  for (const { unit, el } of labelUnits) {
    const ms = bus.state.pieces.filter((p) => p.unit === unit);
    if (!ms.length || attackPanel.isOpen) { el.style.display = "none"; continue; }
    _v.set(ms.reduce((n, p) => n + p.x, 0) / ms.length, 2.6, Math.min(...ms.map((p) => p.z)));
    _v.project(cam.camera);
    if (_v.z > 1) { el.style.display = "none"; continue; }
    el.style.display = "";
    el.style.left = `${((_v.x + 1) / 2 * r.width + r.left) / z}px`;
    el.style.top = `${((1 - _v.y) / 2 * r.height + r.top) / z}px`;
  }
}
/** Recalcula los resaltados de la guía (unidades pendientes y objetivos posibles). */
function updateGuide() {
  const s = bus.state;
  const a = actor();
  const key = `${bus.length}|${[...controls.selected].join(",")}|${s.phase}|${s.active}|${ai.paused}|${settings.guideRings}`;
  if (key === guideKey) return;
  guideKey = key;
  canTargetIds = new Set();
  pendingIds = new Set();
  if (!settings.guideRings) return;
  const targets = a ? [...validTargets(s, a)] : [];
  for (const u of targets) for (const p of formationModels(s, u)) canTargetIds.add(p.id);   // con sus personajes
  buildTargetLabels(s, a, targets);
  pendingIds = new Set();
  for (const f of ["legion", "swarm"] as const) if (controllable(f)) for (const u of pendingUnits(s, f)) for (const p of s.pieces) if (p.unit === u) pendingIds.add(p.id);
}
/** Tab: elige la siguiente unidad pendiente y la centra. */
window.addEventListener("keydown", (e) => {
  if (e.code !== "Tab" || modal.open || (e.target as HTMLElement)?.tagName === "INPUT") return;
  const s = bus.state;
  const units: string[] = [];
  for (const f of ["legion", "swarm"] as const) if (controllable(f)) units.push(...pendingUnits(s, f));
  if (!units.length) return;
  e.preventDefault();
  const cur = selectedFormation(s, controls.selected)?.[0];
  const i = cur ? units.indexOf(cur) : -1;
  const next = units[(i + 1) % units.length];
  if (s.units.find((u) => u.id === next)?.reserve && !s.units.find((u) => u.id === next)?.embarkedIn) { hud.onArrive(next); return; }
  controls.selected.clear();
  for (const p of formationModels(s, next)) controls.selected.add(p.id);
  controls.onSelectionChange();
  const ms = formationModels(s, next);
  cam.panTo(ms.reduce((n, p) => n + p.x, 0) / ms.length, ms.reduce((n, p) => n + p.z, 0) / ms.length, 40);
});
let confirmAdvance = 0;
/** Ventanas de reacción (11.ª): si el que no juega es un bando que manda este jugador, pregunta. */
function updateReaction() {
  const el = document.getElementById("react")!;
  const s = bus.state;
  const r = s.reaction;
  const show = !!r && controllable(factionAt(s, r.player));
  el.hidden = !show;
  if (!show || !r) return;
  const key = `${bus.length}`;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  const nm = (u: string) => DATASHEETS[s.units.find((x) => x.id === u)!.datasheet].name;
  const dmg = (o: ReactionOption) => {
    if (o.id !== "fuegoDefensivo") return 0;
    const ds = DATASHEETS[s.units.find((u) => u.id === o.unit)!.datasheet];
    const ws = new Map<string, number>();
    for (const p of s.pieces.filter((x) => x.unit === o.unit)) for (const w of pieceWeaponIds(ds, p)) if (WEAPONS[w].range !== "CC") ws.set(w, (ws.get(w) ?? 0) + 1);
    let d = 0;
    for (const [w, n] of ws) d += expectedAttack(s, WEAPONS[w], n, o.target!, { onlySixes: true }).damage;
    return d;
  };
  // La que más daño hace, primero (es el botón principal)
  const opts = reactionOptions(s, r.kind, r.player).map((o) => ({ o, d: dmg(o) })).sort((a, b) => b.d - a.d).map((x) => x.o);
  const value = (o: ReactionOption) => o.id !== "fuegoDefensivo" ? ""
    : ` <span class="dim">(≈ ${dmg(o).toLocaleString("es-ES", { maximumFractionDigits: 1 })} heridas)</span>`;
  const label = (o: ReactionOption) => `${STRATAGEMS[o.id].name}: ${nm(o.unit)}${o.target ? ` ${o.id === "tacticas" ? "se aparta de" : "→"} ${nm(o.target)}` : ""} · ${stratCost(s, o.id, o.unit)} PM${value(o)}`;
  const head = r.kind === "objetivo" && r.attacker && r.target ? `${nm(r.attacker)} va a atacar a ${nm(r.target)}` : WINDOW_NAME[r.kind];
  const texts = [...new Set(opts.map((o) => o.id))].map((id) => `<div class="dim" style="margin-top:4px"><b>${STRATAGEMS[id].name}</b>: ${STRATAGEMS[id].text}</div>`).join("");
  el.innerHTML = `<h3>${head}</h3>
    <div>Puedes usar una estratagema${r.kind === "objetivo" ? " antes del ataque" : " en su turno"} (te quedan ${s.cp[r.player]} PM).</div>
    ${texts}
    <div class="row" style="flex-wrap:wrap">${opts.slice(0, 6).map((o, i) => `<button data-react="${i}" class="${i ? "" : "primary"}">${label(o)}</button>`).join("")}<button data-react="-1">No hacer nada</button></div>`;
  (el as HTMLElement & { opts?: ReactionOption[] }).opts = opts;
}
document.getElementById("react")!.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button[data-react]") as HTMLButtonElement | null;
  if (!b) return;
  const i = Number(b.dataset.react);
  const o = (document.getElementById("react") as HTMLElement & { opts?: ReactionOption[] }).opts?.[i];
  bus.dispatch(o ? { type: "react", id: o.id, unit: o.unit, target: o.target } : { type: "react" });
});
hud.guideText = () => {
  const s = bus.state;
  if (!s.rulesMode || s.phase === "despliegue" || s.phase === "mando") return null;
  const parts: string[] = [];
  for (const f of ["legion", "swarm"] as const) {
    if (!controllable(f) || (s.phase !== "combate" && factionAt(s, s.active) !== f)) continue;
    const t = pendingText(s, f);
    if (t) parts.push(t);
  }
  if (!parts.length) return null;
  const hint = ["disparo", "carga", "combate"].includes(s.phase) ? " Elige una unidad y haz clic en un enemigo." : "";
  return parts.join(" ") + (parts.some((p) => !p.startsWith("Nada")) ? `${hint} <span class="dim">(Tab: siguiente)</span>` : "");
};
hud.canAct = (unit) => {
  const u = bus.state.units.find((x) => x.id === unit);
  if (u && runtime.online && runtime.localSide && u.faction !== runtime.localSide) { toast("Esa unidad es de tu rival."); return false; }
  if (u && !runtime.online && settings.aiSide === u.faction && !ai.paused) { toast("Esa unidad la lleva la IA."); return false; }
  return true;
};
// Despliegue alterno (11.ª): confirmar la unidad seleccionada, o dejar el resto donde está
hud.controls = (f) => controllable(f);
let deployRest: Faction | null = null;
hud.onDeploy = (what) => {
  const s = bus.state, d = s.deploy;
  if (!d || d.next === null) return;
  const f = factionAt(s, d.next);
  if (!controllable(f)) { toast("No te toca desplegar."); return; }
  if (what === "rest") { deployRest = f; autoDeploy(); return; }
  const units = new Set(s.pieces.filter((p) => controls.selected.has(p.id) && p.unit).map((p) => formation(s, p.unit!)[0]));
  if (units.size !== 1) { toast(units.size ? "Selecciona una sola unidad." : "Selecciona la unidad que acabas de colocar."); return; }
  const u = [...units][0];
  const why = deployUnitBlocked(s, u);
  if (why) { toast(why); return; }
  bus.dispatch({ type: "deployUnit", unit: u });
  controls.selected.clear(); controls.onSelectionChange();
};
/** «Dejar el resto como están»: en cada turno de despliegue tuyo se confirma la siguiente, donde está. */
function autoDeploy() {
  const s = bus.state, d = s.deploy;
  if (!deployRest || !d || s.phase !== "despliegue") { deployRest = null; return; }
  if (d.next === null || factionAt(s, d.next) !== deployRest) return;
  const next = pendingDeploy(s, d.next)[0];
  if (next) window.setTimeout(() => { if (bus.state.deploy?.next !== null && bus.state.deploy && factionAt(s, bus.state.deploy.next!) === deployRest) bus.dispatch({ type: "deployUnit", unit: next }); }, 250);
}
bus.onChange(() => autoDeploy());
hud.beforeAdvance = () => {
  const s = bus.state;
  if (s.pendingIngress) { toast("Antes, coloca la llegada rápida (o renuncia)."); return false; }
  if (s.rulesMode && s.phase === "despliegue" && s.roleChoice !== undefined) { toast("Antes se elige quién ataca y quién defiende."); return false; }
  if (s.rulesMode && s.phase === "despliegue" && s.deploy && s.deploy.next !== null) {
    toast(`Aún queda despliegue: le toca colocar ${factionDefAt(s, s.deploy.next).to}.`);
    return false;
  }
  if (runtime.online && s.rulesMode && s.phase !== "despliegue" && factionAt(s, s.active) !== runtime.localSide) { toast("Es el turno de tu rival."); return false; }
  if (ai.isAiTurn() && !ai.paused) { toast("Es el turno de la IA (pulsa Pausar IA para tomar el control)."); return false; }
  // Aviso si aún queda algo por hacer en la fase (segunda pulsación en 5 s: pasa)
  const f = factionAt(s, s.active);
  if (settings.confirmAdvance && s.rulesMode && !s.gameOver && controllable(f) && s.phase !== "combate" && Date.now() - confirmAdvance > 5000) {
    const left = pendingUnits(s, f);
    if (left.length && s.phase !== "mando") {
      confirmAdvance = Date.now();
      toast(`${pendingText(s, f)} Pulsa otra vez para pasar igualmente.`);
      return false;
    }
  }
  confirmAdvance = 0;
  ai.flushFights();
  // 11.ª: la fase de combate no acaba mientras quede alguna unidad trabada sin combatir, de los dos bandos
  const left = unfought(bus.state);
  if (left.length) {
    const p = fightPicker(bus.state);
    const picker = p === null ? null : factionAt(s, p);
    const names = left.slice(0, 3).map((u) => DATASHEETS[bus.state.units.find((x) => x.id === u)!.datasheet].name).join(", ") + (left.length > 3 ? "…" : "");
    const who = picker && runtime.online && picker !== runtime.localSide ? " Le toca a tu rival: espera a que golpee."
      : picker ? ` Le toca elegir a ${FACTIONS[picker].name}.` : "";
    toast(`Aún tienen que combatir: ${names}.${who}`);
    return false;
  }
  return true;
};
// Ejércitos: listas de 1.000 puntos (o 500) y despliegue
const armies = new ArmyDialog(bus, toast);
armies.onDeployed = () => { runtime.spectate = false; cam.reset(); controls.selected.clear(); controls.onSelectionChange(); ai.paused = false; };
armies.onSettings = () => refresh();

/** Pastilla del panel del turno con el estado de la sala, y aviso de turno en el chat. */
function netStatus() {
  const el = document.getElementById("net-status")!;
  const s = net?.session;
  el.hidden = !s;
  if (!s) return;
  const me = FACTIONS[s.side];
  el.classList.toggle("off", !s.connected);
  el.innerHTML = s.connected ? `En línea · tú: <b style="color:${me.color}">${me.name.replace(/^(La |El )/, "")}</b>${s.rtt ? ` · ${s.rtt} ms` : ""}` : s.status === "desconectado" ? "Sin conexión" : "Esperando rival…";
  const st = bus.state;
  if (st.rulesMode && st.phase !== "despliegue" && !st.gameOver) {
    const key = `${st.turn}-${st.active}`;
    if (key !== lastTurnKey) { lastTurnKey = key; chat.system(factionAt(st, st.active) === s.side ? `Ronda ${st.turn}: te toca.` : `Ronda ${st.turn}: turno de ${s.opponent || "tu rival"}.`); }
  }
  if (st.rulesMode && factionAt(st, st.active) !== s.side && st.phase !== "despliegue") $btn("end-turn").disabled = true;
}

// En línea (#40–#44): sala con otro ordenador; solo viajan las órdenes
const net = new NetDialog(bus, toast);
const chat = new ChatPanel();
let lastTurnKey = "";
net.onSession = (s) => {
  runtime.online = !!s;
  runtime.localSide = s ? s.side : null;
  armies.setOnline(s ? { role: s.role, side: s.side } : null);
  chat.show(!!s);
  if (!s) { refresh(); return; }
  chat.onSend = (t) => s.sendChat(t);
  armies.onSendList = (_f, l) => s.sendList(l);
  s.onChat = (t, by) => chat.add(by === s.role ? "Tú" : s.opponent || "Rival", t);
  s.onReject = (r) => toast(r);
  s.onList = (f, l) => { armies.setList(f, l); chat.system(`${s.opponent || "Tu rival"} ha enviado su lista (${listPoints(l)} puntos).`); toast("Lista del rival recibida: está en Ejércitos."); };
  s.onSnapshot = () => { runtime.localSide = s.side; armies.setOnline({ role: s.role, side: s.side }); cam.reset(); };
  let was = s.status;
  s.onStatus = () => {
    runtime.localSide = s.side;
    if (s.status !== was) {
      if (s.status === "conectado") chat.system(`Conectado con ${s.opponent}.`);
      if (s.status === "desconectado" && was === "conectado") chat.system("Se ha cortado la conexión.");
      was = s.status;
    }
    chat.who(s.opponent ? `con ${s.opponent}` : "");
    net.sessionChanged();
    refresh();
  };
  refresh();
};
document.addEventListener("visibilitychange", () => net.refresh());
// Partida de prueba: despliega las dos listas de prueba (se puede deshacer)
document.getElementById("test-armies")!.addEventListener("click", () => {
  applyMap(bus);
  const t = testLists(settings.gameSize);
  bus.dispatch({ type: "setArmies", legion: t.legion, swarm: t.swarm, mission: settings.mission, firstTurn: "tirada", deployment: "alterno" });
  if (!bus.state.rulesMode) bus.dispatch({ type: "setRulesMode", on: true });
  tables.hide();
  cam.reset();
  toast(`Ejércitos de prueba desplegados (${listPoints(t.legion)} y ${listPoints(t.swarm)} puntos) · ${MISSIONS[settings.mission].name}`);
});
missionPanel.onShowSummary = () => endDialog.show(bus.state);
missionPanel.onDiscard = (id) => bus.dispatch({ type: "discardSecondary", id });
missionPanel.canAct = (p) => !runtime.spectate && !replay.active && controllable(factionAt(bus.state, p));
// Repetición (#61)
endDialog.onReplay = () => { stopArrival(); controls.selected.clear(); replay.begin(); };
replay.busy = () => shots.playing;
replay.skipFx = () => shots.finish();
replay.onCommand = (c) => {
  if (!settings.followAi) return;
  const s = bus.state;
  const unit = "unit" in c ? (c as { unit: string }).unit : c.type === "moveMany" ? s.pieces.find((p) => p.id === c.moves[0]?.id)?.unit : null;
  const ps = unit ? s.pieces.filter((p) => p.unit === unit) : [];
  if (ps.length) cam.panTo(ps.reduce((a, p) => a + p.x, 0) / ps.length, ps.reduce((a, p) => a + p.z, 0) / ps.length, 60);
};
replay.onExit = () => refresh();
endDialog.onNewGame = () => armies.show();
let wasOver = bus.state.gameOver;
hud.onSheetToggle = () => hud.renderSelection(bus.state, controls.selected, coherencyWarnings());
hud.onTargetHover = (u) => { targetHover = u; };

const recapBox = new TurnRecapBox();
function refresh(_s?: unknown, cmd?: Command | null) {
  const last = bus.state.rolls.at(-1);
  const log = bus.state.combatLog;
  const newAttacks = cmd && log.length > logLen ? log.slice(logLen) : [];
  logLen = log.length;
  if (newAttacks.length) {
    pieces.hold(newAttacks.flatMap((e) => e.result.slain));
  } else if (shots.playing && cmd) {
    // #175: el ataque que se está viendo sigue hasta el final (antes lo cortaba cualquier orden, como
    // la tirada de carga justo después del fuego defensivo); la tirada nueva sale en la bandeja al acabar
    if (cmd.type === "roll" || cmd.type === "charge" || cmd.type === "reroll") {
      const anim = cmd.type === "reroll" ? cmd.indices : undefined;
      trayAfterShots = () => tray.show(last, true, anim);
    }
  } else {
    if (shots.playing) shots.finish();   // deshacer, rehacer o cargar una mesa: al instante
    if (cmd?.type === "roll" || cmd?.type === "charge") tray.show(last, true);
    else if (cmd?.type === "reroll") tray.show(last, true, cmd.indices);
    else tray.show(last, false);
  }
  renderTray();
  pieces.hills = bus.state.terrain.filter((t) => t.kind === "colina");
  pieces.sync(bus.state);
  statusIcons.sync(bus.state);
  woundBars.sync(bus.state);
  objectives.sync(bus.state);
  opMarkers.sync(bus.state);
  solids.sync(bus.state.terrain);
  applyAtmosphere(bus.state.rulesMode ? bus.state.conditions : undefined);
  if (arriving && arrivalBlocked(bus.state, arriving)) stopArrival();
  if (disembarking && !disembarkMode(bus.state, disembarking).mode) stopDisembark();
  {
    const s = bus.state, dep = s.rulesMode && s.phase === "despliegue";
    const has = (f: Faction) => s.units.some((u) => u.faction === f && DATASHEETS[u.datasheet].abilities.includes("infiltrador") && s.pieces.some((p) => p.unit === u.id));
    table.setPlayers(playersOf(s));
    table.showInfiltration(dep && has(factionAt(s, 0)), dep && has(factionAt(s, 1)));
  }
  missionPanel.render(bus.state);
  recapBox.enabled = settings.turnRecap;
  recapBox.track(bus.state, (p) => !runtime.spectate && controllable(factionAt(bus.state, p)), replay.active || challengeOn);
  if (bus.state.gameOver && !wasOver) { recordCampaign(); recordHistory(); }
  if (bus.state.gameOver && !wasOver && bus.state.mission && !replay.active && !challengeOn && !challengeEnding) setTimeout(() => endDialog.show(bus.state), shots.playing ? 2500 : 600);
  wasOver = bus.state.gameOver;
  if (newAttacks.length) { playAttackFx(newAttacks, { bus, pieces, effects }); shots.playAll(newAttacks, bus.state); }
  soundFor(cmd ?? null);
  battleLog.render(bus.state);
  // Chequeos de moral nuevos (al empezar una fase de mando)
  const ml = bus.state.moraleLog;
  if ((cmd?.type === "nextPhase" || cmd?.type === "endTurn") && ml.length > moraleLen) {
    const rows = ml.slice(moraleLen).map((m) => {
      const u = bus.state.units.find((x) => x.id === m.unit)!;
      const name = DATASHEETS[u.datasheet].name;
      return m.dice === null
        ? `<li><b>${name}</b>: sinapsis → <b class="ok">supera</b></li>`
        : `<li><b>${name}</b>: ${m.dice.length}D6${m.dice.length > 2 ? " (sinapsis)" : ""} = ${m.dice.join(" + ")} = <b>${m.dice.reduce((a, b) => a + b, 0)}</b> (necesita ${m.need}) → ${m.passed ? `<b class="ok">supera</b>` : `<b class="bad">desmoralizada</b>`}</li>`;
    }).join("");
    shots.info(`<div><b>Chequeos de moral</b> <span class="dim">· unidades a la mitad o menos y desmoralizadas</span></div><ul>${rows}</ul>`);
  }
  moraleLen = ml.length;
  controls.prune((id) => !!pieces.placedOf(id));
  hud.render(bus.state);
  attackPanel.refresh();
  renderFightOrder();
  applyPanels();
  netStatus();
  updateReaction();
  if (suggestAt >= 0 && bus.length !== suggestAt) { suggestView.clear(); suggestAt = -1; }
  $btn("suggest").hidden = !bus.state.rulesMode || bus.state.gameOver || (ai.isAiTurn() && !ai.paused) || runtime.online;
  const aiBtn = $btn("bot-phase");
  aiBtn.textContent = settings.aiSide || runtime.spectate ? (ai.paused ? "Reanudar IA" : "Pausar IA") : "IA";
  $btn("stop-watch").hidden = !runtime.spectate;
  aiBtn.title = settings.aiSide ? `La IA (${AI_LEVEL_NAME[settings.aiLevel]}) lleva ${FACTIONS[settings.aiSide].of.replace(/^de /, "").replace(/^del /, "el ")}` : "La IA juega esta fase por el bando activo";
  if (ai.isAiTurn() && !ai.paused) $btn("end-turn").disabled = true;
  if (runtime.online) aiBtn.hidden = true;
  hud.renderSelection(bus.state, controls.selected, coherencyWarnings());
  if (net?.session?.role !== "guest" && !replay.active) writeTable(bus.serialize());   // el invitado no pisa su mesa guardada
}
bus.onChange(refresh);
// En línea: aviso (una vez por fase) cuando te toca golpear en el combate del turno rival
let fightNotice = "";
bus.onChange(() => {
  const s = bus.state, me = runtime.online ? runtime.localSide : null;
  if (!me || !s.rulesMode || s.phase !== "combate" || factionAt(s, s.active) === me) return;
  const key = `${s.turn}.${s.active}`, p = fightPicker(s);
  if (key === fightNotice || p === null || factionAt(s, p) !== me) return;
  fightNotice = key;
  toast("Te toca combatir con tus unidades trabadas: tu rival no puede cerrar la fase hasta que golpeen.");
});
refresh();
if (startupNotice) { const t = startupNotice; setTimeout(() => toast(t), 1200); }

// --- Teclado -------------------------------------------------------------
window.addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement)?.tagName === "INPUT" || modal.open) return;
  const mod = e.ctrlKey || e.metaKey;
  if (replay.active) {
    if (e.code === "Escape") replay.exit();
    if (e.code === "Space") { e.preventDefault(); replay.togglePlay(); }
    return;
  }
  if (mod && e.code === "KeyZ" && !e.shiftKey) { e.preventDefault(); e.altKey ? bus.undo() : undoMine(); return; }
  if (mod && (e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey))) { e.preventDefault(); bus.redo(); return; }
  if (mod) return;
  if (e.code === "KeyG") { gridOn = !gridOn; table.setGridVisible(gridOn); document.getElementById("grid")!.classList.toggle("on", gridOn); }
  if (e.code === "KeyH") showSuggestion();
  if (e.code === "KeyV") document.getElementById("topdown")!.classList.toggle("on", cam.topDown);
  if (e.code === "Space") { e.preventDefault(); hud.rollNow(); }
  if (e.code === "Equal" || e.code === "NumpadAdd") hud.rollMore(1);
  if (e.code === "Minus" || e.code === "NumpadSubtract") hud.rollMore(-1);
  if (e.code === "Enter") hud.advance();
  if (e.code === "KeyM") tape.toggle();
  if (e.code === "KeyC") cycleRange(e.shiftKey ? -1 : 1);
  if (e.code === "Escape") { if (homing) { homing = null; document.body.classList.remove("placing"); } else if (disembarking) stopDisembark(); else if (arriving) stopArrival(); else tape.escape(); }
  if (e.code === "KeyB") cam.focus(TRAY.x, TRAY.z, 24);
  if (e.code === "KeyT") setTerrainEdit(pieces.terrainLocked);
  if (e.code === "Delete" || e.code === "Backspace") {
    e.preventDefault();
    if (!pieces.terrainLocked) deleteSelectedTerrain();
    // Mesa libre: Supr retira las miniaturas seleccionadas (se puede deshacer)
    const minis = [...controls.selected].filter((id) => pieces.pieceOf(id));
    if (minis.length) {
      if (bus.state.rulesMode) toast("En modo reglas las bajas las quitan los ataques. Para retirar a mano, cambia a Mesa libre.");
      else { bus.dispatch({ type: "removePieces", ids: minis }); toast(`${minis.length} retirada${minis.length > 1 ? "s" : ""} (Ctrl+Z para deshacer)`); }
    }
  }
});

// --- Bucle ---------------------------------------------------------------
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  cam.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener("resize", resize);
applyGraphics();
resize();

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  cam.update(dt);
  pieces.animate = settings.animations;
  pieces.update(dt);
  statusIcons.enabled = settings.statusIcons && !replay.active;
  statusIcons.update(pieces, THREE.MathUtils.clamp(cam.zoom / 45, 0.7, 2.2));
  woundBars.enabled = settings.woundBars;
  woundBars.update(pieces, THREE.MathUtils.clamp(cam.zoom / 45, 0.7, 2.2));
  objectives.update(dt);
  effects.update(dt);
  solids.group.visible = (bus.state.rulesMode && pieces.dragging.size > 0) || !terrainPanel.hidden;
  ai.update(dt);
  replay.update(dt);
  stormTick(dt);
  const targets = targetHover ? new Set(bus.state.pieces.filter((p) => p.unit === targetHover).map((p) => p.id)) : undefined;
  const shockedIds = bus.state.rulesMode ? new Set(bus.state.pieces.filter((p) => bus.state.units.find((u) => u.id === p.unit)?.shocked).map((p) => p.id)) : undefined;
  updateGuide();
  los.update(bus.state, targetHover ? actor() : null, targetHover);
  if (tutorial.active && los.group.children.length) { tutorial.flag("los"); tutorialTick(); }
  pieces.matPending.opacity = 0.35 + 0.3 * Math.sin(performance.now() / 260);
  pieces.highlight(controls.selected, controls.hovered, controls.selected.size ? coherencyWarnings() : undefined, targets, shockedIds, canTargetIds, pendingIds);
  shots.update(dt);
  ranges.update(pieces, controls.selected);
  tape.update();
  updateMoveRings();
  tray.update(dt);
  if (key.castShadow) {
    scene.updateMatrixWorld();
    const sig = shadowSignature();
    if (sig !== shadowSig) { shadowSig = sig; renderer.shadowMap.needsUpdate = true; }
  }
  renderer.render(scene, cam.camera);
  placeTargetLabels();
});

// Tutorial (#48)
const tutorial = new Tutorial(bus);
tutorial.onStart = () => {
  if (!document.body.classList.contains("no-help")) togglePanel("help");
  cam.reset(); controls.selected.clear(); controls.onSelectionChange(); ai.paused = false; armies.hide?.(); tables.hide(); refresh(); };
const tutorialTick = () => tutorial.check({ s: bus.state, selected: controls.selected });
bus.onChange(() => tutorialTick());
const prevSel = controls.onSelectionChange;
controls.onSelectionChange = () => { prevSel(); tutorialTick(); };

// Sensación de juego (#53): trazadoras, sonidos, velocidad de los ataques y registro
battleLog.onToggle = (on) => { missionPanel.hiddenByLog = on; missionPanel.render(bus.state); battleLog.render(bus.state); };
const soundBtn = document.getElementById("sound-btn")!;
const paintSound = () => { soundBtn.textContent = sfx.on ? "Sonido" : "Sin sonido"; soundBtn.classList.toggle("on", sfx.on); };
soundBtn.addEventListener("click", () => { sfx.setOn(!sfx.on); paintSound(); sfx.play("clic"); });
paintSound();
const speedSel = document.getElementById("dice-speed") as HTMLSelectElement;
const applySpeed = () => {
  const v = settings.diceSpeed;
  const k = v === "rapido" ? 2.5 : 1;
  shots.speed = k; tray.speed = k; effects.speed = v === "rapido" ? 1.6 : 1;
  shots.instant = v === "instante";
};
speedSel.value = settings.diceSpeed;
applySpeed();
speedSel.addEventListener("change", () => { settings.diceSpeed = speedSel.value as typeof settings.diceSpeed; saveSettings(); applySpeed(); });
shots.onStep = (n) => sfx.play("dados", 1 + Math.min(2, Math.floor(n / 10)));

/** Sonidos de las órdenes que no son ataques. */
function soundFor(cmd: Command | null) {
  const s = bus.state;
  if (cmd?.type === "roll" || cmd?.type === "reroll") sfx.play("dados");
  if (cmd?.type === "charge" || (cmd?.type === "reactCharge")) { const c = Object.values(s.turnLog.charges ?? {}).at(-1); if (c) sfx.play("carga"); }
  const vp = (s.vp?.[0] ?? 0) + (s.vp?.[1] ?? 0);
  if (vp > lastVp) sfx.play("pv", 1, 0.2);
  lastVp = vp;
  const tk = `${s.turn}-${s.active}`;
  if (s.rulesMode && s.phase === "mando" && tk !== lastTurnSound) { sfx.play("turno"); }
  lastTurnSound = tk;
}

// Pantalla de inicio (#54) y ajustes (#55)
const menu = new StartMenu();
const settingsDlg = new SettingsDialog();
sfx.setVolume(settings.volume);
settingsDlg.sound = { get: () => sfx.on, set: (v) => { if (v !== sfx.on) { sfx.setOn(v); paintSound(); } }, volume: (v) => sfx.setVolume(v) };
settingsDlg.onChange = () => {
  sfx.setAmbient(settings.ambient);
  if (`${settings.palette}|${settings.legionScheme}|${settings.swarmScheme}` !== PALETTE_AT_START) { toast("Cambiando los colores…"); setTimeout(() => location.reload(), 300); } speedSel.value = settings.diceSpeed; applySpeed(); applyGraphics(); guideKey = ""; refresh(); };
menu.continueInfo = () => {
  const s = bus.state;
  if (!s.pieces.length && !bus.length) return null;
  if (s.rulesMode && s.units.length) return s.gameOver ? "partida terminada" : `ronda ${s.turn} · ${s.mission ? MISSIONS[s.mission].name : "sin misión"}`;
  return `${s.pieces.length} miniaturas en la mesa`;
};
menu.onTutorial = () => { runtime.spectate = false; tutorial.start(); };
menu.onArmies = () => armies.show();
menu.onOnline = () => net.show();
menu.onSettings = () => settingsDlg.show();
menu.onFree = () => { runtime.spectate = false; if (bus.state.rulesMode) bus.dispatch({ type: "setRulesMode", on: false }); toast("Mesa libre: mueve lo que quieras, tira dados y mide. «Modo reglas» activa el reglamento."); };
menu.onQuick = (q) => {
  runtime.spectate = q.side === "mirar";
  const qp = quickPlayers(q), [pa, pb] = qp.players;
  settings.aiSide = q.side === "mirar" ? pa : qp.ai;
  settings.aiLevel = q.level; settings.mission = q.mission; settings.map = q.map;
  saveSettings();
  settings.gameSize = q.size ?? 1000; saveSettings();
  const size = settings.gameSize;
  let lists = testLists(size);
  if (q.lists === "azar") {
    const seed = Math.floor(Math.random() * 2 ** 30);
    lists = { ...lists, [pa]: randomList(pa, seed, size), [pb]: randomList(pb, seed + 1, size) };
  } else if (q.lists === "mias") {
    const mine = armies.current();
    const bad = qp.players.some((f) => validateList(mine[f], f, size).length);
    if (bad) toast(`Tus listas de Ejércitos no valen para ${size} puntos: se usan las de prueba.`);
    else lists = { ...lists, [pa]: mine[pa], [pb]: mine[pb] };
  }
  applyMap(bus);
  settings.conditions = q.conditions ?? ""; saveSettings();
  const myFd = q.disposition && q.disposition !== "azar" ? q.disposition : null;
  const fds: [ForceDisposition | null, ForceDisposition | null] = q.side === "mirar" ? [null, null] : pa === q.side ? [myFd, null] : [null, myFd];
  bus.dispatch({ type: "setArmies", legion: lists[pa], swarm: lists[pb], ...(pa === DEFAULT_PLAYERS[0] && pb === DEFAULT_PLAYERS[1] ? {} : { players: qp.players }), mission: q.mission, dispositions: fds, secondaries: q.secondaries ?? true, firstTurn: "tirada", deployment: "alterno", ...(q.conditions ? { conditions: q.conditions } : {}) });
  if (!bus.state.rulesMode) bus.dispatch({ type: "setRulesMode", on: true });
  ai.paused = false;
  controls.selected.clear(); controls.onSelectionChange();
  cam.reset();
  if (q.side !== "mirar" && seatOf(bus.state, q.side) === 1) cam.sideOf(1);
  if (runtime.spectate) { settings.followAi = true; toast(`${MISSIONS[q.mission].name}: IA ${AI_LEVEL_NAME[q.level]} contra IA ${AI_LEVEL_NAME[q.level]}. Pausa con el botón de la IA; «Dejar de mirar» te devuelve la mesa.`); return; }
  toast(`${MISSIONS[q.mission].name} contra la IA (${AI_LEVEL_NAME[q.level]}). Coloca tu ejército y pulsa Empezar partida.`);
};
// Campaña (#70)
const campaign = new CampaignDialog();
campaign.lists = (which, size = 1000) => {
  if (which === "prueba") return testLists(size);
  if (which === "azar") { const seed = Math.floor(Math.random() * 2 ** 30); return { legion: randomList("legion", seed, size), swarm: randomList("swarm", seed + 1, size) }; }
  const l = armies.current();
  const bad = (["legion", "swarm"] as const).filter((f) => validateList(l[f], f, size).length);
  return bad.length ? "Tus listas de Ejércitos no son válidas: corrígelas o usa las de prueba." : { legion: l.legion, swarm: l.swarm };
};
campaign.onPlay = (c, n) => {
  const b = CAMPAIGN[n - 1];
  runtime.spectate = false;
  settings.aiSide = opponentOf({}, c.side);
  settings.aiLevel = c.level;
  saveSettings();
  bus.dispatch({ type: "setTerrain", pieces: randomMap(c.seed + n * 7919) });
  bus.dispatch({ type: "setArmies", legion: c.lists.legion, swarm: c.lists.swarm, mission: b.mission, campaign: n, firstTurn: "tirada", deployment: "alterno", ...(b.conditions ? { conditions: b.conditions } : {}) });
  if (!bus.state.rulesMode) bus.dispatch({ type: "setRulesMode", on: true });
  ai.paused = false;
  controls.selected.clear(); controls.onSelectionChange();
  cam.reset();
  if (seatOf(bus.state, c.side) === 1) cam.sideOf(1);
  toast(`${b.name}: ${b.intro} Coloca tu ejército y pulsa Empezar partida.`);
};
menu.onCampaign = () => campaign.show();
// Historial (#79): cada partida acabada contra la IA (sin red, sin mirar), una sola vez
const records = new RecordDialog();
// Códice (#91)
const codex = new Codex();
menu.onCodex = () => codex.show();
hud.onCodex = (d) => codex.show(d as never);
// Desafíos (#92)
const challenges = new ChallengeDialog();
menu.onChallenges = () => challenges.show();
const challengeInfo = () => {
  const b = loadStars(), n = CHALLENGES.reduce((a, c) => a + (b[c.id] ?? 0), 0);
  document.getElementById("menu-challenge-info")!.textContent = n ? `${n} de ${CHALLENGES.length * 3} estrellas` : "cinco escenarios con estrellas";
};
challengeInfo();
challenges.onChange = () => { challengeOn = !!challenges.active; document.body.classList.toggle("in-challenge", challengeOn); challengeInfo(); };
challenges.onPlay = (c) => {
  runtime.spectate = false;
  settings.aiSide = opponentOf({}, c.side);
  settings.aiLevel = "normal";
  saveSettings();
  stopArrival();
  setupChallenge(bus, c);
  ai.paused = false;
  controls.selected.clear(); controls.onSelectionChange();
  cam.reset();
  if (seatOf(bus.state, c.side) === 1) cam.sideOf(1);
  refresh();
};
bus.onChange(() => {
  if (!challenges.active || replay.active || challengeEnding) return;
  const r = challenges.active.check(bus.state, challenges.memo);
  if (r.over) { challengeEnding = true; ai.paused = true; setTimeout(() => { challenges.finish(r); challengeInfo(); challengeEnding = false; checkAchievements(); }, 1200); }
});
menu.onRecord = () => records.show();
let recordedSig = "";
function recordHistory() {
  const s = bus.state;
  if (!settings.aiSide || runtime.online || runtime.spectate || replay.active || !s.mission || challengeOn || challengeEnding) return;
  const sig = `${bus.seed}:${bus.total}:${s.vp?.join("-")}`;
  if (sig === recordedSig) return;
  recordedSig = sig;
  const rec = recordGame(s, opponentOf(s, settings.aiSide), settings.aiLevel);
  const pts = s.units.filter((u) => u.faction === rec.side).reduce((n, u) => n + unitCost(u), 0);
  checkAchievements({ rec, s, points: pts });
}
/** Logros (#93): tras una partida, un desafío o una campaña. */
function checkAchievements(last?: { rec: import("./ui/record").GameRecord; s: import("./core/state").GameState; points: number }) {
  const c = loadCampaign(), sc = c ? campaignScore(c) : null;
  const fresh = unlock({ records: loadRecords(), last, stars: loadStars(), campaignWon: !!(c && sc?.over && sc.winner === c.side) });
  if (fresh.length) setTimeout(() => toast(`★ Logro${fresh.length > 1 ? "s" : ""}: ${fresh.map((a) => a.name).join(", ")}`), 2600);
}
function campaignInfo() {
  const c = loadCampaign(), el = document.getElementById("menu-campaign-info")!;
  el.textContent = !c ? "tres batallas seguidas contra la IA" : c.results.length >= CAMPAIGN.length ? "campaña terminada: ver el resultado" : `en curso: batalla ${c.results.length + 1} de ${CAMPAIGN.length}`;
}
campaignInfo();
campaign.onChange = campaignInfo;
endDialog.onCampaign = () => campaign.show();
/** Al acabar una batalla de la campaña, se apunta el resultado (una sola vez). */
function recordCampaign() {
  const s = bus.state, c = loadCampaign();
  if (!c || !s.campaignBattle || replay.active) return;
  const next = recordBattle(c, s);
  if (next) { saveCampaign(next); campaignInfo(); checkAchievements(); }
}
if (settings.showMenu) menu.show();

// Para pruebas desde la consola
(window as unknown as { mesa: unknown }).mesa = { aim: (t: string) => aim(t), attackPanel, bus, renderer, scene, replay, los, suggestView, showSuggestion, hoverTarget: (u: string | null) => { targetHover = u; }, cam, pieces, controls, tape, ranges, tray, tables, shots, armies, ai, endDialog, codex, fightOptions, net, tactics: { aiStep, fightStep, canFight, aiPlayPhase }, stateHash };
