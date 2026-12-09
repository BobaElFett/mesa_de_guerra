import type { Faction, ModelKind } from "../core/state";

// Hojas de datos del reglamento v0.1 (pestaña «Reglamento» del documento del proyecto).
// Mecánica al estilo del género: atributos por miniatura y perfiles de arma.
// Nombres y números son propios de Mesa de Guerra.

/** Cantidad de dados: un número fijo o una tirada (D3, D6, 2D6, D3+3, D6+1…). */
export type Dice = number | `${"" | "2"}D${3 | 6}` | `${"" | "2"}D${3 | 6}+${number}`;

/** Una tirada desmontada: `n` dados de `sides` caras más `plus`. */
export function parseDice(d: Dice): { n: number; sides: number; plus: number } {
  if (typeof d === "number") return { n: 0, sides: 6, plus: d };
  const m = /^(\d*)D(\d)(?:\+(\d+))?$/.exec(d);
  if (!m) return { n: 0, sides: 6, plus: 0 };
  return { n: m[1] ? Number(m[1]) : 1, sides: Number(m[2]), plus: m[3] ? Number(m[3]) : 0 };
}
/** Valor medio de una tirada. */
export function avgDice(d: Dice): number {
  const { n, sides, plus } = parseDice(d);
  return n * (sides + 1) / 2 + plus;
}

/** Tipo de unidad (palabras clave de 11.ª que usan las reglas). */
export type UnitType = "infanteria" | "montada" | "vehiculo" | "monstruo" | "bestia" | "enjambre";

export type WeaponAbility =
  | { kind: "asalto" } | { kind: "pesada" } | { kind: "pistola" }
  | { kind: "rafaga"; x: number } | { kind: "sostenida"; x: number }
  /** Letal; con `notVs`, no contra esos tipos de unidad (p. ej. «Letal: no monstruos ni vehículos»). */
  | { kind: "letal"; notVs?: UnitType[] } | { kind: "devastadora" }
  /** Explosiva X (11.ª, 24.05): X dados de ataque más por cada 5 miniaturas del objetivo (X = 1 si no se dice). */
  | { kind: "explosiva"; x?: number } | { kind: "torrente" }
  /** Un solo uso (11.ª, 24.26): solo se puede elegir para atacar una vez por batalla. */
  | { kind: "unUso" }
  /** Cazador (11.ª): solo puede atacar a unidades de esos tipos. */
  | { kind: "cazador"; vs: UnitType[] }
  /** Precisión (#103): ignora la cobertura, +1 para herir a personajes y puede apuntar a uno protegido por su escuadra. */
  | { kind: "precision" }
  /** Indirecto (#113): puede disparar sin línea de visión, con −1 para impactar y el objetivo en cobertura. */
  | { kind: "indirecto" }
  /** Veneno (#121): hiere como mucho a 4+, sea cual sea la Resistencia. */
  | { kind: "veneno" }
  // Habilidades de arma de la 11.ª edición (fase 30)
  /** Gemela: se puede repetir la tirada para herir. */
  | { kind: "gemela" }
  /** Fusión X: +X al daño si el objetivo está a la mitad del alcance o menos. */
  | { kind: "fusion"; x: number }
  /** Peligrosa: tras atacar, una tirada de peligro (1–2 en 1D6: herida mortal a la propia unidad). */
  | { kind: "peligrosa" }
  /** Ataques extra: en combate golpea además del arma elegida. */
  | { kind: "ataquesExtra" }
  /** Anti-X Y+: contra ese tipo de unidad, un Y+ sin modificar al herir es crítico. */
  | { kind: "anti"; vs: UnitType; x: number }
  /** Ignora cobertura. */
  | { kind: "ignoraCobertura" }
  /** Ataque psíquico. */
  | { kind: "psiquica" };

export interface Weapon {
  id: string;
  name: string;
  /** Pulgadas, o "CC" para cuerpo a cuerpo. */
  range: number | "CC";
  attacks: Dice;
  /** Tirada para impactar (2–6); null con Torrente (impacta solo). */
  skill: number | null;
  strength: number;
  /** Penetración: 0, −1, −2… */
  ap: number;
  damage: Dice;
  abilities: WeaponAbility[];
  /**
   * Perfil alternativo (11.ª, 04.01.03): esta arma es otro perfil del arma `profileOf`. Quien lleva
   * el arma puede atacar con uno u otro perfil, pero solo con uno cada vez que la elige.
   */
  profileOf?: string;
}

export interface Profile {
  M: number;    // movimiento (")
  T: number;    // resistencia
  Sv: number;   // salvación (3 = 3+)
  Inv?: number; // invulnerable
  W: number;    // heridas
  Ld: number;   // liderazgo (6 = 6+ con 2D6)
  OC: number;   // control de objetivo
}

export type UnitAbility =
  // Habilidades que ya tenía el motor
  | "sinaptico" | "rapidez" | "despliegueProfundo" | "tuneles" | "infiltrador" | "vuelo" | "impacto" | "sanador"
  | "estandarte" | "contraataque" | "reparar" | "sigilo"
  // Habilidades de ficha de la 11.ª edición (fase 30)
  | "horaGloriosa" | "destructor" | "guardiaHoja" | "alzarEstandarte" | "opticas" | "disciplina" | "sabiduria"
  | "furiaPrimera" | "cupula" | "aceleron" | "embate" | "voluntadColmena" | "neurocitos" | "solitario" | "tentaculos"
  | "gritoMortal" | "espectaculo" | "minaFlotante" | "depredadores" | "alfa" | "camaleon"
  // Fidelidad a la 11.ª (fase 47)
  | "acumen" | "solitarioVehiculo" | "capucha" | "velo" | "pilar" | "humoVelado"
  // Fidelidad a la 11.ª (fase 48)
  | "liderBestia" | "asaltoAbrasador" | "horroresAcechantes" | "muerteDesdeAbajo" | "rastroFeromonas" | "campoMinas"
  // Fidelidad a la 11.ª (fase 49)
  | "enjambreAlado" | "sembrarMinas" | "baliza" | "opticasEspeciales"
  // Fidelidad a la 11.ª (fase 52)
  | "estratega"
  // Necrones (fase 54)
  | "reanimacion" | "voluntad" | "implacable" | "orbe" | "estrategiaAdaptativa" | "logicaEngramatica"
  | "ritosReanimacion" | "tecnomante" | "heraldo" | "rayoVivo" | "legion" | "erradicacion" | "protocolosGuardian"
  | "torbellino" | "plasmacito" | "hambre" | "cazadoresHiperespacio" | "formaEspectral" | "autodestruccion"
  | "enjambreChirriante" | "optimizados" | "horroresTunel" | "aniquilacion" | "barcazaReparadora";

/**
 * Equipo opcional (#63): cambia un arma por otra en el líder, en una miniatura normal o en todas.
 * Dos opciones de líder o de todas que cambian la misma arma se excluyen; las de «uno» se suman
 * (cada una, una miniatura distinta).
 */
export interface WargearOption {
  id: string;
  name: string;
  who: "lider" | "uno" | "todos";
  /** Arma que se cambia; con una lista se cambian todas por `with`; vacía, se añade `with`. */
  replace: string | string[];
  /** El arma (o las armas) que se lleva en su lugar. */
  with: string | string[];
  /** Coste: por la unidad o, con `perModel`, por cada miniatura. */
  points: number;
  perModel?: boolean;
  /** Solo con la unidad a este tamaño o más. */
  minModels?: number;
  /** Opciones que no se pueden llevar a la vez que esta. */
  excludes?: string[];
  /** Cupo «una por cada N miniaturas»: las opciones con la misma clave suman como mucho eso. */
  quota?: { key: string; per: number };
  /** Equipo que no es un arma (Escudo de reliquia): heridas de más para quien lo lleva. */
  wounds?: number;
  /** Equipo que da salvación invulnerable a quien lo lleva (Escudo de dispersión: 4+). */
  inv?: number;
}

export interface Datasheet {
  id: DatasheetId;
  name: string;
  faction: Faction;
  profile: Profile;
  /** Tamaños permitidos y su coste (`points3`: lo que cuesta la 3.ª unidad igual y siguientes). */
  sizes: { models: number; points: number; points3?: number }[];
  /** Desde qué unidad igual se cobra `points3` (3 si no se dice; 2 en Technomancer y Canoptek Wraiths). */
  pointsFrom?: number;
  /** Tipo de unidad (11.ª): infantería, vehículo, monstruo… */
  type: UnitType;
  /** Línea de batalla: se pueden llevar el doble de unidades iguales. */
  battleline?: boolean;
  /** Personaje de apoyo: va con una escuadra aunque ya lleve líder. */
  support?: boolean;
  /** Palabras clave que usan las estratagemas (11.ª). */
  keywords?: ("explosivos" | "humo" | "andador" | "transporte")[];
  /** Transporte (11.ª, 18.01): cuántas miniaturas caben y Plataforma de tiro X. */
  transport?: {
    capacity: number; firingDeck?: number;
    /** Quién puede subir (si no se dice, la infantería de la Legión sin armadura pesada) y si admite personajes de infantería de su facción (cuentan en la capacidad). */
    riders?: DatasheetId[]; characters?: number;
  };
  /** Dañado X: con X heridas o menos, −1 para impactar. */
  damaged?: number;
  /** Muerte explosiva X: al caer, con un 6, X heridas mortales a cada unidad a 6". */
  deadlyDemise?: Dice;
  /** Armas de cada miniatura normal. */
  weapons: string[];
  /** Armas del líder de la unidad (sargento), si cambian. */
  leaderWeapons?: string[];
  abilities: UnitAbility[];
  /** Modelo 3D con el que se dibuja (provisional hasta la fase 3 para algunas). */
  model: ModelKind;
  character?: boolean;
  /** Escuadras que este personaje puede liderar. */
  leads?: DatasheetId[];
  /** Equipo opcional (#63). */
  options?: WargearOption[];
  /** Vehículo o monstruo (misiones como Coloso). */
  big?: boolean;
}

export type DatasheetId =
  | "capitan" | "asalto" | "fuegoPesado" | "andador" | "exterminadores"
  | "tirano" | "garras" | "escupidores" | "nodo" | "acechadores"
  | "motoristas" | "carnifice" | "psiquico" | "mente" | "francotiradores" | "gargolas"
  | "saltadores" | "medico" | "biomorteros" | "reventadores"
  | "tanque" | "portaestandarte" | "guardiana" | "devorador"
  | "guardiaHonor" | "ingeniero" | "aguijones" | "lictor" | "transporte"
  // Necrones (fase 54)
  | "overlord" | "guardianReal" | "tecnomante" | "plasmante" | "guerrerosNecron" | "inmortales" | "lychguard"
  | "skorpekh" | "desollados" | "marcasMuerte" | "espectros" | "escarabajos" | "lokhustPesados" | "ofidios"
  | "arcaJuicio" | "arcaFantasma";

