import { nextRandom } from "../core/rng";
import { Dice, Profile, Weapon, hasAbility, abilityX, parseDice, UnitType } from "./datasheets";

// Secuencia de ataque del reglamento v0.1: impactar → herir → salvar → daño.
// Pura: los dados salen de un DiceSource (el RNG con semilla del estado, o dados fijos en
// las pruebas), así que la misma partida da siempre el mismo resultado.

export interface DiceSource {
  d6(): number;
}

/** Dados a partir del estado del RNG; `state` avanza con cada tirada. */
export class SeededDice implements DiceSource {
  constructor(public state: number) {}
  d6(): number {
    const [v, n] = nextRandom(this.state);
    this.state = n;
    return Math.floor(v * 6) + 1;
  }
}

/** Dados fijos para pruebas: devuelve la lista en orden y falla si se acaba. */
export class ScriptedDice implements DiceSource {
  private i = 0;
  constructor(private values: number[]) {}
  d6(): number {
    if (this.i >= this.values.length) throw new Error("ScriptedDice: no quedan dados");
    return this.values[this.i++];
  }
  get used() { return this.i; }
}

export function rollDiceExpr(d: Dice, dice: DiceSource): number {
  if (typeof d === "number") return d;
  const { n, sides, plus } = parseDice(d);
  let t = plus;
  for (let i = 0; i < n; i++) { const v = dice.d6(); t += sides === 3 ? Math.ceil(v / 2) : v; }
  return t;
}

/** Tirada necesaria para herir según la tabla Fuerza contra Resistencia. */
export function woundTarget(S: number, T: number): number {
  if (S >= 2 * T) return 2;
  if (S > T) return 3;
  if (S === T) return 4;
  if (S * 2 <= T) return 6;
  return 5;
}

/**
 * Tirada de salvación a superar (2–6), o null si no hay salvación posible.
 * La penetración empeora la armadura; la invulnerable no cambia. Se usa la mejor.
 * (En la 11.ª la cobertura ya no mejora la salvación: empeora la HP del atacante, ver `hitSkill`.)
 */
export function saveTarget(p: Profile, ap: number): number | null {
  let armor = p.Sv - ap;                 // ap es 0 o negativa: −1 convierte 3+ en 4+
  armor = Math.max(2, armor);
  const options = [armor <= 6 ? armor : null, p.Inv ?? null].filter((x): x is number => x !== null);
  return options.length ? Math.min(...options) : null;
}

/**
 * Una miniatura del objetivo. En una unidad unida (11.ª, 19.02) cada miniatura lleva su perfil
 * (salvación, invulnerable, heridas) y si es personaje: se reparte primero a las que no lo son.
 */
export interface TargetModel { id: string; woundsLeft: number; profile?: Profile; character?: boolean;
  /** No hay dolor X+: cada punto de daño se ignora con un X+ en 1D6. */
  fnp?: number;
  /** Repite una salvación fallada de esta miniatura (Perfectamente adaptado). */
  rerollSave?: boolean;
  /** Resta esto al daño de cada ataque asignado a ella, hasta un mínimo de 1 (Resistencia implacable). */
  dmgReduce?: number }

