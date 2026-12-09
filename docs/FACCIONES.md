# Cómo añadir una facción

Desde la versión 0.73 (fase 53) el juego separa dos ideas que antes iban juntas:

- **Asiento** (`0` o `1`): el jugador. Decide el lado de la mesa (el asiento 0 despliega en z > 0,
  el 1 en z < 0), el orden de turnos, los PM (`s.cp[asiento]`), los PV y los marcadores.
- **Facción** (`Faction`): el ejército. Decide las hojas de datos, el destacamento, las reglas propias,
  los modelos, los colores y los nombres.

Cada partida dice qué facción lleva cada asiento en `s.players` (por defecto `["legion", "swarm"]`, y
entonces no se guarda). Las dos facciones de una partida tienen que ser distintas: las miniaturas y
las unidades se reconocen por su facción.

## Funciones que hay que usar

En `src/core/state.ts`:

| Para…                                   | Usa                         |
|-----------------------------------------|-----------------------------|
| la facción del jugador activo           | `factionAt(s, s.active)`    |
| el asiento de una facción               | `seatOf(s, faction)`        |
| la facción rival                        | `opponentOf(s, faction)`    |
| nombres y color del asiento             | `factionDefAt(s, asiento)`  |
| nombres y color de una facción          | `FACTIONS[faction]`         |
| todas las facciones                     | `FACTION_IDS`               |

Nunca escribas `"legion" ? "swarm" : "legion"`, ni supongas que la Legión es el asiento 0 o que
está en z > 0. La geometría (zonas, territorio, bordes) va por asiento: `zoneBand(asiento, r)`,
`inDeployZone(asiento, z)`, `inTerritory(asiento, z)` e `inEnemyZone(asiento, z, r)`.

Comparar con una facción concreta sí está bien **cuando es una regla de esa facción** (la sinapsis
del Enjambre, las doctrinas de la Legión): a una facción nueva simplemente no se le aplican.

## Pasos para una facción nueva (p. ej. los Necrones)

1. **Id y registro** (`src/core/state.ts`): añade su id a `Faction` y su entrada a `FACTIONS`
   (nombres con y sin artículo, color, letra de los ids, nombre del jefe de escuadra y estilo de
   efectos `fx`). La letra (`prefix`) no se puede repetir.
2. **Modelos** (`ModelKind`, `BASE_RADIUS` y `src/models/`): una forma por tipo de miniatura. Los
   Necrones viven en `src/models/necrons.ts` (`necronBody`), al que llega `bodyOf` por su `default`.
3. **Hojas de datos** (`src/rules/datasheets.ts`): sus `WEAPONS` y `DATASHEETS` con `faction`,
   copiadas de Wahapedia (11.ª): puntos, perfiles, armas, equipo y habilidades sin balance propio.
   Las habilidades nuevas van en `UnitAbility` y `UNIT_ABILITY_TEXT`, con su regla donde toque.
4. **Regla de ejército y destacamento** (`detachments.ts`, `stratagems.ts`): mejoras con `faction`,
   estratagemas con `faction` y, si tiene, la regla de ejército.
5. **Listas** (`armies.ts`, `randomList.ts`): una lista de prueba y lo que haga falta para las
   listas al azar.
6. **IA** (`src/ai/`): lo que tenga de propio (sus estratagemas y habilidades).
7. **Interfaz**: el Códice, Ejércitos (selectores «Facciones … contra …») y la Partida rápida
   («Tu ejército» y «Rival») recorren `FACTION_IDS`; añade la opción a `#q-side` y `#q-foe` en
   `index.html`. En línea, de momento, solo Legión contra Enjambre.
8. **Transportes**: `transport.riders` dice qué hojas suben (y `characters`, si admite personajes de
   infantería de su facción); sin `riders`, la regla vieja de la Legión.
9. **Pruebas**: copia `tests/factions53.test.ts` o `tests/necrons54.test.ts`.

Al crear la partida: `{ type: "setArmies", legion: listaAsiento0, swarm: listaAsiento1, players: ["necrons", "swarm"] }`
(los nombres `legion` y `swarm` de la orden son los de los asientos 0 y 1, por compatibilidad).

## Lo que queda para más adelante

- Partidas espejo (la misma facción en los dos asientos): piden reconocer las miniaturas por su
  asiento y no por su facción.
- La campaña, los desafíos y las partidas en línea son de Legión contra Enjambre.