/** Qué hace cada habilidad de arma (#110), para el Códice y las fichas. */
export const WEAPON_ABILITY_TEXT: Record<WeaponAbility["kind"], { name: string; text: string }> = {
  asalto: { name: "Asalto", text: "Puede disparar aunque la unidad haya avanzado." },
  pesada: { name: "Pesada", text: "+1 para impactar si la unidad no ha movido más de 3\" este turno." },
  pistola: { name: "Corto alcance", text: "Puede disparar estando trabada en combate, contra la unidad con la que combate. La infantería que dispara armas de corto alcance no dispara las demás, y al revés." },
  rafaga: { name: "Ráfaga X", text: "+X ataques si el objetivo está a la mitad del alcance o menos." },
  sostenida: { name: "Sostenida X", text: "Cada 6 para impactar genera X impactos más." },
  letal: { name: "Letal", text: "Cada 6 para impactar hiere sin tirar para herir." },
  devastadora: { name: "Devastadora", text: "Cada 6 para herir no permite salvación." },
  explosiva: { name: "Explosiva X", text: "+X ataques por cada 5 miniaturas de la unidad objetivo (X = 1 si no se indica). No dispara a unidades trabadas." },
  unUso: { name: "Un solo uso", text: "Solo se puede usar para atacar una vez por batalla." },
  cazador: { name: "Cazador", text: "Solo puede atacar a unidades de los tipos indicados." },
  torrente: { name: "Torrente", text: "Impacta siempre, sin tirar para impactar." },
  veneno: { name: "Veneno", text: "Hiere a 4+ como mucho, aunque la Resistencia del objetivo sea mayor." },
  indirecto: { name: "Indirecto", text: "Puede disparar a un enemigo que no ve (si no se ha avanzado): el objetivo cuenta en cobertura, no se repiten las tiradas y fallan los 1–5 sin modificar (1–3 si la unidad no se ha movido y otra unidad tuya ve al objetivo)." },
  precision: { name: "Precisión", text: "Puede apuntar a un personaje protegido por su escuadra." },
  gemela: { name: "Gemela", text: "Se puede repetir la tirada para herir." },
  fusion: { name: "Fusión X", text: "+X al daño si el objetivo está a la mitad del alcance o menos." },
  peligrosa: { name: "Peligrosa", text: "Después de atacar con ella, tira 1D6: con 1–2 la propia unidad sufre 1 herida mortal (3 si es un vehículo o monstruo)." },
  ataquesExtra: { name: "Ataques extra", text: "En combate golpea con ella además de con el arma que elija." },
  anti: { name: "Anti-X Y+", text: "Contra ese tipo de unidad, cada Y+ sin modificar al herir es una herida crítica." },
  ignoraCobertura: { name: "Ignora cobertura", text: "El objetivo no se beneficia de la cobertura." },
  psiquica: { name: "Psíquica", text: "Es un ataque psíquico." },
};

const w = (id: string, name: string, range: number | "CC", attacks: Dice, skill: number | null,
  strength: number, ap: number, damage: Dice, abilities: WeaponAbility[] = []): Weapon =>
  ({ id, name, range, attacks, skill, strength, ap, damage, abilities });

// Perfiles de la 11.ª edición (fase 30): los números vienen de las hojas de datos equivalentes
// (Wahapedia, datos del 23-11-2026); los nombres y los textos son de Mesa de Guerra.
const AS = { kind: "asalto" } as const, PE = { kind: "pesada" } as const, PI = { kind: "pistola" } as const;
const LE = { kind: "letal" } as const, DV = { kind: "devastadora" } as const, EX = { kind: "explosiva" } as const;
const TO = { kind: "torrente" } as const, PR = { kind: "precision" } as const, IN = { kind: "indirecto" } as const;
const GE = { kind: "gemela" } as const, PG = { kind: "peligrosa" } as const, XA = { kind: "ataquesExtra" } as const;
const PS = { kind: "psiquica" } as const;
const RF = (x: number) => ({ kind: "rafaga" as const, x });
const SH = (x: number) => ({ kind: "sostenida" as const, x });
const ME = (x: number) => ({ kind: "fusion" as const, x });
const BL = (x: number) => ({ kind: "explosiva" as const, x });
const OS = { kind: "unUso" } as const;
/** Otro perfil del arma `base` (11.ª, armas con varios perfiles). */
const alt = (base: string, x: Weapon): Weapon => ({ ...x, profileOf: base });

