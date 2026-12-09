import type { ForceDisposition } from "../rules/primaries";
import type { Faction } from "../core/state";
import type { MissionId } from "../rules/missions";

// Ajustes de la partida que no forman parte del estado: quién lleva la IA, su nivel y la misión
// elegida para la próxima partida. Se recuerdan en el navegador.

export type AiLevel = "facil" | "normal" | "dificil";
export interface GameSettings {
  aiSide: Faction | null; aiLevel: AiLevel; mission: MissionId; dispositions: [ForceDisposition | "azar", ForceDisposition | "azar"]; map: "actual" | "ejemplo" | "aleatorio" | "urbano" | "llanura" | "bosque"; diceSpeed: "normal" | "rapido" | "instante";
  /** Ajustes (#55) */
  volume: number; followAi: boolean; guideRings: boolean; confirmAdvance: boolean; hoverTips: boolean; showMenu: boolean; animations: boolean; statusIcons: boolean; woundBars: boolean; secondaries: boolean; turnRecap: boolean;
  /** Gráficos (#58): alta = sombras suaves y pantalla nítida; rapida = sin sombras y a 1×. */
  graphics: "alta" | "rapida";
  /** Condiciones de batalla de la próxima partida (#68). */
  conditions: "" | "noche" | "tormenta";
  /** Tamaño de la interfaz (#69): 0,85 a 1,3. */
  uiScale: number;
  /** Colores de bando (#74): normales o para daltónicos (azul y naranja). */
  palette: "normal" | "daltonico";
  /** Esquemas de color de cada bando (#77). */
  legionScheme: "azul" | "carmesi" | "verde" | "gris";
  swarmScheme: "morado" | "carmesi" | "pantano" | "ocre";
  /** Ambiente sonoro (#86): 0 apagado … 1 alto. */
  ambient: number;
  /** Tamaño de partida (#88): 500 o 1000 puntos. */
  gameSize: 500 | 1000;
  /** Facciones de cada asiento en Ejércitos (fase 54): el primero despliega abajo y juega primero si gana la tirada. */
  players: [Faction, Faction];
}

const KEY = "mesa-de-guerra.ajustes";
const DEFAULTS: GameSettings = { aiSide: "swarm", aiLevel: "normal", mission: "disposicion", dispositions: ["azar", "azar"], map: "actual", diceSpeed: "normal",
  volume: 0.55, followAi: true, guideRings: true, confirmAdvance: true, hoverTips: true, showMenu: true, animations: true, statusIcons: true, woundBars: true, secondaries: true, turnRecap: true, graphics: "alta", conditions: "", uiScale: 1, palette: "normal", legionScheme: "azul", swarmScheme: "morado", ambient: 0.35, gameSize: 1000, players: ["legion", "swarm"] };

export const AI_LEVEL_NAME: Record<AiLevel, string> = { facil: "Fácil", normal: "Normal", dificil: "Difícil" };

export const settings: GameSettings = (() => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null");
    // Fase 34: quien tenía ajustes de antes pasa a la misión de la 11.ª
    if (d && typeof d === "object") return { ...DEFAULTS, ...d, ...(d.dispositions ? {} : { mission: "disposicion" }) };
  } catch { /* nada */ }
  return { ...DEFAULTS };
})();

/** Estado de la sesión (no se guarda): la IA en pausa deja jugar su bando a mano. */
/** spectate (#67): la IA juega los dos bandos y el jugador solo mira. */
export const runtime: { aiPaused: boolean; online: boolean; localSide: Faction | null; spectate: boolean } = { aiPaused: false, online: false, localSide: null, spectate: false };

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* nada */ }
}