export interface AttackInput {
  weapon: Weapon;
  /** Miniaturas que disparan o golpean con esta arma. */
  attackers: number;
  target: { profile: Profile; models: TargetModel[]; armored?: boolean; type?: UnitType };
  /** Distancia al objetivo, para Ráfaga. */
  distance?: number;
  /** La unidad atacante no se ha movido (Pesada). */
  stationary?: boolean;
  /** El objetivo tiene cobertura. */
  cover?: boolean;
  /** Modificador al impactar (se limita a ±1). */
  hitMod?: number;
  /** Modificador al herir (se limita a ±1). */
  woundMod?: number;
  /** Repetir los 1 al impactar (Al mando). */
  rerollHitOnes?: boolean;
  /** Veterana (#71): repite los 1 al herir. */
  rerollWoundOnes?: boolean;
  /** Fuego defensivo: solo impacta con 6 (sin modificadores). Torrente sigue impactando solo. */
  onlySixes?: boolean;
  /** Ataques de más por miniatura (Frenesí, #123). */
  extraAttacks?: number;
  /** Heridas mortales: cada impacto hiere solo y no hay salvación (Granadas). */
  mortal?: boolean;
  /** Mejora de la penetración (Destructor, Furia de la Primera). */
  apMod?: number;
  /** Daño de más por herida (Asalto a todo gas). */
  damageMod?: number;
  /** Indirecto (11.ª): los dados sin modificar por debajo de este número fallan siempre. */
  failBelow?: number;
  /** Impacto crítico con este número sin modificar o más (Oleada adrenal: 5+). */
  critHitOn?: number;
  /** Si hay algún impacto crítico, el ataque gana Precisión (Depredadores de la colmena). */
  precisionOnCrit?: boolean;
  /** Repite un dado fallado: el primero para impactar o, si no falla ninguno, para herir (Perfectamente adaptado). */
  rerollOneHit?: boolean;
  /** Repite los impactos fallados (Torbellino de muerte tras cargar). */
  rerollHits?: boolean;
  /** Repite las heridas falladas (Erradicación implacable contra quien está en un objetivo). */
  rerollWounds?: boolean;
}

/** Tirada para impactar del arma con la cobertura de la 11.ª: el objetivo en cobertura empeora 1 la HP. */
export function hitSkill(weapon: Weapon, cover: boolean | undefined): number | null {
  if (weapon.skill === null) return null;
  return weapon.skill + (cover && !hasAbility(weapon, "ignoraCobertura") ? 1 : 0);
}

/** Penetración efectiva: la del arma mejorada por `apMod` (nunca a mejor que 0 hacia arriba). */
export function effectiveAp(weapon: Weapon, apMod = 0): number {
  return weapon.ap - Math.max(0, apMod);
}

/** Con qué tirada sin modificar es crítica la herida (6, o menos con Anti contra su tipo). */
export function critWoundOn(weapon: Weapon, targetType: UnitType | undefined): number {
  let on = 6;
  for (const a of weapon.abilities) if (a.kind === "anti" && a.vs === targetType) on = Math.min(on, a.x);
  return on;
}

export interface AttackResult {
  attacks: number;
  hitRolls: number[];          // tiradas para impactar tras repetir (vacía con Torrente)
  hits: number;                // impactos totales (incluidos los de Sostenida)
  criticalHits: number;
  autoWounds: number;          // impactos críticos con Letal
  woundRolls: number[];
  wounds: number;              // heridas totales (incluidas las de Letal)
  criticalWounds: number;      // heridas críticas (Devastadora no permite salvar)
  saveTarget: number | null;
  saveRolls: number[];
  failedSaves: number;
  damageRolls: number[];
  /** Tiradas de No hay dolor. */
  fnpRolls?: number[];
  /** Se ha usado la repetición del atacante (Perfectamente adaptado). */
  rerollUsed?: boolean;
  /** Miniatura que ha repetido una salvación (Perfectamente adaptado). */
  saveRerolledBy?: string;
  /** Daño final por miniatura y si cae. */
  allocations: { id: string; damage: number; slain: boolean }[];
  slain: string[];
  /** Heridas que quedan a cada miniatura del objetivo después del ataque. */
  woundsLeft: Record<string, number>;
}

const clamp1 = (v: number | undefined) => Math.max(-1, Math.min(1, v ?? 0));