export const WEAPONS: Record<string, Weapon> = Object.fromEntries([
  // --- Legión Astral: a distancia ----------------------------------------------------
  w("pistolaBolter", "Pistola bólter", 12, 1, 3, 5, -1, 1, [PI]),
  w("pistolaPesada", "Pistola bólter pesada", 18, 1, 3, 5, -1, 1, [PI]),
  w("pistolaPesadaMaestra", "Pistola bólter pesada", 18, 1, 2, 5, -1, 1, [PI]),
  w("pistolaPlasma", "Pistola de plasma — estándar", 12, 1, 3, 7, -2, 1, [PI]),
  alt("pistolaPlasma", w("pistolaPlasmaSobre", "Pistola de plasma — sobrecarga", 12, 1, 3, 8, -3, 2, [PI, PG])),
  w("pistolaPlasmaMaestra", "Pistola de plasma — estándar", 12, 1, 2, 7, -2, 1, [PI]),
  alt("pistolaPlasmaMaestra", w("pistolaPlasmaMaestraSobre", "Pistola de plasma — sobrecarga", 12, 1, 2, 8, -3, 2, [PI, PG])),
  w("pistolaVolkiteMaestra", "Pistola volkite", 12, 1, 2, 5, 0, 2, [PI, DV]),
  w("pistolaVolkite", "Pistola volkite", 12, 1, 3, 5, 0, 2, [PI, DV]),
  w("pistolaLlamas", "Pistola lanzallamas", 9, 3, null, 4, 0, 1, [PI, TO]),
  w("pistolaAbsolvedora", "Pistola absolvedora", 18, 1, 3, 5, -2, 2, [PI]),
  w("pistolaGrav", "Pistola gravitatoria", 12, 2, 2, 2, -1, 3, [PI, { kind: "anti", vs: "vehiculo", x: 2 }]),
  w("rifleBolter", "Rifle bólter — saturación", 24, 2, 3, 5, -1, 1, [AS, RF(1)]),
  alt("rifleBolter", w("rifleBolterFijo", "Rifle bólter — fuego concentrado", 24, 1, 3, 6, -1, 2, [RF(1), PE])),
  w("bolterMaestro", "Bólter de maestro", 24, 2, 2, 5, -1, 2, [RF(1), AS]),
  w("bolterForja", "Bólter de forja", 24, 3, 2, 5, -1, 2, [SH(1)]),
  w("bolterTormenta", "Bólter de asalto", 24, 2, 3, 5, -1, 1, [RF(2)]),
  w("rifleGemelo", "Rifle bólter gemelo", 24, 2, 2, 5, -1, 1, [GE, AS, RF(2)]),
  w("lanzagranadas", "Lanzagranadas — fragmentación", 24, 4, 3, 4, -1, 1, [BL(1)]),
  alt("lanzagranadas", w("lanzagranadasPerf", "Lanzagranadas — perforante", 24, 1, 3, 10, -2, 3, [RF(1)])),
  w("carabinaInstigadora", "Carabina bólter instigadora", 24, 2, 2, 5, -2, 2, [{ kind: "letal", notVs: ["monstruo", "vehiculo"] }, RF(2), PR]),
  w("rifleFrancotirador", "Rifle de precisión", 36, 1, 3, 6, -2, 3, [PE, PR]),
  w("fusilLaser", "Fusil láser", 36, 1, 3, 10, -3, "D3+3", [PE]),
  w("lanzaderaCastellana", "Lanzadera de minas", 24, 2, 3, 5, -1, 1, [PE]),
  w("cohetesFrag", "Lanzacohetes de fragmentación", 48, 4, 3, 5, -1, 1, [EX, PE]),
  w("cohetesPerf", "Lanzacohetes perforante", 48, 1, 3, 10, -2, "D3+3", [PE]),
  w("lanzaderaVengadora", "Lanzadera vengadora", 48, 4, 3, 7, -1, 2, [EX, IN, PE]),
  w("canonAsalto", "Cañón de asalto", 24, 6, 3, 6, -2, 1, [SH(1)]),
  w("canonLaserGemelo", "Cañón láser gemelo", 48, 1, 3, 12, -3, "D3+3", [GE]),
  w("multiFusion", "Multifusión", 18, 2, 3, 10, -3, "D3+2", [ME(3)]),
  w("canonPlasmaPesado", "Cañón de plasma pesado — estándar", 36, 3, 3, 9, -2, 2, [BL(1), PE]),
  alt("canonPlasmaPesado", w("canonPlasmaPesadoSobre", "Cañón de plasma pesado — sobrecarga", 36, 3, 3, 10, -3, 3, [PG, BL(1), PE])),
  w("lanzallamasPesado", "Lanzallamas pesado", 12, 3, null, 5, -1, 1, [BL(2), TO]),
  w("lanzamisiles", "Lanzamisiles — fragmentación", 48, 4, 3, 4, -1, 1, [BL(1)]),
  alt("lanzamisiles", w("lanzamisilesPerf", "Lanzamisiles — perforante", 48, 1, 3, 10, -2, "D3+3")),
  w("ciclon", "Lanzamisiles ciclón — fragmentación", 36, 8, 3, 4, -1, 1, [BL(2)]),
  alt("ciclon", w("cicionPerf", "Lanzamisiles ciclón — perforante", 36, 2, 3, 10, -2, "D3+3")),
  w("misilCazador", "Misil cazador-asesino", 48, 1, 2, 14, -3, "D3+3", [OS]),
  w("canonesLaserTanque", "Cañones láser (×2)", 48, 2, 3, 12, -3, "D3+3"),
  w("bolteresPesadosTanque", "Bólteres pesados (×2)", 36, 6, 3, 5, -1, 2, [SH(1), RF(4)]),
  w("autocanonTanque", "Autocañón de tanque", 48, 4, 3, 9, -1, 3, [RF(2)]),
  w("golpeMental", "Golpe mental — disparo psíquico", 24, "D6", 3, 6, -1, 2, [PS]),
  alt("golpeMental", w("golpeMentalFijo", "Golpe mental — disparo concentrado", 24, "D3+3", 3, 6, -2, 2, [PS, DV, PG])),
  // --- Legión Astral: cuerpo a cuerpo ------------------------------------------------
  w("punos", "Puños y cuchillo", "CC", 3, 3, 5, 0, 1),
  w("punosCeramita", "Puños de ceramita", "CC", 3, 3, 5, 0, 1),
  w("punosCeramita4", "Puños de ceramita", "CC", 4, 3, 5, 0, 1),
  w("espadaSierra", "Espada sierra", "CC", 4, 3, 5, -1, 1),
  w("espadaSierra5", "Espada sierra", "CC", 5, 3, 5, -1, 1),
  w("armaEnergia", "Arma de energía", "CC", 4, 3, 5, -2, 1),
  w("armaEnergia5", "Arma de energía", "CC", 5, 3, 5, -2, 1),
  w("armaEnergiaMaestra", "Arma de energía de maestro", "CC", 6, 2, 6, -2, 2),
  w("espadaMaestra", "Espada de energía de maestro", "CC", 4, 3, 5, -2, 2),
  w("punoEnergia", "Puño de energía", "CC", 3, 3, 8, -2, 2),
  w("punoEnergiaMaestro", "Puño de energía", "CC", 5, 2, 8, -2, 2),
  w("martilloTrueno", "Martillo de trueno", "CC", 3, 4, 8, -2, 3, [DV]),
  w("hachaServobrazo", "Hacha y servobrazo", "CC", 5, 3, 6, -2, 2),
  w("pistolaReductora", "Pistola reductora", "CC", 1, 3, 5, -4, 2, [XA]),
  w("servoarmadura", "Servoarmadura", "CC", 4, 3, 5, 0, 1),
  w("armaPsiquica", "Arma psíquica", "CC", 4, 3, 6, -2, 2, [PS]),
  w("punoAndador", "Puño de andador", "CC", 5, 3, 12, -2, 3),
  w("piesAplastantes", "Pies aplastantes", "CC", 5, 3, 6, 0, 1),
  w("punoSierra", "Puño sierra — estándar", "CC", 2, 4, 8, -2, 2),
  alt("punoSierra", w("punoSierraCaza", "Puño sierra — cazador", "CC", 3, 3, 12, -2, 3, [{ kind: "cazador", vs: ["monstruo", "vehiculo"] }])),
  w("orugas", "Orugas", "CC", 3, 4, 6, 0, 1),
  // --- Enjambre: a distancia -----------------------------------------------------------
  w("escupidor", "Escupidor", 18, 1, 4, 5, 0, 1, [AS]),
  w("devoradorCorto", "Devorador", 18, 2, 4, 4, 0, 1),
  w("puasGemelas", "Lanzapúas de puño", 12, 2, 4, 3, 0, 1, [AS, PI, GE]),
  w("devoradorGuerrero", "Devorador", 18, 5, 4, 4, 0, 1),
  w("escupeMuerte", "Escupemuerte", 24, 3, 4, 5, -1, 1),
  w("puasGuerrero", "Lanzapúas de puño", 12, 2, 4, 4, 0, 1, [AS, PI, GE]),
  w("estrangulador", "Estrangulador", 36, "D6+1", 4, 6, -1, 1, [EX]),
  w("canonVeneno", "Cañón de veneno", 36, "D3", 4, 9, -2, 2, [EX]),
  w("canonVenenoPesado", "Cañón de veneno pesado", 36, "D3", 4, 9, -2, 3, [EX]),
  w("canonVenenoTirano", "Cañón de veneno pesado", 36, "D3", 2, 9, -2, 3, [EX]),
  w("canonEspinas", "Cañón de espinas", 36, "D6+1", 4, 7, -1, 2, [EX]),
  w("canonEspinasTirano", "Cañón de espinas", 36, "D6+1", 2, 7, -1, 2, [EX]),
  w("bioplasma", "Bioplasma", 12, "D3", 4, 7, -2, 1, [AS, EX]),
  w("bancosPuas", "Bancos de púas", 6, 5, 4, 5, 0, 1, [AS]),
  w("lanzaesquirlas", "Lanzaesquirlas", 18, "D3", 4, 5, 0, 1, [EX, PE]),
  w("rifleAguja", "Rifle de agujas", 24, 1, 4, 4, -1, 1, [PE]),
  w("telarana", "Telaraña estranguladora", 18, "D6", null, 2, 0, 1, [AS, DV, TO]),
  w("escupemuerteCarnifice", "Escupemuertes con gusanos", 24, 6, 4, 7, -2, 1),
  w("devoradoresCarnifice", "Devoradores con sanguijuelas", 18, 12, 4, 6, 0, 1),
  w("gritoBioplasma", "Grito bioplásmico", 18, "D6+3", 4, 8, -2, 1, [AS, EX]),
  w("lenguaGarfio", "Lengua garfio", 12, 1, 3, 6, -2, "D6+1", [PR]),
  w("lanzaMinas", "Lanzaesporas", 48, "D3", 4, 6, -1, 2, [EX, DV, PE, IN]),
  // --- Enjambre: cuerpo a cuerpo -------------------------------------------------------
  w("garras", "Garras", "CC", 3, 4, 3, -1, 1),
  w("mordiscos", "Garras y dientes", "CC", 1, 4, 3, 0, 1),
  w("venenoCegador", "Veneno cegador", "CC", 1, 4, 3, 0, 1),
  w("garrasGuerrero", "Garras de guerrero", "CC", 5, 3, 5, -1, 1),
  w("garraDesgarradora", "Garra desgarradora", "CC", 4, 2, 8, -2, 3),
  w("latigo", "Látigo", "CC", 8, 2, 4, -2, 1, [XA]),
  w("guadanasAlfa", "Guadañas", "CC", 6, 2, 6, -2, 2),
  w("cuchillasDobles", "Garras de acechador", "CC", 3, 3, 5, -2, 2, [GE]),
  w("guadanas", "Guadañas monstruosas", "CC", 6, 4, 9, -2, 3),
  w("mordiscosCarnifice", "Garras y dientes", "CC", 4, 4, 6, 0, 1),
  w("guadanasExtra", "Guadañas de más", "CC", 2, 4, 9, -2, 3, [XA]),
  w("pinzasAplastantes", "Pinzas aplastantes", "CC", 4, 4, 12, -3, "D6+1"),
  w("espadaOsea", "Espada ósea y látigo", "CC", 6, 2, 9, -2, 3, [GE]),
  w("guadanasTirano", "Guadañas monstruosas", "CC", 4, 2, 7, -2, 2, [XA]),
  w("garrasLictor", "Garras de acechador oculto", "CC", 6, 2, 7, -2, 2, [PR]),
  w("garrasGuardiana", "Garras de la bestia", "CC", 10, 3, 10, -2, 3),
  w("fauces", "Fauces voraces", "CC", 14, 3, 7, -1, 2),
  w("palasExcavadoras", "Garras excavadoras", "CC", 4, 3, 14, -2, "D6+1", [XA]),
  w("patasPunzantes", "Patas punzantes", "CC", 2, 4, 5, 0, 1),
  // --- Reglas especiales (no son armas de ninguna ficha) -------------------------------
  // Estratagema Granadas (#52): 6 dados a 4+, cada éxito es una herida mortal (sin salvación)
  w("granadas", "Granadas", 8, 6, 4, 4, 0, 1),
  // Poderes psíquicos (#78): se resuelven como heridas mortales (D3, sin tirada para impactar)
  w("rayoMental", "Rayo mental", 18, "D3", null, 1, 0, 1),
  w("gritoPsiquico", "Grito psíquico", 18, "D3", null, 1, 0, 1),
  // Impacto (#111) y Mina flotante: un dado por miniatura; cada éxito, una herida mortal
  w("aterrizaje", "Aterrizaje", "CC", 1, 4, 1, 0, 1),
  w("estallidoBio", "Estallido", "CC", 1, 2, 1, 0, 1),
  // --- Necrones (fase 54; Wahapedia 11.ª, diciembre de 2026) ---
  w("bastonLuz", "Bastón de luz", 18, 3, 2, 5, -2, 1),
  w("bastonLuzCC", "Bastón de luz", "CC", 4, 2, 5, -2, 1),
  w("flechaTaquion", "Flecha taquiónica", 72, 1, 2, 16, -5, "D6+2", [OS]),
  w("hojaOverlord", "Hoja de Overlord", "CC", 4, 2, 8, -3, 2, [DV]),
  w("guadanaVacio", "Guadaña del vacío", "CC", 3, 3, 12, -3, 3, [DV]),
  w("blasterGaussReliquia", "Bláster gauss reliquia", 24, 2, 3, 5, -1, 2, [LE, RF(2)]),
  w("armaCCNecron3", "Arma de combate", "CC", 4, 3, 5, 0, 1),
  w("bastonLuzCripteko", "Bastón de luz", 18, 3, 4, 5, -2, 1),
  w("bastonLuzCriptekoCC", "Bastón de luz", "CC", 2, 4, 5, -2, 1),
  w("lanzaPlasmica", "Lanza plásmica", 18, 3, 4, 7, -3, 2),
  w("lanzaPlasmicaCC", "Lanza plásmica", "CC", 2, 4, 7, -3, 2),
  w("desolladorGauss", "Desollador gauss", 24, 1, 4, 4, 0, 1, [LE, RF(1)]),
  w("segadorGauss", "Segador gauss", 12, 2, 4, 4, -1, 1, [LE]),
  w("armaCCGuerrero", "Arma de combate", "CC", 1, 4, 4, 0, 1),
  w("blasterGauss", "Bláster gauss", 24, 2, 3, 5, -1, 1, [LE]),
  w("carabinaTesla", "Carabina tesla", 24, 2, 3, 5, 0, 1, [AS, SH(2)]),
  w("armaCCInmortal", "Arma de combate", "CC", 2, 3, 4, 0, 1),
  w("guadanaGuerra", "Guadaña de guerra", "CC", 2, 3, 8, -3, 2, [DV]),
  w("espadaHiperfase", "Espada de hiperfase", "CC", 3, 3, 6, -2, 1),
  w("hiperfaseSkorpekh", "Armas de hiperfase skorpekh", "CC", 4, 3, 7, -2, 2),
  w("garrasDesolladoras", "Garras desolladoras", "CC", 4, 3, 4, -1, 1, [SH(1), GE]),
  w("desintegrador", "Desintegrador sináptico", 36, 1, 3, 5, -2, 2, [PE, PR]),
  w("garrasFeroces", "Garras feroces", "CC", 4, 4, 6, -1, 2),
  w("latigos", "Látigos", "CC", 8, 4, 5, 0, 1),
  w("lanzaparticulas", "Lanzapartículas", 12, 3, 4, 5, 0, 1, [DV, PI]),
  w("proyectorTransdim", "Proyector transdimensional", 12, 1, 4, 4, -2, 3),
  w("mandibulas", "Mandíbulas devoradoras", "CC", 6, 5, 2, 0, 1, [LE]),
  w("destructorGauss", "Destructor gauss", 48, 1, 3, 14, -4, 6, [PE, LE]),
  w("exterminadorEnmitico", "Exterminador enmítico", 36, 6, 3, 6, -1, 1, [PE, RF(6), SH(1)]),
  w("armaCCLokhust", "Arma de combate", "CC", 2, 3, 4, 0, 1),
  w("hiperfaseOfidia", "Armas de hiperfase ofidias", "CC", 5, 3, 4, -2, 2),
  w("canonJuicio", "Cañón del Juicio Final", 72, "D6+1", 3, 18, -4, 4, [EX, PE]),
  w("bateriaGauss", "Batería de desolladores gauss", 24, 5, 3, 4, 0, 1, [LE, RF(5)]),
  w("cascoBlindado", "Casco blindado", "CC", 3, 4, 6, 0, 1),
].map((x) => [x.id, x]));

/** Perfiles alternativos de cada arma (id del perfil principal → ids de los demás). */
export const ALT_PROFILES: Record<string, string[]> = {};
for (const x of Object.values(WEAPONS)) if (x.profileOf) (ALT_PROFILES[x.profileOf] ??= []).push(x.id);

/** El arma de la que `id` es un perfil (ella misma si no es un perfil alternativo). */
export function profileBase(id: string): string { return WEAPONS[id]?.profileOf ?? id; }

/** Las armas con todos sus perfiles: cada id seguido de sus perfiles alternativos. */
export function withProfiles(ids: string[]): string[] {
  return [...new Set(ids.flatMap((id) => [id, ...(ALT_PROFILES[id] ?? [])]))];
}

