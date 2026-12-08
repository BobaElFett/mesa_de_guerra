import { Faction } from "../core/state";
import { nextRandom } from "../core/rng";
import { ArmyEntry, ArmyList, listPoints, POINTS_LIMIT, unitLimit, validateList } from "./armies";
import { DATASHEETS, Datasheet, DatasheetId, optionErrors } from "./datasheets";
import { canReserve, deepStrikes } from "./reserves";
import { ENHANCEMENT_IDS, ENHANCEMENTS } from "./detachments";
import { canRide } from "./transports";

// Listas al azar (#82): una lista válida de hasta 1.000 puntos (o los que se pidan), con un personaje (que lidera si
// puede), equipo opcional y, a veces, reservas. Con semilla, para repetirla y para las pruebas.

export function randomList(faction: Faction, seed: number, limit = POINTS_LIMIT): ArmyList {
  let st = seed >>> 0;
  const rnd = () => { const [r, s] = nextRandom(st); st = s; return r; };
  const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
  const sheets = Object.values(DATASHEETS).filter((d) => d.faction === faction);
  const chars = sheets.filter((d) => d.character), troops = sheets.filter((d) => !d.character && !d.transport);
  // Transporte (11.ª): la Legión, con un 35 %, lleva uno con una escuadra dentro (otra semilla, para no
  // cambiar el resto de la lista más que lo justo: deja sitio para él)
  const [r3] = nextRandom((seed ^ 0x2f6b1d3a) >>> 0);
  const transport = sheets.find((d) => d.transport);
  const wantTransport = !!transport && r3 < 0.35;
  const room = wantTransport ? transport!.sizes[0].points : 0;

  for (let attempt = 0; attempt < 60; attempt++) {
    const units: ArmyEntry[] = [];
    const cost = (e: ArmyEntry) => listPoints({ units: [...units, e] }) - listPoints({ units });
    const add = (ds: Datasheet): ArmyEntry | null => {
      const size = rnd() < 0.6 ? ds.sizes[0] : pick(ds.sizes);   // más unidades, más pequeñas
      const e: ArmyEntry = { datasheet: ds.id as DatasheetId, models: size.models };
      // Equipo: cada opción con un 40 %; las que se excluyen, una sola
      const taken = new Set<string>();
      for (const o of ds.options ?? []) {
        const k = `${o.who}|${[o.replace].flat().join(",")}`;
        if (o.minModels && e.models < o.minModels) continue;
        if (rnd() < 0.4 && (o.who === "uno" || !taken.has(k)) && !optionErrors(ds, [...(e.options ?? []), o.id], e.models).length) { (e.options ??= []).push(o.id); taken.add(k); }
      }
      if (listPoints({ units }) + cost(e) > limit) { delete e.options; if (listPoints({ units }) + cost(e) > limit) return null; }
      units.push(e);
      return e;
    };
    const leader = add(pick(chars));
    if (!leader) continue;
    // Tropas hasta acercarse al límite (respetando cuántas iguales se pueden llevar)
    for (let tries = 0; tries < 60 && listPoints({ units }) < limit - 40 - room; tries++) {
      const ds = pick(rnd() < 0.15 ? chars : troops);
      if (units.filter((u) => u.datasheet === ds.id).length >= unitLimit(ds)) continue;
      add(ds);
    }
    // Cada personaje lidera (o acompaña) una escuadra que pueda
    units.forEach((c) => {
      const cd = DATASHEETS[c.datasheet];
      if (!cd.character || !cd.leads) return;
      const i = units.findIndex((u) => cd.leads!.includes(u.datasheet)
        && !units.some((o) => o !== c && o.leads === units.indexOf(u) && !!DATASHEETS[o.datasheet].support === !!cd.support));
      if (i >= 0) c.leads = i;
    });
    if (wantTransport) {
      // La escuadra más grande que quepa (con sus personajes) sube; el transporte va al final de la lista
      const fits = units.map((u, i) => ({ u, i, n: u.models + units.reduce((k, c) => k + (c.leads === i ? c.models : 0), 0) }))
        .filter(({ u, i, n }) => u.leads === undefined && canRide(DATASHEETS[u.datasheet]) && !DATASHEETS[u.datasheet].character
          && units.every((c) => c.leads !== i || canRide(DATASHEETS[c.datasheet])) && n <= transport!.transport!.capacity)
        .sort((a, b) => b.n - a.n);
      if (fits.length && listPoints({ units: [...units, { datasheet: transport!.id, models: 1 }] }) <= limit) {
        units.push({ datasheet: transport!.id, models: 1 });
        fits[0].u.embark = units.length - 1;
      }
    }
    // Mejoras (11.ª): cada personaje, con un 60 %, una que pueda llevar y quepa (con otra semilla, para no
    // cambiar el resto de la lista)
    let st2 = (seed ^ 0x5bd1e995) >>> 0;
    const rnd2 = () => { const [r, s] = nextRandom(st2); st2 = s; return r; };
    for (const u of units) {
      const ds = DATASHEETS[u.datasheet];
      if (!ds.character || rnd2() >= 0.6) continue;
      const free = ENHANCEMENT_IDS.filter((e) => ENHANCEMENTS[e].faction === faction && ENHANCEMENTS[e].who(ds)
        && !units.some((o) => o.enhancement === e) && listPoints({ units }) + ENHANCEMENTS[e].points <= limit);
      if (free.length) u.enhancement = free[Math.floor(rnd2() * free.length)];
    }
    // Reservas (a veces), sin pasar de la mitad de los puntos
    for (const u of units) {
      if (u.leads !== undefined || u.embark !== undefined || DATASHEETS[u.datasheet].transport || !canReserve(DATASHEETS[u.datasheet]) || rnd() < (deepStrikes(DATASHEETS[u.datasheet]) ? 0.5 : 0.88)) continue;
      u.reserve = true;
      if (validateList({ units }, faction, limit).length) delete u.reserve;
    }
    const list: ArmyList = { name: "Al azar", units };
    if (!validateList(list, faction, limit).length && listPoints(list) >= limit - Math.max(120, limit * 0.1)) return list;
  }
  throw new Error("No se pudo hacer una lista al azar válida");
}