export function resolveAttack(input: AttackInput, dice: DiceSource): AttackResult {
  const { weapon, target } = input;
  const res: AttackResult = {
    attacks: 0, hitRolls: [], hits: 0, criticalHits: 0, autoWounds: 0, woundRolls: [], wounds: 0, criticalWounds: 0,
    saveTarget: null, saveRolls: [], failedSaves: 0, damageRolls: [], allocations: [], slain: [], woundsLeft: {},
  };
  for (const m of target.models) res.woundsLeft[m.id] = m.woundsLeft;

  // --- Ataques ---------------------------------------------------------------
  const alive = target.models.filter((m) => m.woundsLeft > 0).length;
  const range = typeof weapon.range === "number" ? weapon.range : 0;
  let perModelBonus = input.extraAttacks ?? 0;
  if (hasAbility(weapon, "rafaga") && input.distance !== undefined && range > 0 && input.distance <= range / 2) perModelBonus += abilityX(weapon, "rafaga");
  const blast = weapon.abilities.find((a) => a.kind === "explosiva") as { x?: number } | undefined;
  if (blast) perModelBonus += Math.floor(alive / 5) * (blast.x ?? 1);
  const half = input.distance !== undefined && range > 0 && input.distance <= range / 2;
  for (let i = 0; i < input.attackers; i++) res.attacks += rollDiceExpr(weapon.attacks, dice) + perModelBonus;

  // --- Impactar ------------------------------------------------------------------
  let hits = 0, crits = 0;
  const skill = hitSkill(weapon, input.cover);
  if (hasAbility(weapon, "torrente") || skill === null) {
    hits = res.attacks;
  } else {
    const mod = clamp1((input.hitMod ?? 0) + (hasAbility(weapon, "pesada") && input.stationary ? 1 : 0));
    let oneReroll = !!input.rerollOneHit;
    const critOnHit = input.critHitOn ?? 6;
    for (let i = 0; i < res.attacks; i++) {
      let r = dice.d6();
      const okRoll = (x: number) => (input.onlySixes ? x === 6 : x !== 1 && x >= (input.failBelow ?? 2) && (x >= critOnHit || x + mod >= skill));
      if ((r === 1 && input.rerollHitOnes) || (input.rerollHits && !input.onlySixes && !okRoll(r))) r = dice.d6();
      if (!okRoll(r) && oneReroll) { oneReroll = false; res.rerollUsed = true; r = dice.d6(); }
      res.hitRolls.push(r);
      const crit = input.onlySixes ? r === 6 : r >= critOnHit;
      const ok = okRoll(r);
      if (!ok) continue;
      hits++;
      if (crit && !input.onlySixes) crits++;   // 11.ª: los impactos del disparo rápido no son críticos
    }
  }
  const sustained = hasAbility(weapon, "sostenida") ? crits * abilityX(weapon, "sostenida") : 0;
  res.criticalHits = crits;
  res.hits = hits + sustained;

  // --- Herir -----------------------------------------------------------------------
  const let_ = weapon.abilities.find((a) => a.kind === "letal") as { notVs?: UnitType[] } | undefined;
  const lethal = let_ && !(target.type && let_.notVs?.includes(target.type)) ? crits : 0;
  res.autoWounds = lethal;
  const toWound = Math.min(woundTarget(weapon.strength, target.profile.T), hasAbility(weapon, "veneno") ? 4 : 6);
  const wmod = clamp1(input.woundMod);
  const critOn = critWoundOn(weapon, target.type);
  const twin = hasAbility(weapon, "gemela");
  let wounds = lethal, critWounds = 0;
  if (input.mortal) wounds = res.hits;
  const woundOk = (r: number) => r !== 1 && (r >= critOn || r + wmod >= toWound);
  let oneWound = !!input.rerollOneHit && !res.rerollUsed;
  for (let i = 0; i < (input.mortal ? 0 : res.hits - lethal); i++) {
    let r = dice.d6();
    if (twin || input.rerollWounds ? !woundOk(r) : r === 1 && input.rerollWoundOnes) r = dice.d6();   // Gemela: repite la fallada
    if (!woundOk(r) && oneWound) { oneWound = false; res.rerollUsed = true; r = dice.d6(); }   // Perfectamente adaptado
    res.woundRolls.push(r);
    const crit = r >= critOn;
    if (r !== 1 && (crit || r + wmod >= toWound)) {
      wounds++;
      if (crit) critWounds++;
    }
  }
  res.wounds = wounds;
  res.criticalWounds = critWounds;

  // --- Salvar y dañar, herida a herida -----------------------------------------------
  const ap = effectiveAp(weapon, input.apMod);
  const profileOf = new Map(target.models.map((m) => [m.id, m.profile ?? target.profile]));
  const svOf = (id: string | undefined) => (input.mortal ? null : saveTarget(id ? profileOf.get(id)! : target.profile, ap));
  const sv = svOf(undefined);
  res.saveTarget = sv;
  const devastating = hasAbility(weapon, "devastadora") ? critWounds : 0;
  const order = allocationOrder(target.models, res.woundsLeft, target.profile.W, hasAbility(weapon, "precision") || (!!input.precisionOnCrit && crits > 0));
  const fnpOf = new Map(target.models.map((m) => [m.id, m.fnp]));
  const dmgBy = new Map<string, number>();
  let cursor = 0;
  for (let i = 0; i < wounds; i++) {
    // 11.ª: se asigna la herida a una miniatura y esa salva con su perfil
    while (cursor < order.length && res.woundsLeft[order[cursor]] <= 0) cursor++;
    const id0 = cursor < order.length ? order[cursor] : undefined;
    const svHere = svOf(id0);
    // Primero se gastan las heridas devastadoras (sin salvación)
    let saved = false;
    if (i >= devastating && svHere !== null) {
      let r = dice.d6();
      const m = id0 ? target.models.find((x) => x.id === id0) : undefined;
      if ((r === 1 || r < svHere) && m?.rerollSave && !res.saveRerolledBy) { res.saveRerolledBy = m.id; r = dice.d6(); }   // Perfectamente adaptado
      res.saveRolls.push(r);
      saved = r !== 1 && r >= svHere;
    }
    if (saved) continue;
    res.failedSaves++;
    if (cursor >= order.length) continue;     // ya no quedan miniaturas: el resto se pierde
    let dmg = rollDiceExpr(weapon.damage, dice) + (input.mortal ? 0 : (input.damageMod ?? 0))
      + (hasAbility(weapon, "fusion") && half && !input.mortal ? abilityX(weapon, "fusion") : 0);
    res.damageRolls.push(dmg);
    if (target.armored) dmg = Math.max(1, dmg - 1);
    const id = order[cursor];
    const red = target.models.find((m) => m.id === id)?.dmgReduce;
    if (red && !input.mortal) dmg = Math.max(1, dmg - red);
    // No hay dolor: cada punto de daño se puede ignorar
    const fnp = fnpOf.get(id);
    if (fnp) {
      let kept = 0;
      for (let k = 0; k < dmg; k++) { const r = dice.d6(); res.fnpRolls = [...(res.fnpRolls ?? []), r]; if (r < fnp) kept++; }
      dmg = kept;
      if (!dmg) continue;
    }
    const dealt = Math.min(dmg, res.woundsLeft[id]);   // el daño que sobra se pierde
    res.woundsLeft[id] -= dealt;
    dmgBy.set(id, (dmgBy.get(id) ?? 0) + dealt);
    if (res.woundsLeft[id] <= 0) res.slain.push(id);
  }
  for (const [id, damage] of dmgBy) res.allocations.push({ id, damage, slain: res.woundsLeft[id] <= 0 });
  return res;
}

/**
 * Orden de reparto (11.ª): primero las que no son personaje (las heridas antes), luego los
 * personajes (los heridos antes). Con Precisión el atacante elige: los personajes primero.
 */
function allocationOrder(models: TargetModel[], left: Record<string, number>, full: number, precision = false): string[] {
  const alive = models.filter((m) => left[m.id] > 0);
  const W = (m: TargetModel) => m.profile?.W ?? full;
  const group = (xs: TargetModel[]) => [...xs.filter((m) => left[m.id] < W(m)), ...xs.filter((m) => left[m.id] >= W(m))];
  const troops = group(alive.filter((m) => !m.character)), chars = group(alive.filter((m) => m.character));
  return (precision ? [...chars, ...troops] : [...troops, ...chars]).map((m) => m.id);
}