export const DATASHEETS: Record<DatasheetId, Datasheet> = {
  // ===================================== LEGIÓN ASTRAL =====================================
  capitan: {
    id: "capitan", keywords: ["explosivos"], name: "Captain", faction: "legion", character: true, type: "infanteria",
    profile: { M: 6, T: 5, Sv: 3, Inv: 4, W: 5, Ld: 6, OC: 1 },
    sizes: [{ models: 1, points: 90 }], weapons: ["pistolaPesadaMaestra", "bolterMaestro", "armaEnergiaMaestra"],
    abilities: ["acumen", "horaGloriosa", "estratega"], model: "capitan", leads: ["asalto", "fuegoPesado", "guardiaHonor"],
    options: [
      { id: "plasma", name: "Pistola de plasma (en vez de la pistola pesada y el bólter)", who: "lider", replace: ["pistolaPesadaMaestra", "bolterMaestro"], with: "pistolaPlasmaMaestra", points: 0, excludes: ["volkite", "escudo"] },
      { id: "volkite", name: "Pistola volkite (en vez de la pistola pesada y el bólter)", who: "lider", replace: ["pistolaPesadaMaestra", "bolterMaestro"], with: "pistolaVolkiteMaestra", points: 0, excludes: ["plasma", "escudo"] },
      { id: "escudo", name: "Escudo de reliquia (en vez del bólter; +1 herida)", who: "lider", replace: "bolterMaestro", with: [], points: 0, wounds: 1, excludes: ["plasma", "volkite"] },
      { id: "puno", name: "Puño de energía (en vez del arma de energía)", who: "lider", replace: "armaEnergiaMaestra", with: "punoEnergiaMaestro", points: 0 },
    ],
  },
  tanque: {
    id: "tanque", keywords: ["humo"], name: "Predator Destructor", faction: "legion", big: true, type: "vehiculo", damaged: 4, deadlyDemise: "D3",
    profile: { M: 10, T: 10, Sv: 3, W: 11, Ld: 6, OC: 3 },
    sizes: [{ models: 1, points: 140, points3: 150 }], weapons: ["autocanonTanque", "canonesLaserTanque", "orugas"],
    abilities: ["destructor"], model: "tanque",
    options: [
      { id: "bolter", name: "Bólter de asalto montado", who: "lider", replace: [], with: "bolterTormenta", points: 0 },
      { id: "misil", name: "Misil cazador-asesino (un solo uso)", who: "lider", replace: [], with: "misilCazador", points: 0 },
      { id: "pesados", name: "Dos bólteres pesados (en vez de los cañones láser)", who: "lider", replace: "canonesLaserTanque", with: "bolteresPesadosTanque", points: 0 },
    ],
  },
  guardiaHonor: {
    id: "guardiaHonor", keywords: ["explosivos"], name: "Bladeguard Veteran Squad", faction: "legion", type: "infanteria",
    profile: { M: 6, T: 5, Sv: 3, Inv: 4, W: 3, Ld: 6, OC: 1 },
    sizes: [{ models: 3, points: 90, points3: 110 }, { models: 6, points: 180, points3: 200 }], weapons: ["pistolaPesada", "espadaMaestra"],
    abilities: ["guardiaHoja"], model: "guardia",
    options: [
      { id: "volkite", name: "Sargento: pistola volkite (en vez de la pistola pesada)", who: "lider", replace: "pistolaPesada", with: "pistolaVolkite", points: 0 },
      { id: "plasma", name: "Sargento: pistola de plasma (en vez de la pistola pesada)", who: "lider", replace: "pistolaPesada", with: "pistolaPlasma", points: 0 },
    ],
  },
  ingeniero: {
    id: "ingeniero", keywords: ["explosivos"], name: "Techmarine", faction: "legion", character: true, type: "infanteria",
    profile: { M: 6, T: 5, Sv: 2, W: 4, Ld: 6, OC: 1 },
    sizes: [{ models: 1, points: 55 }], weapons: ["bolterForja", "pistolaGrav", "hachaServobrazo"],
    abilities: ["reparar", "solitarioVehiculo"], model: "ingeniero", leads: ["asalto", "fuegoPesado"],
  },
  portaestandarte: {
    id: "portaestandarte", keywords: ["explosivos"], name: "Ancient", faction: "legion", character: true, support: true, type: "infanteria",
    profile: { M: 6, T: 5, Sv: 3, W: 4, Ld: 6, OC: 2 },
    sizes: [{ models: 1, points: 40 }], weapons: ["pistolaBolter", "rifleBolter", "punosCeramita4"],
    abilities: ["estandarte", "alzarEstandarte"], model: "estandarte", leads: ["asalto", "fuegoPesado"],
    options: [
      { id: "energia", name: "Arma de energía (en vez del rifle bólter)", who: "lider", replace: "rifleBolter", with: "armaEnergia5", points: 0 },
    ],
  },
  saltadores: {
    id: "saltadores", keywords: ["explosivos"], name: "Assault Intercessors with Jump Packs", faction: "legion", type: "infanteria",
    profile: { M: 12, T: 5, Sv: 3, W: 2, Ld: 6, OC: 1 },
    sizes: [{ models: 5, points: 95, points3: 105 }, { models: 10, points: 190, points3: 200 }], weapons: ["pistolaPesada", "espadaSierra"],
    abilities: ["vuelo", "despliegueProfundo", "impacto"], model: "saltador",
    options: [
      { id: "sgtPlasma", name: "Sargento: pistola de plasma (en vez de la pistola pesada)", who: "lider", replace: "pistolaPesada", with: "pistolaPlasma", points: 0 },
      { id: "sgtLlamas", name: "Sargento: pistola lanzallamas (en vez de la pistola pesada)", who: "lider", replace: "pistolaPesada", with: "pistolaLlamas", points: 0 },
      { id: "sgtPuno", name: "Sargento: puño de energía (en vez de la espada sierra)", who: "lider", replace: "espadaSierra", with: "punoEnergia", points: 0 },
      { id: "sgtEnergia", name: "Sargento: arma de energía (en vez de la espada sierra)", who: "lider", replace: "espadaSierra", with: "armaEnergia", points: 0 },
      { id: "plasma", name: "Un saltador: pistola de plasma (en vez de la pistola pesada)", who: "uno", replace: "pistolaPesada", with: "pistolaPlasma", points: 0 },
    ],
  },
  medico: {
    id: "medico", name: "Apothecary", faction: "legion", character: true, support: true, type: "infanteria",
    profile: { M: 6, T: 5, Sv: 3, W: 4, Ld: 6, OC: 1 },
    sizes: [{ models: 1, points: 45 }], weapons: ["pistolaAbsolvedora", "servoarmadura", "pistolaReductora"],
    abilities: ["sanador"], model: "medico", leads: ["asalto", "fuegoPesado", "guardiaHonor"],
  },
  francotiradores: {
    id: "francotiradores", keywords: ["explosivos", "humo"], name: "Eliminator Squad", faction: "legion", type: "infanteria",
    profile: { M: 8, T: 4, Sv: 3, W: 2, Ld: 6, OC: 1 },
    sizes: [{ models: 3, points: 85 }], weapons: ["pistolaBolter", "rifleFrancotirador", "punosCeramita"],
    abilities: ["infiltrador", "sigilo", "camaleon", "opticasEspeciales"], model: "francotirador",
    options: [
      { id: "laser", name: "Todos: fusil láser (en vez del rifle de precisión)", who: "todos", replace: "rifleFrancotirador", with: "fusilLaser", points: 0 },
      { id: "sgtCarabina", name: "Sargento: carabina instigadora (en vez del rifle)", who: "lider", replace: ["rifleFrancotirador", "fusilLaser"], with: "carabinaInstigadora", points: 0 },
    ],
  },
  asalto: {
    id: "asalto", keywords: ["explosivos"], name: "Intercessor Squad", faction: "legion", type: "infanteria", battleline: true,
    profile: { M: 6, T: 5, Sv: 3, W: 2, Ld: 6, OC: 2 },
    sizes: [{ models: 5, points: 85 }, { models: 10, points: 170 }],
    weapons: ["pistolaBolter", "rifleBolter", "punos"],
    abilities: ["disciplina", "pilar"], model: "legionario",
    options: [
      { id: "sgtSierra", name: "Sargento: espada sierra (en vez de los puños)", who: "lider", replace: "punos", with: "espadaSierra5", points: 0 },
      { id: "sgtEnergia", name: "Sargento: arma de energía (en vez de los puños)", who: "lider", replace: "punos", with: "armaEnergia", points: 0 },
      { id: "sgtPuno", name: "Sargento: puño de energía (en vez de los puños)", who: "lider", replace: "punos", with: "punoEnergia", points: 0 },
      { id: "sgtMartillo", name: "Sargento: martillo de trueno (en vez de los puños)", who: "lider", replace: "punos", with: "martilloTrueno", points: 0 },
      { id: "sgtPlasma", name: "Sargento: pistola de plasma (en vez del rifle)", who: "lider", replace: "rifleBolter", with: "pistolaPlasma", points: 0 },
      { id: "sgtLlamas", name: "Sargento: pistola lanzallamas (en vez del rifle)", who: "lider", replace: "rifleBolter", with: "pistolaLlamas", points: 0 },
      { id: "sgtRifleSierra", name: "Sargento: espada sierra (en vez del rifle)", who: "lider", replace: "rifleBolter", with: "espadaSierra5", points: 0 },
      { id: "sgtRifleEnergia", name: "Sargento: arma de energía (en vez del rifle)", who: "lider", replace: "rifleBolter", with: "armaEnergia", points: 0 },
      { id: "granadas", name: "Un legionario: lanzagranadas (cada 5)", who: "uno", replace: [], with: "lanzagranadas", points: 0 },
      { id: "granadas2", name: "Otro legionario: lanzagranadas (con 10)", who: "uno", replace: [], with: "lanzagranadas", points: 0, minModels: 10 },
    ],
  },
  fuegoPesado: {
    id: "fuegoPesado", keywords: ["explosivos"], name: "Desolation Squad", faction: "legion", type: "infanteria",
    profile: { M: 6, T: 5, Sv: 3, W: 2, Ld: 6, OC: 1 },
    sizes: [{ models: 5, points: 140, points3: 150 }], weapons: ["pistolaBolter", "lanzaderaCastellana", "cohetesFrag", "punosCeramita"],
    abilities: ["opticas"], model: "pesado",
    options: [
      { id: "perf", name: "Todos: lanzacohetes perforante (en vez del de fragmentación)", who: "todos", replace: "cohetesFrag", with: "cohetesPerf", points: 0 },
      { id: "vengadora", name: "Sargento: lanzadera vengadora (en vez del lanzacohetes)", who: "lider", replace: ["cohetesFrag", "cohetesPerf"], with: "lanzaderaVengadora", points: 5 },
    ],
  },
  // Transporte (11.ª, fase 42): blindado de la Legión con sitio para 12 de infantería
  transporte: {
    id: "transporte", keywords: ["humo", "transporte"], name: "Rhino", faction: "legion", big: true, type: "vehiculo", deadlyDemise: "D3",
    profile: { M: 12, T: 9, Sv: 3, W: 10, Ld: 6, OC: 2 },
    sizes: [{ models: 1, points: 70, points3: 80 }], weapons: ["bolterTormenta", "orugas"],
    abilities: ["humoVelado"], model: "transporte", transport: { capacity: 12, firingDeck: 2 },
    options: [
      { id: "misil", name: "Misil cazador-asesino (un solo uso)", who: "lider", replace: [], with: "misilCazador", points: 0 },
    ],
  },
  andador: {
    id: "andador", keywords: ["humo", "andador"], name: "Dreadnought", faction: "legion", big: true, type: "vehiculo", deadlyDemise: 1,
    profile: { M: 6, T: 9, Sv: 2, W: 8, Ld: 6, OC: 3 },
    sizes: [{ models: 1, points: 135 }], weapons: ["canonAsalto", "bolterTormenta", "punoAndador"],
    abilities: ["sabiduria"], model: "andador",
    options: [
      { id: "laser", name: "Cañón láser gemelo (en vez del cañón de asalto)", who: "lider", replace: "canonAsalto", with: "canonLaserGemelo", points: 0 },
      { id: "fusion", name: "Multifusión (en vez del cañón de asalto)", who: "lider", replace: "canonAsalto", with: "multiFusion", points: 0 },
      { id: "plasma", name: "Cañón de plasma pesado (en vez del cañón de asalto)", who: "lider", replace: "canonAsalto", with: "canonPlasmaPesado", points: 0 },
      { id: "llamas", name: "Lanzallamas pesado (en vez del bólter de asalto)", who: "lider", replace: "bolterTormenta", with: "lanzallamasPesado", points: 0, excludes: ["misiles"] },
      { id: "misiles", name: "Lanzamisiles y pies aplastantes (en vez del puño y el bólter)", who: "lider", replace: ["punoAndador", "bolterTormenta"], with: ["lanzamisiles", "piesAplastantes"], points: 0, excludes: ["llamas"] },
    ],
  },
  exterminadores: {
    id: "exterminadores", name: "Terminator Squad", faction: "legion", type: "infanteria",
    profile: { M: 5, T: 6, Sv: 2, Inv: 4, W: 3, Ld: 6, OC: 1 },
    sizes: [{ models: 5, points: 190, points3: 230 }, { models: 10, points: 380, points3: 420 }], weapons: ["bolterTormenta", "punoEnergia"],
    abilities: ["despliegueProfundo", "furiaPrimera", "baliza"], model: "exterminador",
    options: [
      { id: "asalto", name: "Uno: cañón de asalto (en vez del bólter; uno cada 5)", who: "uno", replace: "bolterTormenta", with: "canonAsalto", points: 0, quota: { key: "pesada", per: 5 } },
      { id: "llamas", name: "Uno: lanzallamas pesado (en vez del bólter; uno cada 5)", who: "uno", replace: "bolterTormenta", with: "lanzallamasPesado", points: 0, quota: { key: "pesada", per: 5 } },
      { id: "ciclon", name: "Uno: lanzamisiles ciclón, además del bólter (uno cada 5)", who: "uno", replace: [], with: "ciclon", points: 10, quota: { key: "pesada", per: 5 } },
      { id: "asalto2", name: "Otro: cañón de asalto (con 10)", who: "uno", replace: "bolterTormenta", with: "canonAsalto", points: 0, quota: { key: "pesada", per: 5 }, minModels: 10 },
      { id: "ciclon2", name: "Otro: lanzamisiles ciclón (con 10)", who: "uno", replace: [], with: "ciclon", points: 10, quota: { key: "pesada", per: 5 }, minModels: 10 },
      { id: "sgtSierra", name: "Sargento: puño sierra (en vez del puño de energía)", who: "lider", replace: "punoEnergia", with: "punoSierra", points: 0 },
      { id: "sgtEnergia", name: "Sargento: arma de energía (en vez del puño de energía)", who: "lider", replace: "punoEnergia", with: "armaEnergia5", points: 0 },
      { id: "sierras", name: "Todos: puños sierra (en vez de los puños de energía)", who: "todos", replace: "punoEnergia", with: "punoSierra", points: 0 },
    ],
  },
  psiquico: {
    id: "psiquico", keywords: ["explosivos"], name: "Librarian", faction: "legion", character: true, type: "infanteria",
    profile: { M: 6, T: 5, Sv: 3, W: 4, Ld: 6, OC: 1 },
    sizes: [{ models: 1, points: 75 }], weapons: ["pistolaBolter", "golpeMental", "armaPsiquica"],
    abilities: ["cupula", "velo", "capucha"], model: "psiquico", leads: ["asalto", "fuegoPesado"],
  },
  motoristas: {
    id: "motoristas", keywords: ["explosivos"], name: "Outrider Squad", faction: "legion", type: "montada",
    profile: { M: 12, T: 6, Sv: 3, W: 4, Ld: 6, OC: 2 },
    sizes: [{ models: 3, points: 80 }, { models: 6, points: 160 }], weapons: ["pistolaPesada", "rifleGemelo", "espadaSierra"],
    abilities: ["aceleron"], model: "moto",
    options: [
      { id: "sgtEnergia", name: "Sargento: arma de energía (en vez de la espada sierra)", who: "lider", replace: "espadaSierra", with: "armaEnergia", points: 0 },
      { id: "sgtMartillo", name: "Sargento: martillo de trueno (en vez de la espada sierra)", who: "lider", replace: "espadaSierra", with: "martilloTrueno", points: 0 },
      { id: "plasma", name: "Un motorista: pistola de plasma (cada 3)", who: "uno", replace: "pistolaPesada", with: "pistolaPlasma", points: 0 },
    ],
  },
  // ======================================== ENJAMBRE ========================================
  acechadores: {
    id: "acechadores", name: "Raveners", faction: "swarm", type: "infanteria",
    profile: { M: 10, T: 5, Sv: 4, W: 3, Ld: 8, OC: 1 },
    sizes: [{ models: 5, points: 125, points3: 135 }], weapons: ["cuchillasDobles"],
    abilities: ["tuneles", "muerteDesdeAbajo"], model: "acechador",
  },
  mente: {
    id: "mente", name: "Tyranid Prime", faction: "swarm", character: true, type: "infanteria",
    profile: { M: 10, T: 5, Sv: 3, W: 6, Ld: 7, OC: 1 },
    sizes: [{ models: 1, points: 75 }], weapons: ["garraDesgarradora", "guadanasAlfa", "latigo"],
    abilities: ["sinaptico", "alfa", "liderBestia"], model: "mente", leads: ["garras", "escupidores", "nodo"],
  },
  carnifice: {
    id: "carnifice", name: "Carnifexes", faction: "swarm", big: true, type: "monstruo", deadlyDemise: 1,
    profile: { M: 8, T: 9, Sv: 2, W: 8, Ld: 8, OC: 3 },
    sizes: [{ models: 1, points: 90 }, { models: 2, points: 180 }], weapons: ["guadanas", "guadanasExtra", "mordiscosCarnifice"],
    abilities: ["asaltoAbrasador"], model: "carnifice",
    options: [
      { id: "venenoso", name: "Todos: cañón de veneno pesado (en vez de las guadañas de más)", who: "todos", replace: "guadanasExtra", with: "canonVenenoPesado", points: 0 },
      { id: "espinas", name: "Todos: cañón de espinas (en vez de las guadañas de más)", who: "todos", replace: "guadanasExtra", with: "canonEspinas", points: 0 },
      { id: "pinzas", name: "Todos: pinzas aplastantes (en vez de las guadañas de más)", who: "todos", replace: "guadanasExtra", with: "pinzasAplastantes", points: 0 },
      { id: "escupe", name: "Todos: escupemuertes con gusanos (en vez de las guadañas de más)", who: "todos", replace: "guadanasExtra", with: "escupemuerteCarnifice", points: 0 },
      { id: "devora", name: "Todos: devoradores con sanguijuelas (en vez de las guadañas de más)", who: "todos", replace: "guadanasExtra", with: "devoradoresCarnifice", points: 0 },
      { id: "escupe2", name: "Todos: escupemuertes con gusanos (en vez de las guadañas)", who: "todos", replace: "guadanas", with: "escupemuerteCarnifice", points: 0 },
      { id: "devora2", name: "Todos: devoradores con sanguijuelas (en vez de las guadañas)", who: "todos", replace: "guadanas", with: "devoradoresCarnifice", points: 0 },
      { id: "pinzas2", name: "Todos: pinzas aplastantes (en vez de las guadañas)", who: "todos", replace: "guadanas", with: "pinzasAplastantes", points: 0 },
      { id: "bioplasma", name: "Todos: bioplasma", who: "todos", replace: [], with: "bioplasma", points: 0, excludes: ["puas"] },
      { id: "puas", name: "Todos: bancos de púas", who: "todos", replace: [], with: "bancosPuas", points: 0, excludes: ["bioplasma"] },
    ],
  },
  tirano: {
    id: "tirano", name: "Hive Tyrant", faction: "swarm", character: true, big: true, type: "monstruo", deadlyDemise: "D3",
    profile: { M: 8, T: 10, Sv: 2, Inv: 4, W: 10, Ld: 7, OC: 3 },
    sizes: [{ models: 1, points: 195 }], weapons: ["espadaOsea", "guadanasTirano"],
    abilities: ["sinaptico", "embate", "voluntadColmena"], model: "tirano",
    options: [
      { id: "veneno", name: "Cañón de veneno pesado (en vez de las guadañas)", who: "lider", replace: "guadanasTirano", with: "canonVenenoTirano", points: 0, excludes: ["espadaVeneno"] },
      { id: "espinas", name: "Cañón de espinas (en vez de las guadañas)", who: "lider", replace: "guadanasTirano", with: "canonEspinasTirano", points: 0, excludes: ["espadaEspinas"] },
      { id: "espadaVeneno", name: "Cañón de veneno pesado (en vez de la espada y el látigo)", who: "lider", replace: "espadaOsea", with: "canonVenenoTirano", points: 0, excludes: ["veneno", "espadaEspinas"] },
      { id: "espadaEspinas", name: "Cañón de espinas (en vez de la espada y el látigo)", who: "lider", replace: "espadaOsea", with: "canonEspinasTirano", points: 0, excludes: ["espinas", "espadaVeneno"] },
    ],
  },
  garras: {
    id: "garras", name: "Hormagaunts", faction: "swarm", type: "infanteria", battleline: true,
    profile: { M: 10, T: 3, Sv: 5, W: 1, Ld: 8, OC: 2 },
    sizes: [{ models: 10, points: 70 }, { models: 20, points: 120 }], weapons: ["garras"],
    abilities: ["rapidez"], model: "garra",
  },
  escupidores: {
    id: "escupidores", name: "Termagants", faction: "swarm", type: "infanteria", battleline: true,
    profile: { M: 6, T: 3, Sv: 5, W: 1, Ld: 8, OC: 2 },
    sizes: [{ models: 10, points: 55 }, { models: 20, points: 110 }], weapons: ["escupidor", "mordiscos"],
    abilities: ["horroresAcechantes"], model: "escupidor",
    options: [
      { id: "devorador", name: "Todos: devorador (en vez del escupidor)", who: "todos", replace: "escupidor", with: "devoradorCorto", points: 0 },
      { id: "puas", name: "Todos: lanzapúas de puño (en vez del escupidor)", who: "todos", replace: "escupidor", with: "puasGemelas", points: 0 },
      { id: "esquirlas", name: "Uno: lanzaesquirlas (uno cada 10)", who: "uno", replace: ["escupidor", "devoradorCorto", "puasGemelas"], with: "lanzaesquirlas", points: 0, quota: { key: "especial", per: 10 } },
      { id: "aguja", name: "Uno: rifle de agujas (uno cada 10)", who: "uno", replace: ["escupidor", "devoradorCorto", "puasGemelas"], with: "rifleAguja", points: 0, quota: { key: "especial", per: 10 } },
      { id: "telarana", name: "Uno: telaraña estranguladora (uno cada 10)", who: "uno", replace: ["escupidor", "devoradorCorto", "puasGemelas"], with: "telarana", points: 0, quota: { key: "especial", per: 10 } },
    ],
  },
  aguijones: {
    id: "aguijones", name: "Neurogaunts", faction: "swarm", type: "infanteria",
    profile: { M: 6, T: 3, Sv: 6, W: 1, Ld: 8, OC: 1 },
    sizes: [{ models: 11, points: 45 }, { models: 22, points: 90 }], weapons: ["mordiscos"],
    abilities: ["neurocitos"], model: "aguijon",
  },
  lictor: {
    id: "lictor", name: "Lictor", faction: "swarm", type: "infanteria",
    profile: { M: 8, T: 6, Sv: 4, W: 6, Ld: 7, OC: 1 },
    sizes: [{ models: 1, points: 60 }], weapons: ["garrasLictor"],
    abilities: ["contraataque", "infiltrador", "sigilo", "solitario", "tentaculos", "rastroFeromonas"], model: "lictor",
  },
  guardiana: {
    id: "guardiana", name: "Screamer-Killer", faction: "swarm", big: true, type: "monstruo", deadlyDemise: 1,
    profile: { M: 8, T: 9, Sv: 2, W: 10, Ld: 8, OC: 3 },
    sizes: [{ models: 1, points: 125, points3: 135 }], weapons: ["gritoBioplasma", "garrasGuardiana"],
    abilities: ["gritoMortal"], model: "guardiana",
  },
  devorador: {
    id: "devorador", name: "Haruspex", faction: "swarm", big: true, type: "monstruo", deadlyDemise: "D3", damaged: 5,
    profile: { M: 8, T: 11, Sv: 3, W: 14, Ld: 8, OC: 4 },
    sizes: [{ models: 1, points: 125, points3: 135 }], weapons: ["lenguaGarfio", "fauces", "palasExcavadoras"],
    abilities: ["espectaculo"], model: "devorador",
  },
  biomorteros: {
    id: "biomorteros", name: "Biovores", faction: "swarm", type: "infanteria", deadlyDemise: 1,
    profile: { M: 5, T: 6, Sv: 3, W: 5, Ld: 8, OC: 1 },
    sizes: [{ models: 1, points: 60 }, { models: 2, points: 100 }, { models: 3, points: 140 }], weapons: ["lanzaMinas", "patasPunzantes"],
    abilities: ["sembrarMinas"], model: "biomortero",
  },
  reventadores: {
    id: "reventadores", name: "Spore Mines", faction: "swarm", type: "bestia",
    profile: { M: 4, T: 1, Sv: 7, W: 1, Ld: 8, OC: 0 },
    sizes: [{ models: 3, points: 55 }, { models: 6, points: 110 }], weapons: [],
    abilities: ["minaFlotante", "campoMinas", "vuelo", "despliegueProfundo"], model: "reventador",
  },
  gargolas: {
    id: "gargolas", name: "Gargoyles", faction: "swarm", type: "infanteria", battleline: true,
    profile: { M: 12, T: 3, Sv: 6, W: 1, Ld: 8, OC: 2 },
    sizes: [{ models: 10, points: 75 }, { models: 20, points: 150 }], weapons: ["escupidor", "venenoCegador"],
    abilities: ["vuelo", "despliegueProfundo", "enjambreAlado"], model: "gargola",
  },
  nodo: {
    id: "nodo", name: "Tyranid Warriors", faction: "swarm", type: "infanteria",
    profile: { M: 6, T: 5, Sv: 4, W: 3, Ld: 7, OC: 2 },
    sizes: [{ models: 3, points: 60 }, { models: 6, points: 120 }], weapons: ["devoradorGuerrero", "garrasGuerrero"],
    abilities: ["sinaptico", "depredadores"], model: "nodo",
    options: [
      { id: "escupemuerte", name: "Todos: escupemuerte (en vez del devorador)", who: "todos", replace: "devoradorGuerrero", with: "escupeMuerte", points: 0 },
      { id: "puas", name: "Todos: lanzapúas de puño (en vez del devorador)", who: "todos", replace: "devoradorGuerrero", with: "puasGuerrero", points: 0 },
      { id: "estrangulador", name: "Uno: estrangulador (cada 3)", who: "uno", replace: ["devoradorGuerrero", "escupeMuerte", "puasGuerrero"], with: "estrangulador", points: 0 },
      { id: "veneno", name: "Uno: cañón de veneno (cada 3)", who: "uno", replace: ["devoradorGuerrero", "escupeMuerte", "puasGuerrero"], with: "canonVeneno", points: 0 },
    ],
  },
  // --- Necrones (fase 54; Wahapedia 11.ª, diciembre de 2026) ---------------------------------------
  overlord: {
    id: "overlord", name: "Overlord", faction: "necrons", character: true, type: "infanteria",
    profile: { M: 5, T: 5, Sv: 2, Inv: 4, W: 6, Ld: 6, OC: 1 },
    sizes: [{ models: 1, points: 90 }], weapons: ["flechaTaquion", "hojaOverlord"],
    abilities: ["reanimacion", "voluntad", "implacable"], model: "overlord", leads: ["inmortales", "lychguard", "guerrerosNecron"],
    options: [
      { id: "baston", name: "Bastón de luz (en vez de la flecha y la hoja)", who: "lider", replace: ["flechaTaquion", "hojaOverlord"], with: ["bastonLuz", "bastonLuzCC"], points: 0, excludes: ["guadana"] },
      { id: "guadana", name: "Guadaña del vacío (en vez de la flecha y la hoja)", who: "lider", replace: ["flechaTaquion", "hojaOverlord"], with: "guadanaVacio", points: 0, excludes: ["baston"] },
    ],
  },
  guardianReal: {
    id: "guardianReal", name: "Royal Warden", faction: "necrons", character: true, type: "infanteria",
    profile: { M: 5, T: 5, Sv: 3, W: 4, Ld: 6, OC: 1 },
    sizes: [{ models: 1, points: 50 }], weapons: ["blasterGaussReliquia", "armaCCNecron3"],
    abilities: ["reanimacion", "estrategiaAdaptativa", "logicaEngramatica"], model: "overlord", leads: ["inmortales", "guerrerosNecron"],
  },
  tecnomante: {
    id: "tecnomante", name: "Technomancer", faction: "necrons", character: true, support: true, type: "infanteria",
    profile: { M: 10, T: 4, Sv: 4, W: 4, Ld: 6, OC: 1 },
    sizes: [{ models: 1, points: 80, points3: 90 }], pointsFrom: 2, weapons: ["bastonLuzCripteko", "bastonLuzCriptekoCC"],
    abilities: ["reanimacion", "vuelo", "ritosReanimacion", "tecnomante"], model: "cripteko", leads: ["espectros", "inmortales", "guerrerosNecron"],
  },
  plasmante: {
    id: "plasmante", name: "Plasmancer", faction: "necrons", character: true, support: true, type: "infanteria",
    profile: { M: 5, T: 4, Sv: 4, W: 4, Ld: 6, OC: 1 },
    sizes: [{ models: 1, points: 60 }], weapons: ["lanzaPlasmica", "lanzaPlasmicaCC"],
    abilities: ["reanimacion", "heraldo", "rayoVivo"], model: "cripteko", leads: ["inmortales", "guerrerosNecron"],
  },
  guerrerosNecron: {
    id: "guerrerosNecron", name: "Necron Warriors", faction: "necrons", type: "infanteria", battleline: true,
    profile: { M: 5, T: 4, Sv: 4, W: 1, Ld: 7, OC: 2 },
    sizes: [{ models: 10, points: 85 }, { models: 20, points: 190 }], weapons: ["desolladorGauss", "armaCCGuerrero"],
    abilities: ["reanimacion", "legion"], model: "necron",
    options: [
      { id: "segador", name: "Todos: segador gauss (en vez del desollador)", who: "todos", replace: "desolladorGauss", with: "segadorGauss", points: 0 },
    ],
  },
  inmortales: {
    id: "inmortales", name: "Immortals", faction: "necrons", type: "infanteria", battleline: true,
    profile: { M: 5, T: 5, Sv: 3, W: 1, Ld: 7, OC: 2 },
    sizes: [{ models: 5, points: 65 }, { models: 10, points: 130 }], weapons: ["blasterGauss", "armaCCInmortal"],
    abilities: ["reanimacion", "erradicacion"], model: "inmortal",
    options: [
      { id: "tesla", name: "Todos: carabina tesla (en vez del bláster gauss)", who: "todos", replace: "blasterGauss", with: "carabinaTesla", points: 0 },
    ],
  },
  lychguard: {
    id: "lychguard", name: "Lychguard", faction: "necrons", type: "infanteria",
    profile: { M: 5, T: 5, Sv: 3, W: 2, Ld: 7, OC: 1 },
    sizes: [{ models: 5, points: 80 }, { models: 10, points: 160 }], weapons: ["guadanaGuerra"],
    abilities: ["reanimacion", "protocolosGuardian"], model: "lychguard",
    options: [
      { id: "escudo", name: "Todos: espada de hiperfase y escudo de dispersión (inv. 4+; en vez de la guadaña)", who: "todos", replace: "guadanaGuerra", with: "espadaHiperfase", points: 0, inv: 4 },
    ],
  },
  skorpekh: {
    id: "skorpekh", name: "Skorpekh Destroyers", faction: "necrons", type: "infanteria",
    profile: { M: 8, T: 6, Sv: 3, W: 3, Ld: 7, OC: 2 },
    sizes: [{ models: 3, points: 85, points3: 95 }, { models: 6, points: 170, points3: 180 }], weapons: ["hiperfaseSkorpekh"],
    abilities: ["reanimacion", "torbellino", "plasmacito"], model: "skorpekh",
  },
  desollados: {
    id: "desollados", name: "Flayed Ones", faction: "necrons", type: "infanteria",
    profile: { M: 5, T: 4, Sv: 4, W: 1, Ld: 7, OC: 1 },
    sizes: [{ models: 5, points: 55 }, { models: 10, points: 100 }], weapons: ["garrasDesolladoras"],
    abilities: ["reanimacion", "infiltrador", "sigilo", "hambre"], model: "desollado",
  },
  marcasMuerte: {
    id: "marcasMuerte", name: "Deathmarks", faction: "necrons", type: "infanteria",
    profile: { M: 5, T: 5, Sv: 3, W: 1, Ld: 7, OC: 1 },
    sizes: [{ models: 5, points: 60, points3: 70 }, { models: 10, points: 120, points3: 130 }], weapons: ["desintegrador", "armaCCInmortal"],
    abilities: ["reanimacion", "despliegueProfundo", "cazadoresHiperespacio"], model: "marcamuerte",
  },
  espectros: {
    id: "espectros", name: "Canoptek Wraiths", faction: "necrons", type: "bestia",
    profile: { M: 10, T: 6, Sv: 3, Inv: 4, W: 4, Ld: 8, OC: 2 },
    sizes: [{ models: 3, points: 95, points3: 115 }, { models: 6, points: 220, points3: 240 }], pointsFrom: 2, weapons: ["garrasFeroces"],
    abilities: ["reanimacion", "vuelo", "formaEspectral"], model: "espectro",
    options: [
      { id: "latigos", name: "Todos: látigos (en vez de las garras)", who: "todos", replace: "garrasFeroces", with: "latigos", points: 0 },
      { id: "particulas", name: "Todos: lanzapartículas", who: "todos", replace: [], with: "lanzaparticulas", points: 0, excludes: ["proyector"] },
      { id: "proyector", name: "Todos: proyector transdimensional", who: "todos", replace: [], with: "proyectorTransdim", points: 0, excludes: ["particulas"] },
    ],
  },
  escarabajos: {
    id: "escarabajos", name: "Canoptek Scarab Swarms", faction: "necrons", type: "enjambre",
    profile: { M: 10, T: 2, Sv: 6, W: 4, Ld: 8, OC: 0 },
    sizes: [{ models: 3, points: 40 }, { models: 6, points: 80 }], weapons: ["mandibulas"],
    abilities: ["reanimacion", "vuelo", "autodestruccion", "enjambreChirriante"], model: "escarabajo",
  },
  lokhustPesados: {
    id: "lokhustPesados", name: "Lokhust Heavy Destroyers", faction: "necrons", type: "montada",
    profile: { M: 8, T: 6, Sv: 3, W: 4, Ld: 7, OC: 2 },
    sizes: [{ models: 1, points: 50, points3: 60 }, { models: 2, points: 100, points3: 110 }, { models: 3, points: 165, points3: 175 }],
    weapons: ["destructorGauss", "armaCCLokhust"],
    abilities: ["reanimacion", "vuelo", "optimizados"], model: "lokhust",
    options: [
      { id: "exterminador", name: "Todos: exterminador enmítico (en vez del destructor gauss)", who: "todos", replace: "destructorGauss", with: "exterminadorEnmitico", points: 0 },
    ],
  },
  ofidios: {
    id: "ofidios", name: "Ophydian Destroyers", faction: "necrons", type: "infanteria",
    profile: { M: 10, T: 5, Sv: 4, W: 3, Ld: 7, OC: 2 },
    sizes: [{ models: 3, points: 80, points3: 90 }, { models: 6, points: 150, points3: 160 }], weapons: ["hiperfaseOfidia"],
    abilities: ["reanimacion", "despliegueProfundo", "horroresTunel", "plasmacito"], model: "ofidio",
  },
  arcaJuicio: {
    id: "arcaJuicio", name: "Doomsday Ark", faction: "necrons", big: true, type: "vehiculo", damaged: 5, deadlyDemise: "D3",
    profile: { M: 10, T: 9, Sv: 3, Inv: 4, W: 14, Ld: 7, OC: 5 },
    sizes: [{ models: 1, points: 200, points3: 230 }], weapons: ["canonJuicio", "bateriaGauss", "bateriaGauss", "cascoBlindado"],
    abilities: ["reanimacion", "vuelo", "aniquilacion"], model: "arca",
  },
  arcaFantasma: {
    id: "arcaFantasma", keywords: ["transporte"], name: "Ghost Ark", faction: "necrons", big: true, type: "vehiculo", damaged: 5, deadlyDemise: "D3",
    profile: { M: 10, T: 9, Sv: 3, Inv: 4, W: 14, Ld: 7, OC: 3 },
    sizes: [{ models: 1, points: 100 }], weapons: ["bateriaGauss", "bateriaGauss", "cascoBlindado"],
    abilities: ["reanimacion", "vuelo", "barcazaReparadora"], model: "arcaFantasma",
    transport: { capacity: 11, riders: ["guerrerosNecron"], characters: 1 },   // 10 guerreros y 1 personaje
  },
};

export function hasAbility(w: Weapon, kind: WeaponAbility["kind"]): boolean {
  return w.abilities.some((a) => a.kind === kind);
}

export function abilityX(w: Weapon, kind: "rafaga" | "sostenida" | "fusion"): number {
  const a = w.abilities.find((x) => x.kind === kind) as { x: number } | undefined;
  return a?.x ?? 0;
}

/**
 * Coste de una unidad con `models` miniaturas, o null si ese tamaño no existe. `nth` es cuántas
 * unidades de esta hoja lleva ya la lista contando esta (11.ª: la 3.ª y siguientes pueden costar más).
 */
export function unitPoints(ds: Datasheet, models: number, nth = 1): number | null {
  const size = ds.sizes.find((s) => s.models === models);
  if (!size) return null;
  return nth >= (ds.pointsFrom ?? 3) && size.points3 !== undefined ? size.points3 : size.points;
}

/** Armas (ids) de una miniatura: las suyas propias si lleva equipo opcional, o las de su perfil. */
export function pieceWeaponIds(ds: Datasheet, p: { leader?: boolean; weapons?: string[] }): string[] {
  return p.weapons ?? (p.leader && ds.leaderWeapons ? ds.leaderWeapons : ds.weapons);
}

/**
 * Armas con que golpea en combate una miniatura (11.ª): la mejor de sus armas de combate normales
 * (de cada arma, el mejor perfil) más todas las de Ataques extra. Con `target`, se elige contra
 * ese objetivo y no se cuentan las armas que no pueden atacarlo (Cazador).
 */
export function meleeWeaponIds(ds: Datasheet, p: { leader?: boolean; weapons?: string[] }, target?: Datasheet): string[] {
  const ok = (w: Weapon) => {
    const hunt = w.abilities.find((a) => a.kind === "cazador") as { vs: UnitType[] } | undefined;
    return !hunt || (!!target && hunt.vs.includes(target.type));
  };
  const cc = withProfiles(pieceWeaponIds(ds, p)).filter((id) => WEAPONS[id]?.range === "CC" && ok(WEAPONS[id]));
  const extra = cc.filter((id) => hasAbility(WEAPONS[id], "ataquesExtra"));
  const T = target?.profile.T;
  const wound = (st: number) => T === undefined ? st / 4 : (st >= 2 * T ? 5 : st > T ? 4 : st === T ? 3 : st * 2 <= T ? 1 : 2) / 6;
  const score = (w: Weapon) => avgDice(w.attacks) * (7 - (w.skill ?? 4)) * wound(w.strength) * avgDice(w.damage) * (1 - w.ap * 0.25);
  const best = cc.filter((id) => !extra.includes(id)).sort((a, b) => score(WEAPONS[b]) - score(WEAPONS[a]))[0];
  return [...(best ? [best] : []), ...extra];
}

/** Heridas máximas de una miniatura: las de su hoja más las de su equipo (Escudo de reliquia). */
export function pieceW(ds: Datasheet, p: { bonusW?: number }): number { return ds.profile.W + (p.bonusW ?? 0); }

/** Lo que vale una unidad en la mesa: su tamaño inicial más el equipo opcional (#66). */
export function unitCost(u: { datasheet: string; startingModels: number; points?: number }): number {
  return u.points ?? unitPoints(DATASHEETS[u.datasheet as DatasheetId], u.startingModels) ?? 0;
}

/** Coste del equipo opcional elegido para una unidad de `models` miniaturas. */
export function optionPoints(ds: Datasheet, models: number, ids: string[] = []): number {
  return ids.reduce((n, id) => {
    const o = ds.options?.find((x) => x.id === id);
    return n + (o ? (o.perModel ? o.points * models : o.points) : 0);
  }, 0);
}

/** Errores en el equipo elegido: opciones que no existen o que se excluyen. */
export function optionErrors(ds: Datasheet, ids: string[] = [], models?: number): string[] {
  const out: string[] = [];
  const chosen = ids.map((id) => ds.options?.find((x) => x.id === id));
  if (chosen.some((o) => !o)) out.push(`${ds.name}: equipo desconocido`);
  for (const o of chosen) if (o?.minModels && models !== undefined && models < o.minModels)
    out.push(`${ds.name}: «${o.name}» necesita ${o.minModels} miniaturas`);
  for (const o of chosen) for (const x of o?.excludes ?? []) if (ids.includes(x) && o!.id < x)
    out.push(`${ds.name}: «${o!.name}» y «${ds.options!.find((y) => y.id === x)?.name ?? x}» no van juntas`);
  if (models !== undefined) {
    const used = new Map<string, number>();
    for (const o of chosen) if (o?.quota) used.set(o.quota.key, (used.get(o.quota.key) ?? 0) + 1);
    for (const [k, n] of used) {
      const per = chosen.find((o) => o?.quota?.key === k)!.quota!.per;
      if (n > Math.floor(models / per)) out.push(`${ds.name}: como mucho ${Math.floor(models / per)} de esas armas (una cada ${per})`);
    }
  }
  const seen = new Set<string>();
  for (const o of chosen) if (o && o.who !== "uno") {     // «uno» se lleva cada vez una miniatura distinta
    const k = `${o.who}|${[o.replace].flat().join(",")}`;
    if (seen.has(k)) out.push(`${ds.name}: dos opciones cambian la misma arma`);
    seen.add(k);
  }
  return out;
}

/** Armas de una miniatura según sea líder o no. */
export function weaponsOf(ds: Datasheet, leader: boolean): Weapon[] {
  return (leader && ds.leaderWeapons ? ds.leaderWeapons : ds.weapons).map((id) => WEAPONS[id]);
}

/** Nombre de los tipos de unidad, para Anti-X. */
export const UNIT_TYPE_NAME: Record<UnitType, string> = {
  infanteria: "infantería", montada: "montada", vehiculo: "vehículo", monstruo: "monstruo", bestia: "bestia", enjambre: "enjambre",
};

/** Etiqueta corta de una habilidad de arma: «Ráfaga 1», «Anti-vehículo 2+»… */
export function abilityLabel(a: WeaponAbility): string {
  if (a.kind === "rafaga") return `Ráfaga ${a.x}`;
  if (a.kind === "sostenida") return `Sostenida ${a.x}`;
  if (a.kind === "fusion") return `Fusión ${a.x}`;
  if (a.kind === "anti") return `Anti-${UNIT_TYPE_NAME[a.vs]} ${a.x}+`;
  if (a.kind === "explosiva") return `Explosiva ${a.x ?? 1}`;
  if (a.kind === "letal" && a.notVs?.length) return `Letal (no ${a.notVs.map((t) => UNIT_TYPE_NAME[t]).join(" ni ")})`;
  if (a.kind === "cazador") return `Cazador: ${a.vs.map((t) => UNIT_TYPE_NAME[t]).join(" o ")}`;
  return WEAPON_ABILITY_TEXT[a.kind].name;
}

/** Texto de una tirada de dados: 2, D3, D6, D3+3… */
export function diceText(d: Dice): string { return String(d); }

/** Texto de las habilidades de unidad, para la hoja de datos en pantalla. */
export const UNIT_ABILITY_TEXT: Record<UnitAbility, { name: string; text: string }> = {
  sinaptico: { name: "Sináptico", text: "Las unidades del Enjambre a 6\" o menos de una miniatura sináptica están en sinapsis: chequean la moral con 3D6 y suman +1 a la Fuerza de sus ataques de combate." },
  rapidez: { name: "Salto feroz", text: "Puede declarar una carga después de avanzar." },
  despliegueProfundo: { name: "Despliegue profundo", text: "Puede empezar en reserva y llegar en la fase de movimiento (desde la ronda 2) a cualquier punto a más de 8\" de los enemigos. Si al acabar la ronda 3 no ha llegado, se pierde." },
  tuneles: { name: "Túneles", text: "Puede empezar en reserva y salir de un túnel en la fase de movimiento (desde la ronda 2) a más de 8\" de los enemigos. Si al acabar la ronda 3 no ha llegado, se pierde." },
  infiltrador: { name: "Infiltrador", text: "Despliega en cualquier punto de su mitad de la mesa a más de 6\" de la línea central, no solo en su zona de despliegue." },
  vuelo: { name: "Vuelo", text: "Al mover, avanzar o retirarse puede surcar los cielos: mueve 2\" menos, pero pasa por encima de cualquier miniatura y de la escenografía sólida (contenedores, búnker, barricadas); no puede acabar encima." },
  impacto: { name: "Martillo de ira", text: "Al acabar una carga, tira un dado por cada miniatura trabada con la unidad cargada: cada 4+ le hace una herida mortal." },
  sanador: { name: "Botiquín", text: "En tu fase de mando, la escuadra a la que acompaña recupera D3+1 heridas: primero las de las miniaturas heridas y, con lo que sobre, vuelven miniaturas caídas." },
  estandarte: { name: "Honor de la compañía", text: "La escuadra a la que acompaña suma +1 al control de objetivos de cada miniatura." },
  alzarEstandarte: { name: "Alzar el estandarte", text: "Al acabar tu fase de movimiento, si su escuadra controla un objetivo, ese objetivo queda asegurado: sigue siendo tuyo aunque te vayas, hasta que el rival lo controle." },
  contraataque: { name: "Golpea primero", text: "Combate primero, como si hubiera cargado, aunque sea ella la cargada." },
  reparar: { name: "Bendiciones del Omnissiah", text: "En tu fase de movimiento, cura D3 heridas a un vehículo propio a 3\" o menos; hasta tu siguiente fase de movimiento, los ataques de ese vehículo ignoran los modificadores negativos para impactar y para herir." },
  sigilo: { name: "Sigilo", text: "Los disparos contra ella la tratan siempre como en cobertura." },
  horaGloriosa: { name: "Hora gloriosa", text: "Una vez por partida, la primera vez que combate: +3 ataques con su arma de combate y sus heridas críticas no permiten salvación (Devastadora)." },
  destructor: { name: "Destructor", text: "Sus disparos contra infantería mejoran 1 la penetración." },
  guardiaHoja: { name: "Guardia de la hoja", text: "Una vez por turno, en la fase de combate: si la atacan antes de golpear, los ataques contra ella restan 1 para impactar; si golpea primero, suma +1 para impactar." },
  opticas: { name: "Ópticas de puntería", text: "Sus disparos ignoran la cobertura." },
  disciplina: { name: "Disciplina bólter", text: "+1 para impactar al disparar si la unidad o su objetivo están a alcance de un objetivo." },
  sabiduria: { name: "Sabiduría de los antiguos", text: "La infantería propia a 6\" o menos repite los 1 al impactar." },
  furiaPrimera: { name: "Furia de la Primera", text: "Sus ataques contra unidades a 9\" o menos mejoran 1 la penetración." },
  cupula: { name: "Cúpula de fuerza", text: "Al empezar tu fase de movimiento tira 1D6: con 1 su escuadra queda desmoralizada; si no, tiene invulnerable 4+ hasta tu siguiente turno." },
  aceleron: { name: "Asalto a todo gas", text: "El turno que carga, sus armas de combate tienen Sostenida 1; el martillo de trueno suma +1 para impactar y las demás, +1 al daño." },
  embate: { name: "Embate", text: "Las armas a distancia de tus unidades a 6\" o menos de él tienen Asalto y Letal." },
  voluntadColmena: { name: "Voluntad de la colmena", text: "Una vez por ronda, una estratagema usada en una unidad propia a 12\" o menos de él cuesta 1 PM menos." },
  neurocitos: { name: "Neurocitos", text: "Si está en sinapsis de otra unidad (que no sean Neurogaunts), ella también es sináptica." },
  solitario: { name: "Operativo solitario", text: "Si no acompaña a una escuadra, solo pueden dispararle enemigos a 12\" o menos." },
  tentaculos: { name: "Tentáculos devoradores", text: "Cada vez que mata a un personaje enemigo, ganas 1 PM." },
  gritoMortal: { name: "Grito de muerte", text: "Tras disparar, una unidad a la que ha impactado chequea moral con −1, esté como esté." },
  espectaculo: { name: "Espectáculo horrendo", text: "Si al combatir destruye una unidad, cada unidad enemiga a 6\" o menos chequea moral." },
  minaFlotante: { name: "Muerte flotante", text: "Cuando ella o un enemigo acaban un movimiento, cada mina a 3\" o menos de un enemigo revienta: con 2–5 en 1D6 le hace 1 herida mortal; con un 6, D3." },
  depredadores: { name: "Depredadores adaptables", text: "Puede disparar y cargar aunque se haya retirado este turno." },
  camaleon: { name: "Capas camaleónicas", text: "Su alcance de detección baja 3\": oculta, solo la ven los enemigos a 12\" (9\" cuerpo a tierra)." },
  acumen: { name: "Perspicacia estratégica", text: "En tu fase de mando puedes elegir una doctrina de combate que estará activa para esta unidad (y la escuadra a la que acompaña) hasta tu siguiente fase de mando, además de la del ejército; no cuenta para el límite de una vez por partida." },
  solitarioVehiculo: { name: "Tecnosacerdote", text: "Mientras esté a 3\" o menos de un vehículo propio, tiene Operativo solitario." },
  capucha: { name: "Capucha psíquica", text: "Su unidad tiene No hay dolor 4+ contra los ataques psíquicos." },
  velo: { name: "Velo del tiempo", text: "Cuando su unidad avanza, si no está desmoralizada, tira 1D6 (tirada psíquica): con un 1 queda desmoralizada; pase lo que pase, la tirada de avance pasa a ser un 6." },
  pilar: { name: "Pilar táctico", text: "Puede empezar una acción aunque esté trabada o desmoralizada, y empezar una acción no le impide disparar." },
  humoVelado: { name: "Humo velado", text: "Una vez por fase: puede recibir Cortina de humo aunque ya se haya usado en esta fase, por 1 PM más (y sin impedir que otra unidad la reciba)." },
  liderBestia: { name: "Líder bestial agresivo", text: "En la fase de disparo del rival, cuando una unidad enemiga acaba de disparar, si ha matado alguna miniatura de su unidad, esta hace un movimiento de oleada de hasta D6\"." },
  asaltoAbrasador: { name: "Asalto abrasador", text: "En la fase de disparo del rival, cuando una unidad enemiga acaba de disparar, si alguna de sus miniaturas ha perdido heridas, esta hace un movimiento de oleada de hasta D6+2\"." },
  horroresAcechantes: { name: "Horrores acechantes", text: "En el movimiento del rival, si una unidad enemiga acaba un movimiento a 8\" o menos y esta no está trabada, hace un movimiento normal de hasta D6\" (aquí, alejándose de ella; una vez por fase)." },
  muerteDesdeAbajo: { name: "Muerte desde abajo", text: "Al acabar el turno del rival, si no está trabada, puedes retirarla a la reserva estratégica (botón en su panel; se hace al acabar ese turno)." },
  rastroFeromonas: { name: "Rastro de feromonas", text: "Una vez por ronda, mientras esté en la mesa, Llegada rápida cuesta 0 PM." },
  campoMinas: { name: "Biocampo de minas", text: "Las unidades enemigas no pueden empezar ni acabar un avance a 6\" o menos de ella." },
  enjambreAlado: { name: "Enjambre alado", text: "En tu fase de disparo, después de disparar y si no está trabada, puede hacer un movimiento normal de hasta 6\" (botón en su panel; luego se arrastra). Si lo hace, ya no carga ese turno." },
  sembrarMinas: { name: "Sembrar minas", text: "Una vez por turno, en tu fase de disparo, en vez de disparar: una unidad nueva de Spore Mines (una mina por Biovore) que se coloca entera a 48\" o menos de ella y a más de 8\" de los enemigos." },
  baliza: { name: "Baliza de teletransporte", text: "Al empezar la batalla puedes poner su baliza en la mesa (fuera de la zona rival). Con Llegada rápida y 1 PM más, llega a 3\" de la baliza (y a más de 8\" de los enemigos); la baliza se quita. Si un enemigo acaba un movimiento a 1\" o menos, la baliza se destruye." },
  opticasEspeciales: { name: "Munición y ópticas especiales", text: "Al disparar elige: sus ataques ignoran la cobertura, o marca al enemigo (a 24\" o menos) y lo ve a 6\" más de su alcance de detección. Botón en su panel." },
  // --- Necrones (fase 54) ---
  reanimacion: { name: "Protocolos de reanimación", text: "Al final de tu fase de mando, la unidad cura D3 heridas (y las que sobran levantan miniaturas caídas)." },
  voluntad: { name: "Hágase mi voluntad", text: "Una vez por ronda, una estratagema sobre su unidad cuesta 1 PM menos." },
  implacable: { name: "Resistencia implacable", text: "−1 al daño de cada ataque asignado a esta miniatura." },
  orbe: { name: "Orbe de resurrección", text: "Una vez por batalla, al final de cualquier fase, su unidad activa los Protocolos de reanimación curando D6 en vez de D3." },
  estrategiaAdaptativa: { name: "Estrategia adaptativa", text: "Su unidad puede disparar y declarar una carga en un turno en que se ha retirado." },
  logicaEngramatica: { name: "Lógica engramática", text: "Una vez por batalla, al empezar cualquier fase, quita la desmoralización a una unidad necrona a 12\" o menos." },
  ritosReanimacion: { name: "Ritos de reanimación", text: "Mientras lidera una unidad, sus miniaturas tienen No hay dolor 5+." },
  tecnomante: { name: "Technomancer", text: "Al final de tu movimiento, una miniatura necrona a 6\" o menos recupera hasta D3 heridas (cada miniatura, una vez por turno)." },
  heraldo: { name: "Heraldo de la destrucción", text: "Mientras lidera una unidad, sus ataques a distancia son críticos al impactar con un 5+." },
  rayoVivo: { name: "Rayo vivo", text: "En tu fase de disparo, una unidad enemiga a 18\" y visible: tira 4D6; cada 4+ le hace 1 herida mortal." },
  legion: { name: "Su número es legión", text: "Al activar los Protocolos de reanimación, puede repetir el dado de las heridas que cura." },
  erradicacion: { name: "Erradicación implacable", text: "Sus ataques repiten los 1 al herir; contra una unidad en alcance de un objetivo, repiten la herida fallada." },
  protocolosGuardian: { name: "Protocolos de guardián", text: "Mientras la lidera un NOBLE (Overlord), los ataques con más fuerza que su resistencia tienen −1 al herir." },
  torbellino: { name: "Torbellino de muerte", text: "En combate repite los 1 al impactar; si ha cargado este turno, repite el impacto fallado." },
  plasmacito: { name: "Plasmacito", text: "Uno por cada 3 miniaturas. Una vez por batalla (por plasmacito), al combatir, sus armas de cuerpo a cuerpo tienen Devastadora hasta el final de la fase." },
  hambre: { name: "Hambre de carne", text: "En combate, contra unidades por debajo de la mitad, cada impacto es crítico." },
  cazadoresHiperespacio: { name: "Cazadores del hiperespacio", text: "Una vez por turno, cuando una unidad enemiga llega desde la reserva a 18\" o menos y visible, le disparan como en tu fase de disparo." },
  formaEspectral: { name: "Forma espectral", text: "Al acabar un movimiento normal, una unidad enemiga sobre la que ha pasado: 1D6 por miniatura, cada 4+ le hace 1 herida mortal." },
  autodestruccion: { name: "Autodestrucción", text: "Al empezar el combate, si está trabada, puede destruir una miniatura: una unidad enemiga trabada con ella tira 1D6 (+1 si es vehículo): 2–5, D3 heridas mortales; 6+, 3." },
  enjambreChirriante: { name: "Enjambre chirriante", text: "Las unidades enemigas trabadas con ella tienen −1 CO (mínimo 1). A 6\" o menos de un Cryptek propio, sus miniaturas tienen CO 1." },
  optimizados: { name: "Optimizados para la masacre", text: "El exterminador enmítico repite los 1 al herir contra lo que no es monstruo ni vehículo; el destructor gauss, contra monstruos y vehículos." },
  horroresTunel: { name: "Horrores de los túneles", text: "Al acabar el turno rival, si no está trabada, puede volver a la reserva estratégica (y llega en tu siguiente movimiento)." },
  aniquilacion: { name: "Aniquilación abrumadora", text: "Si se queda quieta en tu movimiento, el Cañón del Juicio Final tiene Devastadora hasta el final del turno." },
  barcazaReparadora: { name: "Barcaza reparadora", text: "Una vez por turno, tras los ataques de una unidad enemiga, unos Necron Warriors propios a 3\" o menos que han perdido heridas activan sus Protocolos de reanimación." },
  estratega: { name: "Estratega transhumano", text: "Al empezar cada ronda de batalla, si es tu señor de la guerra y no ha sido destruido, ganas 1 PM." },
  alfa: { name: "Guerrero alfa", text: "Mientras lidera una escuadra, las armas de esa escuadra tienen Sostenida 1." },
};
