# Historial de versiones

Lo nuevo de cada versión de *Mesa de Guerra*, de la más reciente a la primera.

## 0.75 · fase 55, los Necrones en pausa (#221)
- **Los Necrones, ocultos (#221):** se para su desarrollo para pulir antes el juego. No salen en la Partida rápida, en Ejércitos ni en el Códice; su código y sus pruebas se quedan para retomarlos (en el registro, `hidden: true`; los menús usan `PLAYABLE_FACTIONS`). Quien los tuviera elegidos vuelve a Legión contra Enjambre.
- Con solo dos facciones, la Partida rápida no enseña el selector «Rival». En Ejércitos, «Facciones … contra …» sigue sirviendo para cambiar de lado.
- Los arreglos de la fase 53 que salieron en la 0.74 se quedan.
- **Primeros arreglos de pulido (#222):**
  - Al mirar IA contra IA, la barra del despliegue ya no te pide confirmar unidades ni te ofrece la hiperadaptación: los dos bandos son de la IA (salvo con la IA en pausa).
  - «Empezar partida» está desactivado mientras queda despliegue alterno (antes se podía pulsar y solo avisaba).
  - El texto largo de la misión va plegado bajo «Reglas de la misión» (se recuerda si lo abres), y deja ver más mesa.
  - En pantallas de menos de 1.500 px, el panel de la unidad tapaba la barra del turno: la barra se estrecha y, por debajo de 1.280 px, el panel sube por encima de ella.
  - Los PM, los PV y las miniaturas por desplegar de la barra usan el color de la facción de cada asiento.
- Revisión: 60 partidas IA contra IA (todas las misiones, 500 y 1.000 puntos, despliegue alterno y simultáneo) sin excepciones, atascos, piezas fuera de la mesa ni solapadas; y una partida mirada y otra jugada a mano en el navegador sin errores.

## 0.74 · fase 54, llegan los Necrones (#217–#220)
La primera facción nueva, con los datos de la 11.ª (Wahapedia, diciembre de 2026).
- **16 hojas necronas (#217):** Overlord, Royal Warden, Technomancer, Plasmancer, Necron Warriors, Immortals, Lychguard, Skorpekh Destroyers, Flayed Ones, Deathmarks, Canoptek Wraiths, Canoptek Scarab Swarms, Lokhust Heavy Destroyers, Ophydian Destroyers, Doomsday Ark y Ghost Ark, con sus puntos (también los que suben desde la 2.ª o la 3.ª unidad), perfiles, 33 armas y equipo (bláster o carabina tesla, segador gauss, guadaña o espada y escudo de dispersión, exterminador enmítico, látigos, lanzapartículas…). Trasfondo propio en el Códice. La Ghost Ark lleva 10 Necron Warriors y un personaje de infantería: los transportes dicen ahora quién puede subir.
- **Miniaturas (#218):** esqueletos de metal pavonado con ojos y armas de brillo verde: guerreros, inmortales, lychguard con guadaña o escudo, desollados encorvados, marcas de muerte con rifle largo, el Overlord con capa y tocado dorado, crypteks flotando, skorpekh sobre tres patas, ofidios saliendo del suelo, Lokhust sobre su trineo, espectros, nubes de escarabajos y las dos arcas.
- **Protocolos de reanimación y habilidades (#219):** al acabar tu mando, cada unidad necrona cura D3 heridas: primero las de las heridas y, con lo que sobra, vuelven las caídas (con 1 herida, que se sigue curando); los Necron Warriors repiten un 1 (Su número es legión). Además: Resistencia implacable (−1 al daño), Ritos de reanimación (No hay dolor 5+ si lidera el Technomancer), Technomancer (al acabar tu movimiento repara D3 a una miniatura a 6"), Heraldo de la destrucción (críticos a distancia con 5+), Erradicación implacable, Torbellino de muerte, Hambre de carne, Optimizados para la masacre, Protocolos de guardián y Enjambre chirriante (−1 CO a los enemigos trabados; CO 1 junto a un cryptek). El panel de ataque explica cada una.
- **Elegir facción (#220):** en la Partida rápida, «Tu ejército» ofrece los Necrones y «Rival» elige contra quién (por defecto, Legión contra Enjambre; los Necrones, contra la Legión). En Ejércitos, «Facciones … contra …» elige las dos de la partida; la columna, la IA y la disposición de fuerzas siguen la elección. Listas de prueba y al azar necronas.
- Arreglos de la fase 53 que salieron con la facción nueva: la hiperadaptación del Enjambre ya no se ofrece a quien ocupa su asiento, el mando necrón no enseñaba «Sombra en la disformidad», los orígenes del movimiento se apuntaban por asiento fijo y los marcadores, el panel de misión y el resumen final decían «Legión» y «Enjambre» fuera cual fuera la facción.
- Para la fase siguiente: Hágase mi voluntad, Orbe de resurrección, Estrategia adaptativa, Lógica engramática, Rayo vivo, Plasmacito, Cazadores del hiperespacio, Forma espectral, Autodestrucción, Horrores de los túneles, Aniquilación abrumadora y Barcaza reparadora; luego el destacamento *Awakened Dynasty* y la IA propia. En línea, de momento, Legión contra Enjambre.
- Pruebas nuevas en `tests/necrons54.test.ts`, con partidas completas IA contra IA de los Necrones contra la Legión y el Enjambre en los dos asientos.

## 0.73 · fase 53, el juego preparado para más facciones (#214–#216)
Sin cambios visibles: prepara el código para añadir facciones (la primera, los Necrones).
- **Asiento y facción, separados (#214):** antes, «jugador 0» quería decir «la Legión» en todo el código. Ahora cada partida dice qué facción lleva cada asiento (`s.players`; por defecto Legión y Enjambre, y entonces no cambia nada en las partidas guardadas ni en red). Las 179 consultas a la lista fija `PLAYERS` pasan por `factionAt`, `seatOf` y `opponentOf`, y desaparecen los «si es la Legión, el rival es el Enjambre». `setArmies` acepta `players`.
- **Geometría, rivales y textos por asiento (#215):** las zonas de despliegue, el territorio, los bordes de llegada, el despliegue de la IA, la orientación de las miniaturas y el color de las zonas de la mesa van por asiento (el 0, en z > 0), no por facción. Los mensajes («Ronda 2: turno del Enjambre», «Le toca desplegar a…», tiradas de atacante y de primer turno) usan los nombres del registro.
- **Registro de facciones (#216):** cada facción tiene nombre (con y sin artículo), color, letra de sus ids, nombre del jefe de escuadra y estilo de efectos y sonidos. El Códice recorre todas las facciones. La guía `docs/FACCIONES.md` explica paso a paso cómo añadir una.
- Las reglas de una facción (la sinapsis del Enjambre, las doctrinas de la Legión) siguen siendo suyas y no se aplican a otras.
- Queda para cuando llegue la primera facción nueva: elegir la facción de cada asiento en Partida rápida, Ejércitos y en línea. Más adelante: partidas espejo (misma facción en los dos asientos).
- Pruebas nuevas en `tests/factions53.test.ts`: partidas completas IA contra IA con el Enjambre en el asiento 0 y la Legión en el 1.

## 0.72 · fase 52, fidelidad a la 11.ª: señor de la guerra (#213)
- **Señor de la guerra (#213):** cada ejército tiene uno: un personaje, que se elige en Ejércitos («Señor de la guerra», junto a la mejora). Si no se elige, es el primer personaje de la lista. Su panel lo muestra.
- **Estratega transhumano (Captain):** al empezar cada ronda, si el Captain es tu señor de la guerra y no ha sido destruido (aunque esté en reserva), ganas 1 PM.
- Con esto, las 29 hojas y los dos destacamentos son los de la 11.ª (Wahapedia): puntos, perfiles, armas, equipo y habilidades. Lo único que queda son los nombres de las habilidades, que siguen en español.
- Pruebas nuevas en `tests/warlord52.test.ts`.

## 0.71 · fase 51, fidelidad a la 11.ª: Astucia alienígena y Gladius (#211–#212)
- **Astucia alienígena (#211):** como en la 11.ª, tras el despliegue alterno, el bando que la lleva puede redesplegar hasta 3 unidades: arrastrarlas dentro de su zona o, con «A la reserva» en su panel, pasarlas a la reserva estratégica aunque se pase del límite. La barra del despliegue dice cuántas quedan; «Empezar partida» lo acaba. Ya no cambia el límite de reservas al hacer la lista. La IA no la usa.
- **Gladius (#212):** revisado contra la 11.ª. La regla (Disciplina del Códice), las doctrinas, las cuatro mejoras y las seis estratagemas ya coincidían. Lo único distinto: *Tácticas de respuesta* vale también para unidades montadas (Outrider Squad).
- Con esto, los dos destacamentos son los de la 11.ª.
- Pruebas nuevas en `tests/cunning51.test.ts`.

## 0.70 · fase 50, fidelidad a la 11.ª: Flota de invasión y reacciones opcionales (#208–#210)
Revisión del destacamento del Enjambre contra la 11.ª (Wahapedia). La regla (Hiperadaptaciones), Regeneración rápida, Oleada adrenal, Frenesí mortal, Imperativo depredador, Enjambre sin fin, Enlace sináptico y Biología adaptativa ya coincidían; cambia esto:
- **Perfectamente adaptado (#208):** una vez por turno, el portador repite una tirada: la primera para impactar fallada de sus ataques (si no falla ninguna, la primera para herir), una salvación fallada suya, una carga fallada (de su unidad) o un avance de 1 o 2. Antes solo repetía un impacto, y gastaba el uso aunque no repitiera nada.
- **Arrollar (#209):** al consolidar, 3" más si acaba trabada (como antes); y, si la unidad está en sinapsis y ya no queda nadie a quien trabarse, en su lugar un movimiento normal de 6" (hacia el objetivo cercano o, si no, hacia el enemigo, sin trabarse).
- **Reacciones opcionales (#210):** las oleadas del Tyranid Prime y los Carnifexes y los Horrores acechantes de los Termagants son opcionales en la 11.ª: el panel de esas unidades tiene la casilla «Reaccionar sola»; desmarcada, no las hacen. La IA siempre reacciona.
- Queda: *Astucia alienígena* sigue siendo «hasta 3 unidades en reserva aunque se pase del límite»; en la 11.ª, además, se pueden redesplegar tras el despliegue.
- Pruebas nuevas en `tests/fleet50.test.ts`.

## 0.69 · fase 49, fidelidad a la 11.ª: habilidades que colocan miniaturas (#204–#207)
Cuarta fase de la revisión contra las hojas de la 11.ª: las habilidades que faltaban porque piden colocar algo fuera de su momento.
- **Enjambre alado (#204, Gargoyles):** en tu fase de disparo, después de disparar y si no están trabadas, el botón de su panel les deja hacer un movimiento normal de hasta 6" (se arrastran como en el movimiento, con sus anillos); ese turno ya no cargan. La IA lo usa para acercarse a un objetivo que no controla.
- **Sembrar minas (#205, Biovores):** una vez por turno, en tu fase de disparo y en vez de disparar, crean una unidad nueva de Spore Mines (una mina por Biovore) que se coloca con un clic, entera a 48" o menos de ellos y a más de 8" de los enemigos, como una llegada; «Renunciar» la deshace. La unidad nueva vale 0 puntos. La IA siembra cuando sus Biovores no tienen a quién disparar.
- **Baliza de teletransporte (#206, Terminator Squad):** en el despliegue, un botón y un clic ponen su baliza (fuera de la zona rival; se ve como una ficha). Con Llegada rápida, «Junto a la baliza (+1 PM)» les hace llegar a 3" o menos de ella; la baliza se gasta. Si una miniatura enemiga acaba a 1" o menos, la baliza se destruye.
- **Munición y ópticas especiales (#207, Eliminator Squad):** en su panel se elige entre ignorar la cobertura (como antes) o marcar: sus disparos ven a las unidades enemigas a 24" o menos con 6" más de alcance de detección.
- **Arreglo:** al renunciar a una Llegada rápida se devuelve lo que se pagó (antes, siempre 1 PM, aunque el Rastro de feromonas la hubiera hecho gratis).
- Con esto, todas las habilidades de hoja del Enjambre son las de la 11.ª. De la Legión queda el Estratega transhumano, que pide un señor de la guerra.
- Pruebas nuevas en `tests/abilities49.test.ts`.

## 0.68 · fase 48, fidelidad a la 11.ª: habilidades del Enjambre (#199–#203)
Tercera fase de la revisión contra las hojas de la 11.ª: las habilidades del Enjambre que faltaban o hacían otra cosa.
- **Sombra en la disformidad (#199):** como en la 11.ª, se desata cuando el Enjambre quiere, una vez por partida, en la fase de mando de cualquiera de los dos (botón junto a las elecciones del mando). Antes se desataba sola en su mando de la ronda 2; la IA sigue haciéndolo así.
- **Oleadas tras el disparo rival (#200):** *Líder bestial agresivo* (Tyranid Prime: si el disparo de una unidad enemiga mata alguna miniatura de su unidad, oleada de D6") y *Asalto abrasador* (Carnifexes: si pierden heridas, oleada de D6+2"), con el motor de movimiento de oleada de la fase 33, que ahora además recoloca sin solapes a las miniaturas que no pueden acabar trabadas con otra unidad. Se hacen solas.
- **Horrores acechantes (#201, Termagants):** al acabar el movimiento del rival, si una unidad enemiga que ha movido está a 8" o menos, se apartan de ella hasta D6" (sola, una vez por fase).
- **Muerte desde abajo (#202, Raveners):** un botón en su panel la marca para volver a la reserva estratégica al acabar el turno rival, si no está trabada; desde allí vuelve a llegar como siempre. La IA lo hace con los Raveners heridos lejos del enemigo y de los objetivos.
- **Más (#203):** *Rastro de feromonas* (con el Lictor en la mesa, Llegada rápida cuesta 0 PM una vez por ronda), *Biocampo de minas* (nadie empieza ni acaba un avance a 6" de unas Spore Mines: el botón Avanzar se apaga y el avance no puede acabar ahí) y *Dañado 1–5* del Haruspex (−1 para impactar).
- Ya coincidían: Sinapsis, Voluntad de la colmena, Embate, Guerrero alfa, Depredadores adaptables, Salto feroz, Neurocitos (los Neurogaunts no se dan sinapsis entre ellos), Golpea primero, Infiltrador, Sigilo, Operativo solitario, Tentáculos devoradores, Grito de muerte, Espectáculo horrendo y Muerte flotante.
- Queda: *Enjambre alado* (Gargoyles: mover 6" tras disparar) y *Sembrar minas* (Biovores: crear una unidad nueva de Spore Mines), que piden colocar miniaturas fuera de su fase.
- Pruebas nuevas en `tests/swarm48.test.ts`; la de resistencia cuenta las heridas del Escudo de reliquia.

## 0.67 · fase 47, fidelidad a la 11.ª: habilidades de la Legión (#194–#198)
Segunda fase de la revisión contra las hojas de la 11.ª: las habilidades de la Legión que faltaban o hacían otra cosa.
- **Escudo de reliquia (#194):** nueva opción del Captain, en vez del bólter maestro: +1 herida (6). El panel, las barras de vida, el reparto de heridas, la moral y la IA cuentan las heridas de cada miniatura con su equipo.
- **Perspicacia estratégica (#195, Captain):** en tu mando, una doctrina de combate para la unidad del capitán (y la escuadra que acompaña), además de la del ejército; no gasta los usos por partida. Botones junto a los de la doctrina; la IA la elige sola (táctica si está trabada; si no, asalto, o devastadora si el ejército ya está en asalto).
- **Techmarine (#196):** *Bendiciones del Omnissiah* pasa a la fase de movimiento: cura D3 a un vehículo propio a 3" y, hasta tu siguiente movimiento, ese vehículo ignora los modificadores negativos para impactar y herir (antes, solo curaba en el mando). A 3" de un vehículo propio tiene *Operativo solitario*.
- **Librarian (#197):** *Capucha psíquica* (su unidad tiene No hay dolor 4+ contra ataques psíquicos) y *Velo del tiempo* (al avanzar, tirada psíquica: con un 1 queda desmoralizada; el avance pasa a ser 6").
- **Intercessor Squad y Rhino (#198):** *Pilar táctico* (empiezan acciones aunque estén trabados o desmoralizados, y la acción no les impide disparar) y *Humo velado* (el Rhino recibe Cortina de humo aunque ya se haya usado en la fase, por 1 PM más; la ventana sigue abierta para él).
- Ya coincidían: Hora gloriosa, Honor de la compañía, Alzar el estandarte, Botiquín, Guardia de la hoja, Martillo de ira, Disciplina bólter, Ópticas, Capas camaleónicas, Sabiduría de los antiguos, Furia de la Primera, Asalto a todo gas, Destructor y Cúpula de fuerza.
- Queda: la Baliza de teletransporte de los Terminators, la elección de las Ópticas de los Eliminators (marcar a un enemigo) y el Estratega transhumano (no hay señor de la guerra).
- Pruebas nuevas en `tests/legion47.test.ts`.

## 0.66 · fase 46, fidelidad a la 11.ª: perfiles y equipo (#190–#193)
Primera fase de la auditoría contra las hojas de datos de la 11.ª (Wahapedia, diciembre de 2026): a partir de ahora los puntos, perfiles, armas y habilidades son los del juego, sin balance propio. Perfiles, puntos y atributos ya coincidían casi en todo; lo que faltaba era esto:
- **Armas con varios perfiles (#190, 11.ª 04.01.03):** pistolas de plasma (estándar o sobrecarga, Peligrosa), rifle bólter (saturación o fuego concentrado: 1 ataque F6 D2, Pesada), lanzagranadas (fragmentación o perforante F10 D3), cañón de plasma pesado (sobrecarga F10 FP−3 D3), lanzamisiles y ciclón (fragmentación o perforante), golpe mental (concentrado: D3+3 ataques FP−2, Devastadora y Peligrosa) y puño sierra. Cada vez que se elige el arma se ataca con un perfil: en el panel de ataque marcar uno desmarca el otro (de entrada, el primero), y disparar con uno gasta el arma esa fase. En combate se elige solo el mejor contra el objetivo. El panel de la unidad y el Códice muestran todos los perfiles.
- **Habilidades de arma que faltaban (#191):** *Explosiva X* (X dados más por cada 5 miniaturas: el lanzallamas pesado y el ciclón de fragmentación tienen Explosiva 2), *Un solo uso*, *Cazador* (el perfil cazador del puño sierra solo ataca a monstruos y vehículos) y *Letal* que no vale contra monstruos ni vehículos (carabina instigadora).
- **Equipo de las hojas (#192):** misil cazador-asesino (Rhino y Predator), pistola volkite del capitán, sargento intercesor con pistola lanzallamas, espada sierra o arma de energía en vez del rifle, sargento eliminador con carabina instigadora, Dreadnought con lanzamisiles y pies aplastantes, Terminators con ciclón (+10), puños sierra y arma de energía (una arma pesada cada 5), Termagants con lanzaesquirlas, rifle de agujas o telaraña (una cada 10), Carnifexes con escupemuertes, devoradores, garras y dientes y las opciones de la hoja, y Hive Tyrant con un cañón en vez de la espada (nunca dos cañones iguales). Las opciones que se excluyen y los cupos «uno cada N» se respetan en Ejércitos y en las listas al azar.
- **Arreglo (#193):** al atacar a una escuadra con personaje, el daño y las bajas se apuntaban todas a la escuadra; ahora cada unidad las suyas (estadísticas y unidad de la partida).
- Queda para las fases siguientes: el Escudo de reliquia del capitán (+1 H), las habilidades de hoja que faltan o difieren (Honour of the Company, Strategic Acumen, Hammer of Wrath, Teleport Homer, Skulking Horrors, Blistering Assault, Winged Swarm, Seed Spore Mines…) y los nombres de habilidades.
- Pruebas nuevas en `tests/profiles46.test.ts`.

## 0.65 · fase 45, combate arrollador (#189)
- **Quién combate (11.ª, 12.04):** además de las trabadas, las que lo estaban al empezar la fase de combate y las que han cargado este turno (antes, solo las trabadas en ese momento).
- **Combate arrollador (12.06):** si una de esas ya no está trabada (por ejemplo, su enemigo ha caído antes de que golpee), se agrupa hasta 3" hacia un enemigo a 5" o menos y golpea si llega; el registro lo apunta («arrolla hacia…»). Si no hay ninguno a 5", no puede combatir. Como el resto, tiene que combatir si puede: la fase no se cierra hasta entonces. En el panel de la unidad se avisa. La IA lo usa como cualquier otro combate.
- Repasado contra el texto: el disparo a monstruos y vehículos trabados (17.03: −1 para impactar, sin armas explosivas) ya estaba.
- Pruebas nuevas en `tests/overrun45.test.ts`.

## 0.64 · fase 44, Llegada rápida y ajustes de transportes (#187–#188)
- **Llegada rápida (#187),** estratagema básica de la 11.ª (15.07), 1 PM: al acabar el movimiento del rival, desde la ronda 2, una unidad en reserva (no embarcada) llega ya, con las restricciones de siempre (por un borde o, si cae del cielo, a más de 9" de los enemigos). La ofrece la ventana de reacción del fin del movimiento; al elegirla se abre el modo de colocar y la barra «Colocar / Renunciar» (renunciar devuelve el PM). Hasta colocarla la partida espera; luego sigue el turno del rival. En línea la coloca su dueño. La IA difícil la usa si hay buen sitio y la coloca sola (la normal no usa estratagemas).
- **Transportes, como el texto de la 11.ª (#188):** en los desembarcos de combate y de emergencia hay una tirada de peligro por miniatura (antes, una por unidad), todas a la vez; y un desembarco de combate solo puede quedar trabado con las unidades que traban al transporte (antes, con cualquiera).
- *Fuego desde lo alto* (22.05) no se añade: pide estar sobre escenografía de 3" o más y aquí nadie puede subirse a nada tan alto (la colina mide menos de medio).
- Pruebas nuevas en `tests/ingress44.test.ts`; la de reservas de *Caza de presas* responde a las ventanas.

## 0.63 · unidades con el nombre de su hoja de la 11.ª (#186)
- Cada unidad se llama ahora como su hoja equivalente de Warhammer 40.000 (11.ª), con el nombre en inglés de la hoja, como en Wahapedia: Captain, Intercessor Squad, Desolation Squad, Rhino, Predator Destructor, Dreadnought, Terminator Squad, Librarian, Outrider Squad, Eliminator Squad, Bladeguard Veteran Squad, Techmarine, Ancient, Apothecary, Assault Intercessors with Jump Packs; Hive Tyrant, Tyranid Prime, Tyranid Warriors, Hormagaunts, Termagants, Gargoyles, Neurogaunts, Raveners, Carnifexes, Lictor, Screamer-Killer, Haruspex, Biovores y Spore Mines. Se acortan dos: *Tyranid Prime* (con látigo) y *Tyranid Warriors* (con bioarmas a distancia).
- Cambian en todo el juego: Ejércitos, el Códice, los paneles, el registro, los avisos, el tutorial, los retos, las órdenes secundarias y las estratagemas. Las listas guardadas siguen valiendo (se guardan por hoja, no por nombre).
- Las armas, las habilidades, las facciones (Legión Astral, El Enjambre) y los textos siguen siendo propios. En el README, la tabla de ejércitos dice cómo se llamaba antes cada unidad.

## 0.62 · fase 43, Plataforma de tiro (#185)
- **Plataforma de tiro 2 (11.ª, 24.14):** cuando el Transporte Blindado dispara con alguien dentro, hasta 2 de las miniaturas embarcadas le prestan una arma a distancia cada una y el transporte dispara con ellas además de con las suyas, desde el casco (alcance y línea de visión del transporte). Se eligen solas: la mejor arma de cada miniatura y, de ellas, las 2 mejores. En el panel de la unidad salen marcadas «de la plataforma de tiro». La IA las usa igual que el resto de sus armas.
- **Arreglo:** si una misma miniatura llevaba dos armas iguales (aquí, dos prestadas iguales en el mismo casco), al disparar contaban como una sola.
- Pruebas nuevas en `tests/transports42.test.ts`.

## 0.61 · fase 42, transportes y elección de atacante (#180–#184)
- **Quien gana la tirada elige (#180):** al preparar la partida, quien gana la tirada de atacante elige si ataca (despliega después) o defiende (despliega primero), con dos botones en la barra del despliegue. La IA elige atacar. En las misiones asimétricas lo sigue fijando la misión.
- **Transporte Blindado (#181):** nueva unidad de la Legión, con el perfil del Rhino de la 11.ª (M 12", R 9, Sv 3+, 10 H, CO 2, 70 puntos, bólter de asalto y orugas, Muerte explosiva D3) y su propio modelo 3D. Lleva hasta 12 de infantería de la Legión (sin armadura pesada, retrorreactores ni de abordaje). En Ejércitos, «Embarcada en» hace que una escuadra empiece dentro con sus personajes; cada transporte tiene que empezar con alguien dentro (11.ª, 18.01).
- **Embarcar y desembarcar (#182),** como en la sección 18 de la 11.ª: se embarca tras un movimiento normal, de avance o de retirada, con toda la unidad a 3" y si cabe; se desembarca en el movimiento propio, si el transporte no ha avanzado ni se ha retirado: *táctico* (transporte quieto: a 3" y luego mueve), *rápido* (transporte ya movido: a 3", ya no mueve ni carga) o *de combate* (si no cabe sin trabarse: a 6", tirada de peligro, acobardada y sin cargar). Al caer el transporte, *desembarco de emergencia*: a 6" lo más cerca posible, tirada de peligro, acobardados y sin cargar; los que no caben, caen. Dentro no cuentan para objetivos, no se les puede atacar, no son reservas y no se pierden en la ronda 3.
- **Interfaz (#183):** con el transporte seleccionado se ve cuánto lleva y quién, y «Desembarcar» (con el modo) lleva a elegir en la mesa dónde bajan: la zona verde alrededor del casco y, en rojo, donde se trabarían; las miniaturas se colocan alrededor del casco, las más cercanas al clic. Con una escuadra seleccionada tras moverse junto al transporte, «Embarcar».
- **IA (#184):** mueve primero el transporte cargado (sin avanzar) y baja a los de dentro en desembarco rápido hacia el objetivo más cercano. Las listas al azar de la Legión llevan a veces un transporte con una escuadra dentro.
- **Equilibrio:** he rehecho el simulador (el anterior se perdió) y sale distinto del de antes, así que las cifras no se comparan con las de la 0.59: con 150 partidas, la 0.61 da Enjambre 63 % – Legión 36 % (1 % empates), igual que la 0.60 con el mismo simulador (61 %–38 %): los transportes no lo mueven. Toca ajustarlo en una fase propia.
- Pruebas nuevas en `tests/transports42.test.ts` y en `tests/deploy41.test.ts`.

## 0.60 · fase 41, despliegue alterno (#176–#179)
- **Atacante y defensor (#176):** al preparar la partida se tira 1D6 por bando (los empates se repiten) y quien gana ataca (simplificado: en la 11.ª quien gana elige). En las misiones asimétricas lo sigue fijando la misión. El panel de la misión dice quién ataca y quién defiende.
- **Despliegue alterno (#177):** como en el paso 8 de la 11.ª, se coloca una unidad cada vez (con su líder unido), empezando el defensor; quien se queda sin unidades deja seguir al otro, y las reservas no se colocan. Hasta que estén todas, «Empezar partida» no avanza. El registro apunta cada unidad desplegada.
- **Interfaz (#178):** la barra del despliegue dice a quién le toca y cuántas quedan; «Confirmar la unidad seleccionada» da por colocada la que acabas de mover, y «Dejar el resto como están» confirma las tuyas donde están, una en cada turno tuyo. Solo se puede mover la unidad que vas a colocar, en tu turno. En línea, cada uno confirma las suyas en su turno (probado con dos pestañas: 16 unidades, ningún intento fuera de turno aceptado, mesas iguales).
- **IA (#179):** coloca una unidad cada vez que le toca, siguiendo su plan de despliegue a cubierto, con una pausa para verlo.
- **Arreglo:** la barra de la hiperadaptación mostraba «Esa unidad la lleva la IA» en cada repintado cuando la IA llevaba el Enjambre.
- Las partidas de prueba, los tutoriales y los retos siguen desplegando a la vez, como antes.
- Pruebas nuevas en `tests/deploy41.test.ts`.

## 0.59.2 · arreglos de interfaz: paneles que se pisaban y avisos demasiado rápidos (#175)
- **Avisos en cola:** antes había un solo aviso y el siguiente lo pisaba (la IA ponía uno cada segundo y no daba tiempo a leerlos). Ahora se apilan hasta 3, cada uno dura según su largo (de 2,6 a 7 s) y entran y salen con una transición; un aviso repetido solo alarga el que ya está.
- **El informe del ataque no se corta:** cualquier orden que llegaba mientras se veía un ataque (una reacción, la tirada de carga justo después del fuego defensivo, un clic) lo saltaba al final de golpe. Ahora sigue hasta acabar, los ataques nuevos esperan su turno («Después: 1 ataque más») y la tirada de carga sale en la bandeja al terminar. Solo deshacer, rehacer o cargar una mesa lo resuelven al instante.
- **Mientras ruedan los dados**, el informe dice qué se tira («Impactar (3+): tirando 24 dados…»), y la pausa entre pasos sube de 0,9 a 1,3 s. Encima del ataque en curso quedan solo los dos anteriores.
- **Nada se pisa arriba:** repetición, desafío, informe del ataque y avisos van en una columna, uno debajo de otro (antes salían todos en el mismo sitio).
- **Encima del panel del turno:** el panel del ataque y el resumen del turno rival se colocan según el alto real del panel del turno (antes, a una altura fija que lo tapaba cuando crecía).
- **Con la interfaz ampliada** (Ajustes · tamaño), el panel de la misión, la hoja de la unidad y el registro ya no se salen por abajo; el título del panel de la misión ya no se corta.

## 0.59.1 · arreglo: el combate no se cierra antes de que el rival devuelva los golpes (#174)
- En la fase de combate, el jugador activo podía pulsar «Siguiente fase» con unidades del rival aún trabadas y sin combatir, y se quedaban sin golpear (en línea y en partidas a dos en la misma pantalla; contra la IA no pasaba porque la IA acababa sus combates antes). Ahora, como en la 11.ª, la fase no acaba hasta que hayan combatido todas las unidades que pueden de los dos bandos: el motor rechaza el paso de fase y el botón explica qué unidades faltan y a quién le toca elegir.
- En línea, cuando te toca golpear en el combate del turno rival sale un aviso.
- Pruebas nuevas en `tests/fightEnd.test.ts`.

## 0.59 · fase 40, la IA despliega a cubierto (#171–#173)
- **Despliegue a cubierto (#171):** en la 11.ª se despliega antes de saber quién empieza, así que cada unidad de la IA busca en su zona dónde no la vea la zona rival (líneas de visión contra la escenografía, la cobertura cuenta la mitad): las de choque, lo más adelante posible (el Lictor, en toda su franja de infiltración); las pesadas, atrás; las de disparo, tapadas sin alejarse de la línea. Ya no se solapan entre ellas.
- **Arreglo (#172):** una línea del despliegue había quedado dentro de un comentario y las unidades de disparo nunca se ponían en las ruinas de su zona.
- **Equilibrio (#173):** 150 partidas IA contra IA con disposiciones: Legión 52 % – Enjambre 48 % (antes 58–42); quien empieza gana el 62 % (antes 66 %). El primer turno sigue pesando: quien juega primero hace casi el doble de bajas en su turno 1 que el rival en el suyo.
- Pruebas nuevas en `tests/deploy40.test.ts`.

## 0.58.1 · arreglos: arranque con una partida guardada antigua y juego en línea entre versiones (#169, #170)
- **El juego no cargaba (#169):** al abrirlo se rehacía la partida a medias guardada en el navegador con las órdenes de una versión anterior; con las reglas nuevas podían fallar y el juego se quedaba sin cargar (los botones no respondían; en incógnito sí funcionaba). Ahora cada partida guardada lleva la versión del juego: si es de otra versión, o falla al rehacerse, se aparta a *Mesas guardadas* («Partida a medias (v0.xx)»), se empieza con la mesa limpia y un aviso lo explica. Las mesas guardadas de otra versión se pueden abrir, con un aviso de que pueden no quedar igual; si no se pueden rehacer, se queda la mesa de antes.
- **En línea (#170):** al conectar se comprueba que los dos tenéis la misma versión del juego; si no, los dos veis qué versión tiene cada uno, en lugar de unas mesas que no coinciden y se resincronizan sin parar. Protocolo 2: una versión anterior a esta también avisa de la diferencia.
- Comprobado con dos pestañas: una partida entera en línea IA contra IA, con las ventanas de reacción, acaba igual en los dos lados y sin resincronizar.
- La versión sale de `package.json` al compilar.

## 0.58 · fase 39, primer turno por tirada y mejoras en las listas al azar (#166–#168)
- **Primer turno (#166):** como en la 11.ª, al acabar el despliegue cada bando tira 1D6 (los empates se repiten) y quien gana juega el primer turno de todas las rondas. Hasta ahora empezaba siempre la Legión. La partida acaba tras el 5.º turno del que juega segundo, y lo que dependía del orden (puntuar al acabar la ronda, la cúpula, las reservas que no llegan, los retos de ronda) sigue al jugador que empieza. En los tutoriales y los retos empieza la Legión, como antes.
- **Listas al azar con mejoras (#167):** cada personaje lleva, con un 60 %, una mejora que pueda llevar y quepa en los puntos. La IA las usa en sus partidas.
- **Equilibrio (#168):** 150 partidas IA contra IA con disposiciones, tirada y mejoras: Legión 58 % – Enjambre 42 % (antes 67–33). Quien empieza gana el 66 % de las partidas: la Legión, el 75 % cuando empieza; el Enjambre, el 58 %.
- Reglas leídas en Wahapedia (Mission Deck 2026-27, paso 10: *Determine First Turn*).
- Pruebas nuevas en `tests/firstTurn39.test.ts`.

## 0.57 · fase 38, reacciones al ser elegido como objetivo (#162–#165)
- **Ventana «al ser elegido como objetivo» (#162):** cuando el rival dispara o combate contra una unidad tuya, la partida se para antes de tirar y el cuadro dice quién va a atacar a quién. Se pregunta una vez por atacante y objetivo en cada fase; si no hay PM ni estratagemas posibles, no se abre. La IA también la usa, según las bajas que espera.
- **Estratagemas de la Legión (#163):**
  - *Blindaje del desprecio* (1 PM, disparo o combate del rival): cada ataque contra la unidad empeora su FP en 1.
  - *Muerte digna* (1 PM, combate): las miniaturas que caen siguen en pie con 4+ y se retiran después de combatir.
  - *Tácticas de respuesta* (1 PM, al acabar el movimiento rival): infantería no trabada a 8" o menos de la unidad que ha movido se aparta hasta D6" en línea recta, recortando si no cabe.
- **Estratagemas del Enjambre (#164):**
  - *Regeneración rápida* (1 PM, disparo o combate del rival): No hay dolor 6+, o 5+ en sinapsis.
  - *Frenesí mortal* (2 PM, combate): las que caen siguen en pie con 4+ y golpean después del atacante.
- **Motor e IA (#165):** miniaturas «condenadas» que siguen en el tablero hasta su turno de golpear; No hay dolor por fase; la IA resuelve las ventanas en mitad de sus disparos y combates, y en local espera a que el humano decida. Una unidad unida se aparta entera, sin pisar miniaturas propias.
- Reglas leídas en Wahapedia (Gladius Task Force e Invasion Fleet, con la errata de *Blindaje del desprecio*).
- Equilibrio con disposiciones (150 partidas IA contra IA): Legión 67 % – Enjambre 33 % (sin cambio).
- Pruebas nuevas en `tests/reactions38.test.ts`.

## 0.56 · fase 37, destacamentos de la 11.ª: Gladius y Flota de invasión (#158–#161)
- **Reglas de destacamento (#158):**
  - Legión, *Fuerza de tarea Gladius* (Disciplina del Códice): en su mando elige una doctrina de combate (devastadora, táctica o de asalto), cada una una vez por partida y una de ellas dos veces. Barra arriba en su mando; la IA sigue su orden.
  - Enjambre, *Flota de invasión* (Hiperadaptaciones): en la ronda 1 elige *Instintos de enjambre* (Sostenida 1 contra infantería y enjambres), *Hiperagresión* (Letal contra monstruos y vehículos) o *Depredadores de la colmena* (Precisión con críticos contra unidades con personaje). La IA elige según el ejército rival.
- **Estratagemas de destacamento (#159)**, en lugar de las provisionales (Fuego sostenido, Avance táctico, Frenesí, Hambre voraz, Oleada sin fin):
  - Legión: *Poder de los ángeles* (Lanza: +1 para herir en combate si ha cargado), *Estrategia adaptativa* (doctrina propia para una unidad hasta su siguiente mando), *Tormenta de devastación* (Ignora cobertura).
  - Enjambre: *Oleada adrenal* (2 PM: críticos con 5+ en combate), *Arrollar* (consolida hasta 6"), *Imperativo depredador* (otra hiperadaptación para una unidad), *Enjambre sin fin* (D3+3 miniaturas de vuelta a Garras Menores, Escupidores o Gárgolas).
  - Las de «hasta dos unidades en sinapsis» se aplican a la elegida y a la más cercana en sinapsis.
  - Las que dan a elegir (doctrina, hiperadaptación) tienen un botón por opción.
- **Mejoras (#160):** se eligen en Ejércitos para cada personaje (cada una una vez, suman puntos).
  - Legión: *Estandarte del Emperador ascendente* (Portaestandarte: +1 CO, +1 al Liderazgo, No hay dolor 5+ y una vez +1 A en combate), *Laureles del triunfo* (+1 F y +1 FP en combate; +2 con la Doctrina de asalto), *Adepto del Códice* (Capitán: Doctrina táctica además) y *Armadura artesanal* (2+ y No hay dolor 5+).
  - Enjambre: *Astucia alienígena* (3 unidades más en reserva aunque se pase del límite), *Perfectamente adaptado* (repite un fallo al impactar por turno), *Enlace sináptico* (sinapsis a 9") y *Biología adaptativa* (No hay dolor 5+; 4+ en cuanto empieza un turno herido).
- **Motor (#161):** No hay dolor por miniatura, críticos con 5+, Precisión con críticos y una repetición al impactar.
- Reglas leídas en Wahapedia, páginas de facción (Gladius Task Force e Invasion Fleet).
- Fuera de esta fase: las estratagemas que se usan cuando el rival elige objetivo (*Blindaje del desprecio*, *Muerte digna*, *Regeneración rápida*, *Frenesí mortal*) y *Tácticas de respuesta*, que piden una ventana nueva; llegan en la fase 38. *Astucia alienígena* no deja volver a desplegar, solo lo de la reserva.
- Equilibrio con disposiciones (150 partidas IA contra IA): Legión 67 % – Enjambre 33 % (antes 71–27).
- Pruebas nuevas en `tests/detachments37.test.ts`.

## 0.55 · fase 36, unidades unidas como una sola (#155–#157)
- **Un solo objetivo (#155):** una escuadra con su líder y su apoyo es una unidad a todos los efectos: se le dispara, se le carga y se combate contra ella entera, y en las listas sale como «Escuadra + Capitán». Hacer clic en el personaje apunta a la unidad entera.
- **Ataques a una unidad unida (#156):**
  - La Resistencia es la más alta de la escolta (sin escolta, la de los personajes).
  - Las heridas van primero a las miniaturas que no son personaje (las ya heridas antes) y luego a los personajes; con **Precisión**, a los personajes primero. Desaparece el «protegido por su escuadra».
  - Cada miniatura salva con su salvación y su invulnerable, y recibe el daño según sus heridas. Las heridas mortales siguen el mismo orden.
- **Moral, fuerza y bajas (#157):**
  - El chequeo de moral usa el mejor liderazgo de la unidad y, si falla, la desmoraliza entera.
  - La fuerza inicial cuenta a todos los que empezaron juntos: un capitán que se queda sin su escuadra ya está bajo la mitad.
  - La unidad cuenta como destruida (misiones primarias, órdenes secundarias, Castigo, Consagrar…) cuando cae su última miniatura, y una sola vez.
  - En combate golpea entera (cada parte con sus armas) y quedan todas como ya combatidas.
- Tutorial (lección 3) al día: la Mente forma una unidad con sus Garras y el Rifle de precisión hiere primero a la Mente.
- Reglas leídas en Wahapedia, reglas básicas (sección 19 y 01.02.01). La sección 19.01.01 (qué pasa al caer la escolta) no se ha podido leer: el personaje sigue como unidad aparte, como antes.
- Equilibrio con disposiciones (150 partidas IA contra IA): Legión 71 % – Enjambre 27 %, igual que en la 0.54.
- Pruebas nuevas en `tests/attached36.test.ts`.

## 0.54 · fase 35, acciones y las 25 misiones primarias de la 11.ª (#152–#154)
- **Acciones (#152):** como en la sección 16 de la 11.ª. Las empieza en la fase de disparo una unidad en la mesa, no desmoralizada, con CO, no trabada, que no haya avanzado ni se haya retirado y que no haya empezado otra acción este turno. Hasta acabar el turno no dispara ni carga (ni recibe Fuego sostenido, Avance táctico, Hambre voraz o Repetición de mando); si mueve o cae, no la completa. Cada misión dice si se completa al momento o al acabar tu turno (casi siempre, si la unidad controla el objetivo). Botones en la ficha de la unidad; la IA las usa cuando valen más que sus disparos.
- **Marcadores de operación (#153):** fichas hexagonales del color de su bando con un símbolo (trampa, señuelo, triangulado, localizar, información, enlace). Solo se quitan como dice la carta (Barrido de sensores, Vigilar al enemigo). El panel de la misión los cuenta.
- **Las tres disposiciones que faltaban y sus 15 primarias (#154):**
  - *Disrupción*: Trampa mortal, Acción dilatoria, Superar al enemigo, Humo y espejos, Localizar y negar.
  - *Reconocimiento*: Barrido de reconocimiento, Triangulación, Vigilar al enemigo, Reunir información, Buscar y rastrear.
  - *Objetivos prioritarios*: Asegurar el activo, Enlace vital, Extraer la reliquia, Operación de vanguardia, Sabotaje.
  - Ya se puede elegir cualquiera de las cinco disposiciones; hay 25 primarias.
- Áreas de escenografía para las misiones: ruinas, cráteres, bosques y colinas (no los contenedores, el búnker ni las barricadas). Si un objetivo no está en un área, para las trampas cuenta como su propia área.
- Decisiones nuestras donde las reglas dejan elegir al jugador: los marcadores de Localizar y negar van a las 5 áreas más cercanas a tu zona, y el Barrido de sensores quita el marcador que peor te viene.
- Equilibrio con las cinco disposiciones al azar (150 partidas IA contra IA): Legión 70 % – Enjambre 28 % (2 % empates). Las primarias van de unos 16 PV (Operación de vanguardia) a 45 (Vigilar al enemigo).
- Pruebas nuevas en `tests/operations.test.ts`.

## 0.53 · fase 34, control de objetivos y misiones primarias de la 11.ª (#149–#151)
- **Control al acabar cada fase y cada turno (#149):** lo primero al acabar cada fase es decidir quién controla cada objetivo, el que sume más CO a 3" (con empate, nadie), y no cambia hasta la siguiente comprobación. Al empezar la batalla no es de nadie. Un objetivo asegurado sigue siendo de quien lo aseguró, aunque no quede nadie, hasta que el rival sume más al acabar una fase. Los marcadores y el panel enseñan ese control; los números del panel, el CO de este momento.
- **Disposición de fuerzas (#150):** nueva misión por defecto, *Disposición de fuerzas (11.ª)*. Cada bando elige disposición en Ejércitos o en la partida rápida (o al azar); en su carta, la disposición del rival le da su primaria. Objetivos: uno de casa en cada zona, dos de expansión y uno central (dos, a 6" del centro, con un 6). Por ahora *Tomar y mantener* y *Purgar al enemigo*; *Sabotaje*, *Reconocimiento* y *Objetivos prioritarios* necesitan acciones y marcadores de operación y llegarán en la siguiente fase.
- **Diez misiones primarias (#151):** *Dominio del campo*, *Objeto inamovible*, *Adquisición decidida*, *Purgar y asegurar*, *Dominio ineludible*, *Fuerza imparable*, *Picadora de carne*, *Castigo* (condena hasta 3 unidades al empezar tu turno), *Consagrar* (las unidades que destruyen otra consagran objetivos) e *Ira del destructor*. Puntúan al acabar tu mando desde la ronda 2 (en la 5, al acabar el turno), al acabar tu turno y al acabar la batalla, con topes de 45 PV y 15 por ronda. El panel enseña la primaria de cada bando, sus PV, las unidades condenadas y los objetivos consagrados.
- Quien tenía ajustes guardados pasa a la misión de la 11.ª; las misiones clásicas siguen en la lista.
- Reglas leídas en Wahapedia: reglas básicas (sección 14) y mazo de misiones 2026-27. El orden de los símbolos en cada carta se ha deducido del orden del texto.
- Equilibrio con disposiciones (120 partidas IA contra IA): Legión 69 % – Enjambre 29 % (2 empates).
- Pruebas nuevas en `tests/primaries.test.ts`.

## 0.52.1 · llegadas al detalle y vida a la vista (#147–#148)
- **Colocar la llegada al detalle (#147):** tras llegar desde la reserva (con Despliegue profundo, Túneles o por un borde), hasta acabar esa fase de movimiento se pueden arrastrar sus miniaturas una a una a donde quieras. Cada una tiene que seguir cumpliendo las condiciones de llegada; si no, va al sitio válido más cercano o vuelve. La ficha lo recuerda y ya no deja declarar otro movimiento para la unidad recién llegada.
- **Vida de las miniaturas dañadas (#148):** encima de cada miniatura que ha perdido heridas flota una barra con las que le quedan («3/8»), un tramo por herida, en verde, ámbar o rojo. Se apaga en Ajustes. Los iconos de estado suben un poco para no taparla.

## 0.52 · fase 33, reservas, vuelo y oleadas de la 11.ª (#143–#146)
- **Reservas estratégicas (#143):** cualquier unidad puede empezar en reserva (hasta la mitad de los puntos); los personajes van con la escuadra a la que se unen y llegan con ella.
  - Desde la ronda 2 llegan **por un borde**: enteras a 6" o menos de él, a más de 8" de los enemigos y, hasta la ronda 3, fuera de la zona de despliegue rival. Las filas se colocan pegadas al borde.
  - Con **Despliegue profundo** o **Túneles** en todas sus miniaturas siguen llegando a cualquier punto a más de 8".
  - Si una llegada no vale, el aviso dice por qué. La IA elige también puntos del borde.
- **Atravesar miniaturas (#144):** se pasa a través de las propias, no de las enemigas: la miniatura se para delante. Los monstruos y vehículos que mueven o avanzan pasan a través de la infantería enemiga (no de otros monstruos o vehículos), y la huida desesperada, a través de todo.
- **Vuelo (#145):** las unidades con Vuelo eligen si **surcan los cielos** al mover, avanzar o retirarse: 2" menos, pero por encima de cualquier miniatura y de la escenografía sólida. Botones *Volar*, *Avanzar volando* y *Retirarse volando*; la IA vuela cuando le compensa.
- **Movimiento de oleada (#146):** el motor ya sabe hacerlo (contra el enemigo más cercano, una vez por fase, nunca trabada ni desmoralizada), pero todavía ninguna regla lo da: llegará con las estratagemas de destacamento.
- Reglas leídas de las reglas básicas de la 11.ª en Wahapedia (secciones 03, 13, 17, 20 y 21).
- Equilibrio (120 partidas IA contra IA, 1.000 puntos al azar): Legión 62 % – Enjambre 38 % (antes 69–31). Ya no se cruza entre las filas enemigas y el Enjambre aprovecha mejor sus monstruos.
- Pruebas nuevas en `tests/move33.test.ts`.

## 0.51 · fase 32, estratagemas básicas de la 11.ª (#140–#142)
- **Estratagemas básicas (#140):** *Repetición de mando* (repite una carga fallida), *Desafío épico* (los ataques de combate de una unidad con personaje ganan Precisión), *Valor demente* (supera un chequeo de moral; una vez por partida), *Explosivos* (6D6 a 4+, heridas mortales, a 8"), *Impacto aplastante* (monstruos y vehículos que han cargado) y *Contraofensiva* (2 PM: tu unidad combate justo después de una enemiga).
  - Cada estratagema se usa **una vez por fase** por jugador, cada unidad recibe **una por fase** y las unidades desmoralizadas no reciben ninguna (salvo *Valor demente*).
  - Desaparecen *Puntería*, *Furia* y *Reagrupar*. Las estratagemas de bando (*Fuego sostenido*, *Avance táctico*, *Frenesí*, *Hambre voraz*, *Oleada sin fin*) siguen de forma provisional hasta las de destacamento.
- **Ventanas de reacción en el turno del rival (#141):**
  - Al acabar su **movimiento**: *Fuego defensivo* contra una unidad visible a 24" (solo impacta con 6). Ya no se hace al declarar la carga.
  - Al empezar su **disparo**: *Cortina de humo* (Tanque, Andador y Francotiradores quedan en cobertura).
  - Al acabar su **carga**: *Intervención heroica*, una unidad a 12" o menos carga contra una que acaba de cargar.
  - La partida espera a que el otro jugador decida. *Siguiente fase* equivale a no reaccionar.
- **IA, red e interfaz (#142):** la IA elige sus reacciones; el diálogo pone primero la opción con más daño esperado; en línea solo decide el jugador de la ventana. Tutorial y ayuda al día.
- Equilibrio (120 partidas IA contra IA, 1.000 puntos al azar): Legión 69 % – Enjambre 31 %, casi igual que en la 0.50.
- Pruebas nuevas en `tests/strats11.test.ts`; `tests/reactions.test.ts` reescrito para las ventanas.

## 0.50 · fase 31, reglas básicas de la 11.ª I (#137–#139)
- **Distancias y moral (#137):**
  - Se está **trabado a 2"** (antes 1"). La carga basta con quedar a 2" y golpean todas las miniaturas trabadas (ya no hay «segunda fila»).
  - **Coherencia:** cada miniatura a 2" de otra de su unidad y a 9" o menos de todas (ya no hacen falta dos vecinas).
  - **Paso de moral:** en el mando chequean las unidades a la mitad o menos (antes, por debajo) **y las desmoralizadas**, que siguen así hasta superar un chequeo. Una escuadra con sus personajes chequea una sola vez, con el mejor Liderazgo.
  - **Huida desesperada:** retirarse estando desmoralizada cuesta una tirada de peligro por miniatura.
- **Visibilidad y disparo (#138):**
  - **Oculto:** la infantería dentro de escenografía ligera o densa que no ha disparado este turno ni el anterior solo la ven los enemigos a 15" (12" si está cuerpo a tierra en escenografía densa; 3" menos con las capas camaleónicas de los Francotiradores).
  - Las áreas de escenografía ligera o densa, **también barricadas y bosques**, tapan la visión salvo a quien está dentro. La escenografía expuesta (cráter, colina) solo da cobertura a la infantería que está dentro. La colina ya no da +1 (no llega a 3" de altura).
  - *Pesada* exige no haber movido más de 3". *Indirecto*, sin visión: el objetivo cuenta en cobertura, no se repite y fallan los 1–5 sin modificar (1–3 si no se ha movido y otra unidad propia ve al objetivo).
  - Se puede disparar a **monstruos y vehículos trabados** con tus tropas (−1). Los monstruos y vehículos trabados disparan a quien quieran (−1, salvo corto alcance a quien los traba). Las armas explosivas no disparan a unidades trabadas.
  - *Precisión* ya no suma +1 para herir. Los impactos del disparo con 6 no son críticos.
- **Combate (#139):**
  - Los dos jugadores **se alternan** eligiendo la unidad que combate, empezando el activo. Primero van las que golpean primero (han cargado o tienen la habilidad).
  - Al **consolidar** se va hacia un enemigo a 3" (que queda trabado y podrá combatir) o, si no hay, hacia un objetivo cercano.
- Equilibrio (160 partidas IA contra IA, 1.000 puntos al azar): Legión 68 % – Enjambre 32 % (antes 79–21). Ahora la escenografía tapa más y la infantería oculta aguanta, así que el Enjambre llega mejor al combate.
- Pruebas nuevas en `tests/core11.test.ts`.

## 0.49 · fase 30, reglas y puntos de la 11.ª edición (#133–#136)
- **Las 28 hojas, con los números de la 11.ª (#134):** cada unidad tiene ahora los atributos, armas, equipo y puntos de su hoja equivalente de la 11.ª edición de Warhammer 40.000 (exportación de datos de Wahapedia del 23-11-2026). Los nombres siguen siendo los de *Mesa de Guerra* y las habilidades están redactadas con palabras propias. La tabla de equivalencias está en el README.
  - Cambian de tamaño: Francotiradores (3), Acechadores (5), Biomorteros (1–3), Aguijones (11 o 22) y Reventadores (3 o 6).
  - Algunas unidades cambian de papel para encajar con su equivalente: la **Mente del Enjambre** es un guerrero alfa que da Sostenida 1 a su escuadra; la **Bestia Guardiana** grita con bioplasma; los **Reventadores** son minas flotantes; los **Aguijones** propagan la sinapsis.
  - El poder psíquico de 2D6 desaparece: el Psíquico dispara *Golpe mental* (arma psíquica) y levanta la *Cúpula de fuerza*.
- **Motor de 11.ª (#133):**
  - Tiradas D3+3, D6+1, 2D6…
  - La **cobertura** ya no mejora la salvación: empeora en 1 la HP del que dispara.
  - **Corto alcance:** la infantería dispara o sus pistolas o sus demás armas (los vehículos y monstruos, todas).
  - Habilidades de arma nuevas: *Gemela*, *Fusión X*, *Peligrosa*, *Ataques extra*, *Anti-X Y+*, *Ignora cobertura* y *Psíquica*. En combate cada miniatura usa su mejor arma más las de Ataques extra.
- **Habilidades y reglas de ejército (#135):**
  - Habilidades de ficha nuevas: Hora gloriosa, Destructor, Guardia de la hoja, Honor de la compañía, Alzar el estandarte (objetivos asegurados), Botiquín (D3+1 heridas), Disciplina bólter, Sabiduría de los antiguos, Furia de la Primera, Cúpula de fuerza, Asalto a todo gas, Embate, Voluntad de la colmena (estratagemas 1 PM más baratas), Neurocitos, Operativo solitario, Tentáculos devoradores, Grito de muerte, Espectáculo horrendo, Muerte flotante, Depredadores adaptables y Guerrero alfa.
  - Vehículos y monstruos pueden estar *Dañados* (−1 para impactar) y estallar al caer (*Muerte explosiva*).
  - Desaparecen las habilidades que no tienen equivalente: Al mando, Blindado, Turbo, Aterrador, Escudo vivo, Devorar, Estallido y Voluntad (+1 en combate).
  - **Sinapsis** a 6": moral con 3D6 y +1 a la Fuerza en combate.
  - Reglas de ejército: **doctrinas de combate** de la Legión (Gladius), **instintos de enjambre** (Sostenida 1 contra infantería) y la **Sombra en la disformidad** del Enjambre. La ficha de cada unidad muestra las que tiene activas.
- **Listas de 1.000 puntos (#136):**
  - *Incursión* (1.000 puntos) es el tamaño por defecto; *Escaramuza* (500) sigue disponible.
  - Como mucho 2 unidades con el mismo nombre (4 de línea de batalla); algunas cuestan más a partir de la 3.ª igual. Se acaba el límite de unidades grandes.
  - Una escuadra puede llevar un líder y un personaje de apoyo (Médico, Portaestandarte), que despliegan detrás de ella.
  - Despliegue profundo a más de 8".
  - Listas al azar, de prueba, desafíos, tutorial, ayuda y Códice actualizados.
- **Equilibrio:** en 200 partidas IA contra IA con listas al azar de 1.000 puntos, la Legión gana el 79 % (el Enjambre necesita unos 1.200 puntos para igualar). Con los números de la 11.ª tal cual, la IA saca más partido de la Legión. Los puntos no se han tocado: hacen falta más cambios para igualarlo.

## 0.48 · fase 29, miniaturas mejoradas (#130–#132)
- **Acabado (#130):** las miniaturas llevan un sombreado horneado: más oscuras abajo, entre las piernas y bajo el cuerpo, y más claras arriba, como una miniatura pintada. Cada pieza tiene una leve variación de tono para que el color plano no parezca plástico. La escenografía recibe el mismo sombreado, más suave. Las peanas tienen ahora un bisel en el borde, manchas de hierba, piedrecitas y un par de matas.
- **Legión (#131):** casco redondeado con frontal de rejilla, dos lentes que brillan y tomas de aire a los lados. Brazos y piernas son ahora redondeados, con codos. Rodilleras en cúpula, cartucheras en el cinturón y un sello de pureza (lacre y pergamino) en sargentos y capitanes. El Ingeniero va de rojo entero.
- **Enjambre (#132):**
  - Rehecho el cuerpo de todas sus criaturas: patas y brazos cónicos en vez de cajas, muslos y hombros acorazados, abdomen y tórax redondeados, placas de quitina en cúpula que se solapan a lo largo del lomo, costillas en el vientre y una cola que se estrecha.
  - Cráneo acorazado y alargado con morro, cuernos, colmillos y ojos que brillan; dedos con garras y espolón.
  - Escupidores y cañones bio con forma orgánica y anillos de quitina. Los monstruos (Tirano, Carnífice, Acechadores, Bestia Guardiana, Devorador) tienen miembros más recios y placas más grandes.
  - La Mente del Enjambre tiene un cerebro luminoso con pliegues sobre un cuenco de quitina y venas que bajan al cuerpo. La Bestia Guardiana lleva un gran caparazón en cúpula con la cresta luminosa a lo largo del lomo, y las alas de las Gárgolas nacen de los hombros.
- Coste: unos 1.600–2.400 triángulos por miniatura de infantería (antes 700–950). Con 130 miniaturas en mesa sigue siendo poco para cualquier tarjeta gráfica; el ajuste de gráficos *Rápidos* sigue disponible.
- Herramienta para revisar las miniaturas de cerca: `tools/gallery/gal.ts` (galería con una celda por modelo).

## 0.47 · fase 28, atacar más fácil (#126–#129)
- **Panel de ataque (#127):** al elegir un enemigo con tu unidad seleccionada (clic en él, en su etiqueta o en la lista de la ficha) se abre un panel encima de la barra de turno.
  - **Disparo:** una fila por arma con las miniaturas que disparan, los ataques, la tirada para **impactar**, **herir** y **salvar**, y las **bajas esperadas** (y heridas, si el objetivo tiene varias). Debajo, los modificadores que se aplican, con su motivo: colina, Sigilo, Pesada, cobertura, noche, Escudo vivo, al mando, Precisión…
  - Las armas se desmarcan para repartir el fuego. **Disparar** tira todas las marcadas de una vez y para si el objetivo cae; es una sola orden, así que se deshace de una vez. Antes había que disparar arma a arma desde una lista de botones.
  - Abajo, el total de bajas y la **probabilidad de destruir la unidad**.
  - Las estratagemas de la fase (Puntería, Fuego sostenido, Furia, Frenesí) se activan desde el panel y las cifras se recalculan al momento. Granadas y poderes psíquicos aparecen en «También».
  - Las cifras salen de simular el ataque varios cientos de veces con exactamente los mismos modificadores que tendrá al tirarlo, no de una estimación aparte.
- **Combate y carga (#128):** el mismo panel. *Combatir* enseña los golpes de cada arma tras agruparse, con sus tiradas y bajas esperadas. *Cargar* da la distancia, la tirada necesaria, la **probabilidad** de llegar (y con Ímpetu u Hambre voraz, que se activan ahí mismo) y el fuego defensivo esperado si el rival tiene PM. En la fase de combate, una tira bajo el turno muestra **el orden de combate**: quién combate primero (★, porque cargó o tiene Contraataque), quién queda y quién ya combatió; clic en una unidad la elige y abre su panel.
- **Etiquetas sobre los objetivos (#129):** con una unidad tuya elegida, encima de cada enemigo al que puede atacar sale una etiqueta con las bajas esperadas (disparo, combate) o «7+ · 58 %» (carga). Clic en ella abre el panel. Se apagan con *Consejos al pasar el ratón* en Ajustes.
- **Mesa despejada (#126):** en las partidas con reglas, el panel de ayuda y el de dados empiezan recogidos. Los botones **Ayuda** (o F1) y **Dados** de la barra de arriba los muestran u ocultan, y se recuerda lo elegido. Lo que apenas se usa durante una batalla (Mesa libre/Modo reglas, Ejércitos, Mesas, En línea, Escenografía, Nueva mesa) pasa al menú **Más ▾**.
- La ficha de la unidad lista ahora los objetivos con sus bajas esperadas en vez de un botón por arma y objetivo. La ayuda y el tutorial explican el panel nuevo.

## 0.46 · fase 27, más tácticas (#123–#125)
- **Estratagemas de bando (#123), 1 PM cada una:**
  - Legión: *Fuego sostenido* (disparo; las armas a distancia de una unidad ganan Sostenida 1) y *Avance táctico* (movimiento; la unidad puede disparar aunque avance, como si todo fuera de Asalto).
  - Enjambre: *Frenesí* (combate; +1 ataque por miniatura) y *Hambre voraz* (carga; +2 a la tirada).
  - Salen en la ficha de la unidad como las demás. La IA usa Fuego sostenido en su mejor tirador, Hambre voraz en cargas de 8" o más y Frenesí en unidades de 8 miniaturas o más.
- **Mente del Enjambre: Voluntad de la colmena (#124).** Aura nueva: tus unidades a 6" o menos suman +1 para impactar en combate. Las listas con Mente ya rinden como las de Tirano (antes −12 puntos), así que vuelve a 55 pts.
- **Colinas (#125):** escenografía nueva de 9 × 7, una loma baja con meseta. Las miniaturas que se ponen encima suben a ella. No tapa la vista ni da cobertura, pero si la mayoría de la unidad que dispara está en alto y el objetivo no, suma +1 para impactar; como el máximo sigue siendo +1, no se suma a Pesada. Aparecen en los mapas al azar y de llanura, y en el editor de escenografía. La IA valora más las posiciones en alto para sus tiradores.
- Equilibrio con listas, mapas y misiones al azar (800 partidas): Legión 49 % – Enjambre 50 %.

## 0.45 · fase 26, cuatro tropas más III (#119–#122)
- **Guardia de Honor (#119, Legión, 3: 110, 6: 220):** veteranos con escudo de energía (Sv2+, invulnerable 4+, 3 H) y Hacha de energía (A3, 3+, F6, FP−2, D2). *Contraataque*: combaten primero, como si hubieran cargado, aunque sean los cargados.
- **Ingeniero de Combate (#120, Legión, personaje, 65 pts):** de rojo, con un servobrazo sobre el hombro (A2, F8, FP−2, D3). *Reparar*: al empezar tu mando cura D3 heridas a un Andador o Tanque propio a 3" o menos.
- **Aguijones (#121, Enjambre, 10: 60, 20: 120):** criaturas con cola de aguijón. Su arma tiene la habilidad nueva *Veneno*: hiere a 4+ como mucho, aunque la Resistencia del objetivo sea mayor; buena contra Tanques y Andadores.
- **Acechador Oculto (#122, Enjambre, 90 pts):** monstruo esbelto de piel mimética, con Ganchos de carne (12", Pistola) y Garras de acechador (A6, 2+, F7). *Infiltrador* y *Sigilo*: los disparos contra él restan 1 para impactar.
- Miniaturas, Códice con trasfondo, ayuda, listas al azar e IA para las cuatro.
- **Equilibrio** (2 rondas de 800 partidas con listas, mapas y misiones al azar): con los costes de partida la Legión ganaba el 53 %. El Ingeniero subió de 55 a 65; bajaron los Aguijones (70 → 60), la Mente (50 → 40) y el Devorador (130 → 120). Queda 50 %–50 %. Las listas con Mente siguen rindiendo menos que las de Tirano (−12 puntos): es cosa del Tirano, no de su coste.

## 0.44 · fase 25, cuatro tropas más II (#115–#118)
- **Tanque Martillo (#115, Legión, 175 pts):** carro con orugas, torreta y bólter en el casco (M10", R10, Sv2+, 12 H). Lleva *Cañón de batalla* (48", D6 ataques, F9, FP−2, D3, Explosiva), Bólter gemelo y Orugas para el cuerpo a cuerpo. *Blindado*: cada ataque que recibe hace 1 daño menos (mínimo 1).
- **Portaestandarte (#116, Legión, 45 pts):** personaje con un estandarte alto. Lidera las mismas escuadras que el Médico. *Estandarte* (aura): tus unidades con alguna miniatura a 6" o menos suman +1 al control de objetivos de cada miniatura y repiten los chequeos de moral fallados.
- **Bestia Guardiana (#117, Enjambre, 135 pts):** monstruo de caparazón ancho con una cresta luminosa (R8, 8 H). *Escudo vivo* (aura): tus unidades a 6" o menos tienen salvación invulnerable 5+ contra los disparos.
- **Devorador (#118, Enjambre, 130 pts):** monstruo de combate (R8, 9 H) con *Fauces devoradoras* (A5, 3+, F7, FP−2, D2) y Escupidor. *Devorar*: cada miniatura enemiga que mata en combate le cura 1 herida.
- **Unidades grandes:** ahora caben 2 por cada 500 puntos (antes 1). Son grandes el Andador, el Tanque, el Tirano, la Bestia Guardiana y el Devorador.
- Las cuatro tienen miniatura, Códice con trasfondo, ayuda, listas al azar e IA.
- **Equilibrio** (3 rondas de 800 partidas con listas, mapas y misiones al azar): el Tanque bajó de 230 a 175, el Devorador de 150 a 130 y el Portaestandarte de 60 a 45; la Bestia Guardiana subió de 120 a 135 y el Andador de 170 a 190 (con dos unidades grandes rendía demasiado). Queda Legión 49 % – Enjambre 51 %; las cuatro nuevas se mueven entre −5 y +5 puntos.

## 0.43 · fase 24, cuatro tropas más (#111–#114)
Cuatro tropas nuevas, cada una con una regla que no existía. Todas tienen miniatura propia, Códice con su trasfondo, entran en las listas al azar y la IA las usa.
- **Saltadores de Asalto (#111, Legión):** legionarios con retrorreactor (M12", 5: 100, 10: 200), con pistola bólter y espada sierra. Tienen *Vuelo* e *Impacto*: al llegar con una carga, tiran un dado por miniatura y cada 5+ es una herida mortal a la unidad cargada.
- **Médico de Campaña (#112, Legión):** personaje (55 pts) con ribetes blancos y cruz roja. Lidera Asalto, Fuego Pesado, Exterminadores, Francotiradores o Saltadores. *Sanador*: al empezar tu mando, si su escuadra ha perdido miniaturas, vuelve una sin heridas junto a ella.
- **Biomorteros (#113, Enjambre):** bestias con un saco de gas y un tubo (2: 75, 4: 150). Su arma, Biomortero (48", A3, 4+, F6, FP−1, D2, Explosiva), es *Indirecta*: puede disparar a quien no ve, con −1 para impactar, y el objetivo cuenta como en cobertura.
- **Reventadores (#114, Enjambre):** garras hinchadas de bilis (10: 45, 20: 90). *Estallido*: cada una que cae en combate tira un dado y, con 4+, hiere (herida mortal) a la unidad que la ha matado. Si esa unidad muere por los reventones, deja de golpear.
- Habilidades nuevas en el Códice y en la ayuda; las heridas mortales que no son granadas se anuncian con el nombre de su regla.
- **Equilibrio** (IA Difícil contra Difícil, 800 partidas por ronda con listas, mapas y misiones al azar): con los costes de partida, la Legión ganaba el 60 %. Se abarataron Reventadores (60 → 45), Biomorteros (90 → 75, y su arma pasó de A2 a A3) y la Mente (60 → 50); se encarecieron Francotiradores (100 → 110) y Fuego Pesado (140 → 150). Queda Legión 47 % – Enjambre 53 %. La lista de prueba de la Legión sube a 490.

## 0.42 · fase 23, aprender lo nuevo (#109–#110)
- **Lección 3 del tutorial (#109), «Órdenes y tropas especiales»:** infiltra a los Francotiradores por el flanco izquierdo y empieza. Te explica las órdenes secundarias (la ✓ y el descarte por +1 PM) y por qué la Mente del Enjambre, unida a sus Garras, solo puede recibir disparos de Precisión. Dispara a la Mente, mira cómo vuelan las Gárgolas sobre los contenedores y, al volver tu turno, cómo se leen el resumen del turno rival y los iconos de las unidades. Una prueba comprueba que desde el flanco los Francotiradores ven a la Mente; desde el centro, el búnker la tapa.
- **Habilidades de arma en el Códice (#110):** bajo las armas de cada unidad se explica qué hace cada habilidad que llevan (Asalto, Pesada, Pistola, Ráfaga, Sostenida, Letal, Devastadora, Explosiva, Torrente, Precisión).

## 0.41 · fase 22, equilibrio de tropas (#107–#108)
- **Costes nuevos (#107):** medidos con 1.120 partidas de IA Difícil contra Difícil, con listas, mapas y misiones al azar, órdenes secundarias y el despliegue de la IA. Para cada unidad se comparó cuánto gana su bando cuando está en la lista y cuando no; después se repitió con 800 partidas tras cada ajuste.
  - Legión: Fuego Pesado 120 → 140, Andador 150 → 170, Francotiradores 85 → 100 (eran los que más ganaban); Exterminadores 200 → 175, Motoristas 110/220 → 90/180, Psíquico 75 → 70.
  - Enjambre: Tirano 180 → 195; Mente 80 → 60, Gárgolas 85/170 → 70/140, Escupidores 60/120 → 55/110.
  - Diferencia de victorias con y sin la unidad: antes, de −17 a +17 puntos; ahora, de −8 a +14. Victorias generales con listas al azar: Legión 56 % → 51 %. Las listas de prueba quedan en 480 y 495 puntos y siguen parejas (60-58, 2 empates).
  - Si tenías listas guardadas que ahora pasan de 500, Ejércitos te avisa.
- **Caza de presas (#108):** sus cuatro objetivos valen 3 PV cada uno (hasta 9 por turno) en vez de 2 (hasta 4), para que no lo decidan solo las bajas.

## 0.40 · fase 21, cabeza de la serpiente (#105–#106)
- **La Mente del Enjambre lidera (#105):** puede unirse a unas Garras Menores, unos Escupidores o unos Guerreros Nodo, como el Capitán y el Psíquico en la Legión. Mueve y carga con ellos, y la escuadra la protege de los disparos, salvo de las armas de *Precisión* de los Francotiradores, que ahora tienen a quién apuntar. Se elige en Ejércitos y las listas al azar la unen sola.
- **Misión Cabeza de la serpiente (#106):** cada personaje enemigo destruido da 4 PV a quien lo destruya. Además hay cinco objetivos repartidos por el centro, de 2 PV cada uno al acabar tu turno (desde la ronda 2, hasta 8). La IA valora más rematar personajes en esta misión. Logro nuevo, *Cazador de cabezas*: gánala sin dejar vivo ningún personaje enemigo.
- **Equilibrio** (IA Difícil contra Difícil, 90 partidas): con 6 PV por personaje y tres objetivos en línea, la Legión ganaba 56-31. Con 4 PV, no cambiaba. Lo que pesaba eran los objetivos: con cinco repartidos, queda 41-45 con 4 empates. Con la Mente unida a sus Garras o sin unir, una lista del Enjambre sin Tirano pierde casi siempre (78-11 y 75-14): unirla no la desequilibra.

## 0.39 · fase 20, tropas nuevas (#103–#104)
- **Francotiradores (#103, Legión):** cinco legionarios con capa de camuflaje (85 pts). *Infiltrador*: despliegan en cualquier punto de su mitad a más de 6" de la línea central; durante el despliegue se ve esa franja, más tenue que la zona normal. *Rifle de precisión* (36", A1, 3+, F6, FP−2, D3, Pesada): con la habilidad nueva *Precisión* ignora la cobertura, suma 1 para herir a los personajes y puede apuntar a un personaje protegido por su escuadra. La IA los coloca en ruinas o bosques adelantados.
- **Gárgolas (#104, Enjambre):** garras aladas (10: 85, 20: 170), M12", con *Escupe-púas* (18", A2, Asalto) y *Garras aladas*. *Vuelo*: pasan por encima de contenedores, búnker y barricadas, aunque no pueden acabar encima. La IA vuela en línea recta sin rodear nada.
- Las dos tienen miniatura propia, entrada en el Códice con su trasfondo y entran en las listas al azar.
- **Equilibrio** (IA Difícil contra Difícil, con el despliegue de la IA, 60 partidas por variante): la lista de prueba de la Legión gana 34-25; cambiando la escuadra de 5 por Francotiradores, 31-28; por otra de Fuego Pesado, 29-30. Con Gárgolas en vez de 10 Garras, el Enjambre pasa de 73 a 77 victorias de 150. La primera versión del Francotirador (Sv4+, F5, D2, 100 pts) perdía demasiado y se mejoró.

## 0.38 · fase 19, saber qué ha pasado (#100–#102)
- **Resumen del turno rival (#100):** al volver a tu turno contra la IA (o en línea), una tarjeta encima de la barra de fases dice lo que ha hecho el otro bando: tus bajas y unidades destruidas, lo que has destruido tú (en combate o con fuego defensivo), lo que ha llegado de la reserva, los PV de cada bando y las frases clave del registro (cargas, estratagemas, moral, órdenes). Se cierra con un clic o al pasar de fase; se apaga en Ajustes. No sale al deshacer, en la repetición ni en los desafíos.
- **Panel de la misión compacto (#101):** las órdenes secundarias se pliegan en una línea con los PV de cada bando y una ✓ si alguna tuya se cumpliría ahora; se recuerda, y en pantallas bajas empiezan plegadas. El panel se desplaza si no cabe y, en pantallas de menos de 780 px de alto, oculta el texto de la misión (está en la ayuda).
- **La IA apunta a sus órdenes (#102):** con *Decapitar* o *Abatir al coloso* en la mano, valora más acabar con personajes o unidades grandes. Probado también premiar cualquier baja (*Golpe certero*, *Masacre*): desequilibraba a favor de la Legión (86-62) y se descartó. 150 partidas Difícil contra Difícil: Legión 75, Enjambre 73, 2 empates.

## 0.37 · fase 18, órdenes secundarias (#97–#99)
- **Órdenes secundarias (#97):** cada bando tiene un mazo de nueve órdenes, barajado con la semilla de la partida, y roba hasta tener 2 al empezar su mando. Al acabar su turno, cada orden cumplida da sus PV y se descarta; las demás se quedan. Tope de 20 PV en la partida. Una vez por turno puede descartar una orden para ganar 1 PM. Las que ya no se pueden cumplir (no quedan personajes ni unidades grandes, o no hay objetivos en la mitad enemiga) se descartan solas al robarlas.
  - *Decapitar* (4): destruye un personaje. *Golpe certero* (3): destruye una unidad. *Masacre* (5): destruye dos. *Abatir al coloso* (4): destruye una unidad grande. Todas en tu turno.
  - *Todos los frentes* (3): tres cuartos de la mesa ocupados, lejos del centro. *Tras las líneas* (4): una miniatura en la zona de despliegue enemiga. *Dominar el centro* (3): una miniatura a 6" del centro y ninguna enemiga. *Asaltar su objetivo* (4): controla un objetivo de la mitad enemiga. *Choque* (3): dos cargas con éxito.
- **La IA y las órdenes (#98):** mueve unidades hacia las órdenes de posición que tiene en la mano, sin que dos unidades persigan la misma, y descarta por 1 PM las que no puede cumplir. IA Difícil contra IA Difícil, 150 partidas: Legión 73, Enjambre 75, 2 empates; unos 5 PV de órdenes por bando y partida.
- **Panel (#99):** el panel de la misión muestra las órdenes de cada bando con sus PV, una ✓ en las que se cumplirían si el turno acabara ahora, los PV de órdenes conseguidos y el botón *+1 PM* para descartar. Se activan con *Órdenes secundarias* en la partida rápida (marcada por defecto) y en Ejércitos. La campaña y los desafíos siguen sin ellas.

## 0.36 · fase 17, vida en la mesa (#94–#96)
- **Animaciones (#94):** las miniaturas dan pasitos y se balancean al moverse (también al deshacer y en la repetición). En combate, cada atacante embiste hacia su objetivo; quien recibe un impacto, de un disparo o cuerpo a cuerpo, retrocede con una sacudida en el momento en que le llega. Se apagan en Ajustes > *Animar las miniaturas*.
- **Iconos sobre las unidades (#95):** encima de cada unidad, lo que ha hecho este turno: ha movido, avanzado o se ha retirado, acaba de llegar de la reserva, ha disparado, cargado o combatido, ha usado su poder psíquico o tiene una estratagema. También si está desmoralizada. Crecen al alejar la cámara y no salen en la repetición. Leyenda en la ayuda (busca «iconos»); se apagan en Ajustes.
- **Orden interno (#96):** la sala (luces, noche y tormenta), los efectos de los ataques y el panel de ayuda salen del archivo principal a sus propios módulos, sin cambiar nada de lo que se ve.

## 0.35 · fase 16, códice y desafíos (#91–#93)
- **Códice (#91):** menú > *Códice*, o el botón *Códice* de la ficha. Cada unidad con su miniatura en 3D girando, perfil, armas (también las de equipo), habilidades, equipo opcional y un texto de trasfondo; y una entrada para cada bando.
- **Desafíos (#92):** cinco escenarios cortos, de 1 a 3 estrellas: *Último bastión* (aguanta tres rondas rodeado), *Decapitación* (mata al Tirano cuanto antes), *La marea* (con el Enjambre, toma la base de la Legión), *Cazabestias* (acaba con el Tirano y un Carnífice) y *El corazón* (conserva el centro). Se guarda la mejor marca; durante el desafío, un cartel recuerda el objetivo.
- **Logros (#93):** trece logros (ganar en Difícil, con los dos bandos, sin perder unidades, de noche, una campaña, 3 estrellas…), con aviso al conseguirlos y la lista en el Historial.

## 0.34 · fase 15, batallas grandes (#88–#90)
- **Tamaño de partida (#88):** *Escaramuza* (500 puntos) o *Batalla* (1.000), en la partida rápida, Ejércitos y la campaña. A 1.000 puntos, el doble de límites (6 unidades iguales, 2 Andadores o Tiranos); listas de prueba y al azar de 1.000. Todo cabe en las zonas de despliegue.
- **Rendimiento (#89):** medido en una batalla de 1.000 puntos (130 miniaturas): 333 llamadas de dibujo, 115.000 triángulos y el JavaScript ocioso el 95 % del tiempo, también arrastrando. La IA tarda como mucho 0,4 s en una fase. No hizo falta cambiar nada.
- **Misión Asalto (#90):** asimétrica. La semilla de la partida decide quién defiende; tres puestos justo delante de su zona. Al acabar cada turno, el atacante gana 4 PV por puesto que controle y el defensor, 1 por cada uno que conserve (hasta 3). El panel de misión dice quién ataca. IA Difícil contra IA Difícil, 90 partidas: atacante 40, defensor 47, 3 empates (el Enjambre ataca mejor; la Legión defiende mejor).

## 0.33 · equilibrio de los mapas
- **La IA rodea la escenografía sólida:** si un muro, contenedor o búnker corta el camino, prueba a pasar por cada esquina en dos tramos, sin salirse del movimiento.
- **Mapas con cobertura suficiente:** el generador pone un mínimo de escenografía que tapa la visión en cada mitad, y la coloca sobre todo hacia el centro. Con la IA Difícil en los dos bandos, el Enjambre pasa de perder casi siempre a quedar parejo (aleatorio 35-30, Ruinas urbanas 37-31). La Llanura sigue favoreciendo a la Legión (48-20), como corresponde a un mapa abierto. *Ruinas urbanas* ya no lleva contenedores.

## 0.32 · fase 14, campo de batalla (#84–#86)
- **Bosques (#84):** escenografía nueva (7" × 5") que se atraviesa y donde se puede acabar. Quien está dentro o detrás tiene cobertura; si la línea de visión cruza más de 3" de bosque (y ninguna de las dos miniaturas está dentro), no se ve. Modelo con una docena de árboles low poly.
- **Tipos de mapa (#85):** además de *Aleatorio*, *Ruinas urbanas* (densa, con búnker en el centro), *Llanura* (abierta) y *Bosque*. Todos simétricos respecto al centro. Con la IA Difícil en los dos bandos: Bosque queda parejo (22-23), y en Llanura y Ruinas urbanas gana más la Legión (unos 34-12). En la 0.33 se corrige (había poca escenografía que tapara la visión).
- **Ambiente sonoro (#86):** viento y, de vez en cuando, explosiones y ráfagas lejanas. Ajustes > *Ambiente* (apagado, bajo, medio, alto). Empieza con el primer clic.

## 0.31 · fase 13, revisión y orden (#80–#83)
- **Prueba de resistencia (#80):** 1.000 partidas IA contra IA con listas al azar (equipo, reservas, psíquicos), las cuatro misiones, condiciones, mapas aleatorios y niveles mezclados, comprobando cada estado; también que guardar, cargar y repetir dan la misma mesa. Encontró un fallo: *Oleada sin fin* podía dar a las Garras nuevas el mismo identificador que una miniatura en reserva. Arreglado.
- **Ayuda ordenada (#81):** secciones plegables y buscador en el panel de ayuda.
- **Listas al azar (#82):** botón *Al azar* en Ejércitos y opción en la partida rápida y en la campaña.
- **README en orden (#83):** guía de juego al día y tabla de unidades; el historial de versiones pasa a este archivo.

## 0.30 · fase 12, personalización y poderes (#77–#79)
- **Pinta tu ejército (#77):** en Ajustes, cuatro esquemas por bando. Legión: azul y oro, rojo y negro, verde y hueso o gris y blanco. Enjambre: morado, rojo carmesí, verde pantano u ocre. Cambian las miniaturas, las peanas y el color del bando en la interfaz (la página se recarga). Los colores para daltónicos mandan sobre los esquemas.
- **Poderes psíquicos (#78):** dos personajes nuevos.
  - **Psíquico de la Legión** (75 pts): M6 R4 Sv3+ Inv5+ H4; pistola bólter y báculo psíquico. Puede liderar una Escuadra de Asalto o los Exterminadores.
  - **Mente del Enjambre** (80 pts): M6 R5 Sv4+ Inv5+ H5; garras afiladas. Es sináptica.
  - Una vez por turno, en el disparo, usan su poder (*Rayo mental* / *Grito psíquico*) contra un enemigo visible a 18": **2D6 a 7 o más, D3 heridas mortales**. Con **doble 1 o doble 6**, el psíquico sufre 1 herida mortal. Sale en el menú de acciones al hacer clic en el enemigo, con su probabilidad; la IA lo usa.
- **Historial (#79):** botón *Historial* en el menú. Cada partida acabada contra la IA queda apuntada en el navegador: victorias, empates y derrotas por dificultad y por bando, y las diez últimas (con misión, condición y si era de campaña).

## 0.29 · fase 11, ayudas y accesibilidad (#73–#76)
- **Lección 2 del tutorial (#73):** al abrir el tutorial se elige lección. La 2 empieza en la ronda 2 con Exterminadores en reserva y enseña a traer reservas, pedir consejo (*Sugerir*), mirar la línea de visión y usar una estratagema (*Puntería*).
- **Colores para daltónicos (#74):** Ajustes > *Colores de bando: azul y naranja*. Cambia paneles, anillos, objetivos y las miniaturas del Enjambre (al cambiarlo la página se recarga; la partida se guarda sola).
- **Deshacer mi jugada (#75):** contra la IA, **Ctrl+Z** (o *Deshacer*) vuelve a antes de tu última acción, con todo lo que hizo la IA después. **Ctrl+Alt+Z** deshace una sola orden. Si al volver atrás sigue siendo el turno de la IA, se pausa.
- **Hoja de atajos (#76):** la tecla **?** enseña todos los atajos de teclado.

## 0.28 · fase 10, campaña (#70–#72)
- **Campaña de tres batallas (#70):** botón *Campaña* en el menú. Eliges bando, dificultad y listas, y juegas seguidas:
  1. *Cabeza de playa* (Toma y mantén);
  2. *La reliquia en la oscuridad* (Reliquia, de noche);
  3. *Cacería bajo la tormenta* (Caza de presas, con tormenta).

  Cada una en un mapa aleatorio simétrico. Al acabar cada batalla, *Seguir la campaña* apunta el resultado; gana quien gane más batallas (si empatan, más PV en total). Se guarda en el navegador y el menú enseña por dónde vas.
- **Veteranía (#71):** entre batallas, las unidades que sobreviven y han hecho daño pasan a **Veteranas** (en los dos bandos): repiten los 1 al herir y llevan un anillo dorado con galones en la peana. Las destruidas vuelven con reclutas, sin veteranía.
- **Pantalla táctil (#72):** un dedo selecciona y arrastra como el ratón; dos dedos pellizcan para acercar, giran para rotar la vista y se mueven juntos para desplazarla. Tocar un enemigo abre el menú de acciones y dibuja la línea de visión.

## 0.27 · fase 9, pulido (#66–#69)
- **El equipo cuenta en las bajas (#66):** los puntos destruidos (estadísticas, *Caza de presas*) y la regla de la mitad en reserva incluyen el coste del equipo opcional.
- **Modo espectador (#67):** en la partida rápida, *Tu ejército: Ninguno*. La IA despliega y juega los dos bandos (combates alternos y fuego defensivo incluidos) y la cámara sigue la acción. *Pausar IA* la detiene; *Dejar de mirar* te devuelve la mesa con la IA llevando su bando, en pausa.
- **Condiciones de batalla (#68):** en la partida rápida o en Ejércitos.
  - **Noche:** ningún arma dispara a más de 24". La sala se oscurece y se vuelve azulada.
  - **Tormenta:** −1 a impactar al disparar a más de 12" (no en el fuego defensivo). Sala gris, relámpagos y truenos.
  - La IA cuenta con ellas. Con la IA Difícil en los dos bandos, la Noche favorece algo al Enjambre en el mapa de ejemplo (24-33) y queda pareja en mapas aleatorios (22-22); con 18" el Enjambre ganaba 50 de 60, por eso son 24".
- **Tamaño de la interfaz (#69):** en Ajustes, del 85 % al 130 % (la mesa en 3D no cambia). El panel de turno ya no se mete debajo de los dados: sus botones bajan a otra línea.

## 0.26 · fase 8, variedad (#63–#65)
- **Equipo opcional (#63):** casillas en Ejércitos, con su coste.
  - Escuadra de Asalto: el sargento puede llevar espada de energía (+10) o pistola de plasma (+5); un legionario, lanzallamas (+5) y otro, lanzamisiles (+10).
  - Fuego Pesado: todos con lanzamisiles (0) o cañón láser (+10; 48", F12, FP−3, D6 de daño).
  - Escupidores: ácido corrosivo (0; 12", 2 ataques, FP−1). Garras Menores: púas venenosas (Letal, +1 pt por miniatura).
  - La ficha de la unidad enseña las armas que llevan de verdad y cuántas miniaturas llevan cada una. Con la IA Difícil en los dos bandos, el equipo no desequilibra.
- **Misión Reliquia (#64):** una reliquia en el centro (si cae en el búnker, se aparta por la línea central). La recoge la unidad que acabe a 1" sin enemigos tan cerca (las bestias y vehículos grandes no pueden), va con ella y cae donde estaba si la destruyen. Al acabar tu turno, desde la ronda 2: 6 PV si la llevas y 2 por cada flanco. La IA va a por ella y persigue al portador. En la mesa, cristal dorado; al llevarla, flota sobre el portador con el color de su bando.
- **Estadísticas de la batalla (#65):** el resumen final trae una tabla por bando (heridas causadas, miniaturas eliminadas, puntos destruidos y estado de cada unidad) y la **unidad de la partida**, la que más puntos ha destruido.

## 0.25 · fase 7, profundidad y ayudas (#59–#62)
- **Sugerir jugada (#59):** botón **Sugerir** en el panel de turno, o tecla **H**: enseña lo que haría la IA Difícil ahora (en dorado: la unidad, adónde movería, a quién dispararía o cargaría) y lo explica en una frase. No hace nada: la mesa y los dados no cambian.
- **Línea de visión (#60):** en el disparo, con tu unidad elegida y el ratón sobre un enemigo, cada miniatura traza su línea a la miniatura enemiga que mejor ve: **verde** la ve, **naranja** con cobertura, **roja** no ve a ninguna, **gris discontinua** la ve pero no llega.
- **Repetición (#61):** al acabar, **Ver repetición** vuelve a jugar la batalla desde el despliegue, con disparos y dados animados. Pausa (*Espacio*), paso a paso, barra para saltar, velocidad de 0,5× a 4× (a 4× sin esperar animaciones) y *Esc* para salir. La partida no cambia.
- **Unidades nuevas (#62):**
  - **Motoristas de Asalto** (Legión, 3 por 110 o 6 por 220 pts): M12 R5 Sv3+ H2 CO1; bólter gemelo (18", A3, F4, FP−1) y cuchillo. *Turbo*: al avanzar suman 6" sin tirar.
  - **Carnífice** (Enjambre, 1 por 190 pts): M8 R9 Sv2+ H10 CO3; lanzapinchos (24", D6 ataques, F6, FP−1, Explosiva) y guadañas monstruosas (A5, F9, FP−2, D3). *Aterrador*: los enemigos a 6" o menos chequean moral con −1 al Liderazgo. No cuenta para el límite de un Andador o Tirano.
  - Puntos ajustados con partidas IA Difícil contra IA Difícil: 6 Motoristas contra el Carnífice quedan parejos.
- **Arreglo:** la peana de los Exterminadores tenía el borde del color del Enjambre.

## 0.24 · fase 6, acabado (#54–#58)
- **Pantalla de inicio (#54):** al abrir el juego, *Jugar contra la IA* (bando, dificultad, misión y mapa en un paso), *Continuar la partida*, *Tutorial*, *Mesa libre*, *Ejércitos*, *En línea* y *Ajustes*. Se vuelve con **Menú**; se puede desactivar.
- **Ajustes en un solo sitio (#55):** sonido y volumen, rejilla, gráficos, velocidad de los ataques, si la cámara sigue a la IA, el aviso al pasar de fase con cosas pendientes, los anillos de ayuda y las probabilidades al pasar el ratón. Se recuerdan en el navegador.
- **Reservas (#56):** las unidades con *Despliegue profundo* (Legión) o *Túneles* (Enjambre) pueden empezar fuera de la mesa: casilla *En reserva* en Ejércitos, como mucho la mitad de los puntos. Desde la **ronda 2**, en tu movimiento, el panel de turno muestra **Llegar**: clic y luego clic en la mesa; en rojo las zonas prohibidas (9" de cualquier enemigo) y en verde dónde caerían las miniaturas. Llegar cuenta como su movimiento (disparan y cargan con normalidad). **Lo que no haya llegado al acabar la ronda 3 se pierde** (en *Caza de presas* da PV al rival); en la ronda 3 cuentan como pendientes y *Tab* las trae.
- **Unidades nuevas (#57):**
  - **Exterminadores** (Legión, 5 por 200 pts): M5 R5 Sv2+ Inv4+ H3; bólter de asalto (24", A2, Ráfaga 2) y puño de energía (A3, F8, FP−2, D2). Despliegue profundo.
  - **Acechadores** (Enjambre, 3 por 75 o 6 por 150 pts): M8 R5 Sv4+ H3; cuchillas dobles (A5, F6, FP−2, Sostenida 1). Túneles.
  - La IA trae sus reservas buscando el mejor sitio (cerca de objetivos que no controla y de presas al alcance de sus armas o de una carga).
- **Rendimiento (#58):** cada miniatura y pieza de escenografía es ahora **una sola malla** con color por vértice (antes una por color): de unas 1.400 llamadas de dibujo a unas 380 con 128 miniaturas en la mesa, y la décima parte de objetos que hacen sombra. El **mapa de sombras solo se repinta cuando algo se mueve**. Nuevo ajuste **Gráficos: Rápidos** (sin sombras y a resolución 1×) para equipos modestos.

## 0.23 · miniaturas sueltas y hitboxes de la escenografía
- **Mover miniaturas sueltas en modo reglas:** el primer clic elige la unidad entera; **otro clic en una de sus miniaturas** deja solo esa, y se arrastra sola (con su límite de movimiento, los anillos y el aviso de coherencia). Arrastrar una miniatura ya elegida mueve lo que esté elegido (la unidad o esa sola). Sigue valiendo **Alt+clic**. La ficha de la unidad lo explica.
- **Hitboxes de la escenografía a la medida de los modelos:** lo que no se pisa ni se cruza son ahora las partes sólidas de verdad, medidas sobre cada modelo: los **muros** de las ruinas (se puede entrar por los lados abiertos y quedarse dentro, a cubierto), cada **contenedor** y las cajas sueltas, el **cuerpo del búnker** y la **barricada** (se cruza, pero no se acaba encima). El cráter no tiene: se entra. Antes contaba el rectángulo entero de la pieza (y las ruinas no frenaban nada).
- **Se ven:** al arrastrar miniaturas en modo reglas, o con *Escenografía* abierto, las partes sólidas se dibujan en rojo sobre la mesa, también a través de los muros.
- La visión no cambia: una ruina sigue ocultando lo que hay detrás de su huella, salvo para quien está dentro.
- Equilibrio con la IA Difícil desplegando los dos bandos, 90 partidas en el mapa de ejemplo: Legión 48, Enjambre 36, 6 empates (antes 43-43).

## 0.22 · jugabilidad y facilidad de uso (#46–#53)
- **Actuar sobre el tablero (#46):** con una unidad tuya elegida, al pasar el ratón por un enemigo aparecen las heridas y bajas esperadas (o la probabilidad de llegar en una carga, con y sin Ímpetu). Con **clic en el enemigo** sale un menú con todo lo que puedes hacer: cada arma, Granadas, cargar o combatir; lo que no se puede, con el motivo. Los enemigos a los que puedes hacer algo llevan un anillo naranja suave.
- **Qué puedo hacer ahora (#47):** las unidades que aún pueden actuar en la fase llevan un anillo verde que late, y bajo el panel del turno se lee lo que queda («Pueden disparar: …»). **Tab** elige la siguiente y la centra. Al pasar de fase con algo pendiente, avisa; una segunda pulsación pasa igualmente.
- **Tutorial (#48):** botón en el panel de ayuda. Una partida corta contra la IA Fácil, paso a paso: cámara, despliegue, mando, elegir y mover, disparar con los dados, cargar y combatir, el turno de la IA y los puntos de victoria. Cada paso avanza solo cuando lo haces.
- **Escenografía que estorba (#49):** contenedores y búnker no se pueden atravesar ni ocupar, y en una barricada no se puede acabar el movimiento. Para rodear, se arrastra en dos tramos. Las cargas, el agruparse y el consolidar tampoco acaban encima. La IA busca rodeos.
- **Fuego defensivo (#50):** cuando te cargan, puedes gastar 1 PM para que la unidad cargada dispare con todo lo que llegue, impactando solo con 6 (Torrente impacta igual). Una vez por turno. La carga espera a que decidas; la IA Difícil lo usa cuando compensa.
- **Despliegue de la IA y mapas (#51):** la IA recoloca su ejército al empezar (la pesada, o una de disparo, guarda el objetivo de su base; las de disparo buscan ruinas). En *Ejércitos* se elige el **mapa**: la mesa actual, el de ejemplo o uno **aleatorio simétrico** (sin sólidos en las zonas de despliegue ni encima de los objetivos). Las Garras Menores bajan de precio (10: 55 pts; 20: 110 pts) y la lista de prueba del Enjambre gana 10 Garras (485 pts).
- **Estratagemas de facción (#52):** **Granadas** (Legión, disparo): 6D6 a 4+ contra un enemigo visible a 8", cada éxito una herida mortal sin salvación; se elige el objetivo en la mesa. **Oleada sin fin** (Enjambre, mando): unas Garras en sinapsis recuperan D3+1 miniaturas.
- **Sensación de juego (#53):** trazadoras, ácido y chispas en cada ataque, destellos en los impactos; sonidos sintetizados (disparos, ácido, golpes, dados, cargas, turno, PV), con botón **Sonido** para silenciar; la cámara sigue a la IA; **velocidad de los ataques** (normal, rápida o al instante) en el panel de dados; y **Registro** de la batalla (botón o **L**) con cada disparo, carga, combate, moral, estratagema y PV, por rondas.
- **Equilibrio:** con la IA Difícil desplegando los dos bandos, 90 partidas en el mapa de ejemplo: Legión 43, Enjambre 43, 4 empates (en mapas aleatorios, con más ruinas, la Legión gana unas dos de cada tres). Difícil gana a Normal 46-20 y Normal a Fácil 54-8.
- **Pruebas:** 99 en total (acciones y guía, fuego defensivo, escenografía, mapas, despliegue de la IA, estratagemas de facción; las partidas completas comprueban que nadie acaba encima de escenografía).

## 0.21 · fase 5 (en línea, #40–#45) — fase 5 completa
- **Dos ordenadores, una mesa:** botón **En línea**. Uno crea la sala (elige su bando) y el otro se une. Solo viajan las órdenes, nunca el estado: como todo es determinista (la semilla de los dados va en la partida), los dos llegan a la misma mesa.
- **Órdenes por la red (#40):** el anfitrión es la autoridad. El invitado le pide cada orden; el anfitrión comprueba que puede hacerla, la aplica y la reenvía numerada a los dos. Permisos en modo reglas:
    - cada uno solo mueve, despliega y da órdenes a su ejército, y solo en su turno (en combate, cada uno golpea con lo suyo cuando le toca);
    - preparar la partida (misión, Desplegar, modo reglas, cargar o empezar mesa, escenografía) es cosa del anfitrión;
    - cada uno solo deshace y rehace lo suyo. En mesa libre todo vale, como en una mesa de verdad.
- **Tres maneras de conectar (#41):**
    - **Por internet, con código de sala** de 5 letras: WebRTC con el servidor gratuito de PeerJS, que solo os presenta; la partida va directa entre los dos navegadores.
    - **Manual (copiar y pegar):** el anfitrión manda un texto (unos 500 caracteres, por mensaje o correo) y el invitado contesta con otro. Sin ningún servidor, solo STUN público para atravesar el router.
    - **En este ordenador:** dos pestañas del mismo navegador, para probar o jugar en la misma pantalla.
- **La sala (#42):** el diálogo muestra con quién estás conectado, qué bando llevas y qué toca después. El invitado prepara su lista en *Ejércitos* y la envía («Enviar mi lista a la sala»); al anfitrión le aparece en la columna del rival y despliega con la misión que elija. La IA se desactiva en línea. Si se corta, el anfitrión sigue esperando con el mismo código y el invitado pulsa **Reconectar** (o se une otra vez): recibe la partida entera tal como va. El invitado no sobrescribe su mesa guardada.
- **Sin desincronizarse (#43):** con cada orden viaja la huella del estado del anfitrión. Si la del invitado no coincide, o falta una orden en la numeración, pide la partida entera y se arregla solo. Los mensajes grandes (la partida entera) se trocean.
- **Chat (#44):** abajo a la izquierda, con avisos (conexión, lista recibida, de quién es el turno). La pastilla del panel del turno dice si estás en línea, tu bando y el ping.
- **Pruebas (#45):** 89 en total. En Node, la Legión jugada desde un bus y el Enjambre desde otro acaban con la misma mesa, sin resincronizar; también los permisos, el deshacer, la desincronización provocada, un mensaje perdido y los troceos. En el navegador, dos pestañas y dos navegadores con WebRTC real (conexión manual) juegan una partida entera con la IA moviendo cada bando: la misma mesa al final y ninguna resincronización. La conexión con código no se ha podido probar aquí (sin salida a internet): sin servidor, avisa y propone la manual.

## 0.20 · fase 4 (IA y misiones, #33–#39) — fase 4 completa
- **Objetivos (#33):** marcadores de 40 mm con un faro. Los controla el bando que sume más CO con miniaturas a 3" o menos (borde con borde; las desmoralizadas cuentan 0; empate, nadie). El cristal y el anillo de 3" toman el color de quien lo controla.
- **Tres misiones (#34):** se eligen en *Ejércitos* (y valen también para *Partida de prueba*):
    - **Toma y mantén:** cinco objetivos (una base en cada zona, dos flancos y el búnker del centro). Al empezar tu turno, desde la ronda 2: 5 PV por objetivo, hasta 15.
    - **Corazón del frente:** tres objetivos en la línea central; el búnker vale el doble. Al empezar tu turno: 4 PV por flanco y 8 por el Corazón.
    - **Caza de presas:** cuentan las bajas: 1 PV por cada 20 puntos de miniaturas enemigas eliminadas. Además, cuatro objetivos de 2 PV al acabar tu turno (hasta 4).
- **Puntos de victoria y fin de partida (#35):** panel de misión arriba a la derecha con los PV, cada objetivo con el CO de cada bando y lo que vale ahora. PV también en el panel del turno. Tras la ronda 5, resumen: quién gana, PV por ronda, puntos perdidos y unidades destruidas por cada bando.
- **Estratagemas (#36):** en tu turno, con 1 PM, desde la ficha de la unidad. Cada una, una vez por turno y nunca sobre una unidad desmoralizada (salvo Reagrupar):
    - **Reagrupar** (mando): la unidad deja de estar desmoralizada.
    - **Puntería** (disparo): +1 para herir.
    - **Ímpetu** (carga): si la carga falla, se repite la tirada.
    - **Furia** (combate): +1 para impactar.
- **IA táctica (#37):** juega cada fase con las mismas órdenes que un jugador:
    - Mueve cada unidad al destino de más valor entre varios (quedarse, cada objetivo, hacia cada enemigo, alejarse; con o sin avanzar): objetivos que gana o asegura, disparos y cargas que tendrá a tiro y el daño que puede recibir (cuerpo a cuerpo y disparos, con la cobertura).
    - Dispara el arma y al objetivo con más puntos esperados (heridas × puntos por herida, más si acaba con la unidad o está en un objetivo), recalculando tras cada disparo.
    - Carga según la probabilidad de llegar y lo que gana y pierde en el combate, sin dejar un objetivo que solo ella sujeta. Usa estratagemas cuando compensan.
    - Tres niveles: **Fácil** (el bot de la fase 2, no mira los objetivos), **Normal** (valora peor los objetivos, se equivoca más y no usa estratagemas) y **Difícil**.
- **Jugar contra la IA (#38):** en *Ejércitos*, *Rival* elige qué bando lleva la IA (por defecto el Enjambre, en Normal). La IA despliega como sale la lista, juega sus fases sola paso a paso (con los dados a la vista y un aviso de lo que hace) y, en combate, golpea con sus unidades cuando le toca, también en tu turno. No se pueden mover ni dar órdenes a sus unidades; **Pausar IA** deja llevarlas a mano. Sin IA, el botón **IA** juega la fase en curso por el bando activo.
- **Equilibrio (#39):** con partidas IA contra IA:
    - Garras Menores pasan a R4 y Escupidores a Sv 4+; los flancos de Toma y mantén se acercan a cada bando (z ±5) y las misiones de objetivos puntúan al empezar el turno, para premiar aguantar.
    - Difícil contra Difícil, 120 partidas: Legión 51, Enjambre 53, 16 empates. Por misión el carácter se nota: Toma y mantén favorece al Enjambre (rápido y con muchas miniaturas), Caza de presas a la Legión (gana el intercambio de bajas) y Corazón del frente queda parejo.
    - Niveles: Difícil gana a Fácil 20-1 y a Normal 21-12 (prueba automática); Normal gana a Fácil casi nueve de cada diez.
- **Pruebas:** 81 en total (IA: cuentas, papeles, reparto de objetivos, partidas completas en las tres misiones sin solapes ni miniaturas fuera de la mesa y reproducibles; misiones y estratagemas).

## 0.19 · fase 3 (líderes unidos a escuadras, #32) — fase 3 completa
- **Lidera a:** en el editor de *Ejércitos*, el Capitán tiene un desplegable para unirse a una Escuadra de Asalto Táctico o de Fuego Pesado de la misma lista (una escuadra admite un solo líder). La lista de prueba lo une a la escuadra de Asalto de 10.
- **Despliegue juntos:** el líder sale pegado a su escuadra, en coherencia con ella.
- **Una sola formación:** al hacer clic en el líder o en la escuadra se seleccionan los dos (Alt + clic sigue cogiendo una sola miniatura). Se mueven juntos con el movimiento que se declare para cualquiera de ellos, a la M más baja de los dos (con Fuego Pesado, 5"), y la coherencia se mide con todas sus miniaturas.
- **Cargan juntos:** una sola tirada de 2D6 para la formación; los dos quedan como unidades que han cargado y combaten primero. En combate cada unidad golpea con sus propias armas.
- **Protegido:** no se puede disparar al líder mientras quede alguna miniatura de su escuadra (el objetivo aparece como «Protegido por su escuadra»). Si la escuadra cae, el líder sigue solo; si cae el líder, la escuadra pierde la ventaja.
- **Al mando:** mientras van juntos, la escuadra y el líder repiten los 1 al impactar, al disparar y en combate. El panel de la selección muestra las dos fichas con la etiqueta «Lidera…» / «Con Capitán · repite 1 al impactar».
- **Bot:** mueve al líder con su escuadra y no carga con la formación si lleva armas pesadas.
- **Pruebas:** 64 en total (6 nuevas de líderes y 5 de despliegue). En 40 partidas bot contra bot: Legión 26, Enjambre 8, empates 6.

## 0.18 · fase 3 (fase de despliegue, #31)
- **Despliegue antes de la ronda 1:** al desplegar listas (*Ejércitos* o *Partida de prueba*) la partida empieza en la fase **Despliegue**: ronda 1, 1 PM por bando y registros de combate y moral vacíos.
- **Recolocar:** en esta fase los dos bandos pueden arrastrar y girar sus miniaturas, pero solo dentro de su zona (la franja de su color): al arrastrar no pasan del borde de la zona y, al soltar, cada peana va al hueco libre más cercano dentro de ella. Lo que no cabe vuelve a su sitio.
- **Empezar partida:** el botón del panel del turno pasa al mando de la ronda 1 (también *Bot* y, en mesa libre, *Pasar turno*). Se puede deshacer.

## 0.17 · fase 3 (editor de listas de ejército, #30)
- **Ejércitos:** el botón *Ejércitos* abre un editor con una lista por bando. Se añaden unidades de las hojas de datos de ese bando (el desplegable dice los tamaños y su coste), se elige el número de miniaturas y se quitan con ×.
- **Puntos y validación al momento:** total sobre 500 (en rojo si se pasa) y los fallos del reglamento: tamaños válidos, como mucho 3 unidades iguales, 1 Andador o Tirano y al menos un personaje.
- **Listas guardadas:** cada bando guarda y carga listas con nombre en el navegador (hasta 20 por bando); *Vaciar* empieza de cero.
- **Desplegar:** con las dos listas válidas, *Desplegar* sustituye las miniaturas de la mesa por las listas en sus zonas (se puede deshacer) y activa el modo reglas. Por defecto vienen las dos listas de la partida de prueba.
- El panel del turno ya no parte en dos líneas el texto ni los botones.

## 0.16 · fase 3 (modelos de todas las unidades, #26–#29)
- **Capitán** (peana de 40 mm): cabeza descubierta con laurel dorado, capa roja, espada de energía luminosa en alto y pistola de plasma.
- **Escuadra de Fuego Pesado:** legionarios con casco oscuro, cañón pesado a la cadera con tambor de munición, cinta desde la mochila y cinturón de cargadores.
- **Andador de Combate** (peana de 90 mm): sarcófago con placa dorada y águila, piernas de pistón, cabeza blindada con visor, chimeneas, cañón de asalto rotativo de tres cañones y puño de combate con dedos y bobina de energía. Tres poses.
- **Tirano Sináptico** (peana de 60 mm): dos veces y media el tamaño de una Garra, con guadañas, cañón bio, corona sináptica luminosa, espinas de hueso en el lomo y cola larga.
- **Guerreros Nodo** (40 mm): Garras grandes con cañón bio y corona sináptica.
- **Escupidores** (25 mm): criaturas sin guadañas que sujetan un tubo escupidor con un canal luminoso.
- **Corregido:** al desplegar listas nuevas, las miniaturas que reutilizaban un id (L1, E1…) conservaban el modelo anterior. Ahora el modelo se rehace si cambia el tipo, la pose o el rango.

## 0.15 · fase 2 (partida de prueba completa, #25) — fase 2 completa
- **Partida de prueba:** en *Mesas*, el botón *Partida de prueba* despliega dos ejércitos (Legión: Capitán, Asalto Táctico de 10 y de 5, Fuego Pesado — 460 pts; Enjambre: Tirano Sináptico, Guerreros Nodo, Garras Menores de 20, Escupidores de 10 — 450 pts) en sus zonas y activa el modo reglas. Se puede deshacer.
- **Bot:** en modo reglas, el botón *Bot* juega la fase en curso por el bando activo (mover, disparar, cargar y combatir) con las mismas órdenes que un jugador. Sirve para jugar en solitario contra él o para ver una partida entera.
- **Listas y despliegue (base para la fase 3):** `rules/armies.ts` valida listas (tamaños, máx. 3 iguales, 1 grande, un personaje, 500 pts) y la orden `setArmies` las despliega en bloques coherentes en cada zona.
- **Corregido (lo encontró la partida simulada):** al soltar una unidad cerca del límite de movimiento, el recorte al límite podía dejar dos peanas una encima de otra. Ahora la colocación se resuelve de una vez con todas las condiciones (sin solapes, fuera del trabamiento enemigo y dentro de la asignación): cada miniatura va al sitio legal más cercano y, si no hay ninguno, se queda donde estaba.
- **Pruebas:** partidas completas de 5 rondas bot contra bot con 6 semillas, comprobando en cada fase que no hay solapes, que todo está en la mesa y que las unidades cuadran, y que rehacer el registro da exactamente el mismo estado. 53 pruebas en total.
- **Prueba de diversión (datos):** en 40 partidas bot contra bot, la Legión gana 26, el Enjambre 7 y hay 7 empates (≈42 ataques, 12 cargas y 0,7 unidades desmoralizadas por partida). El Enjambre sale flojo: hay que jugar unas partidas a mano antes de tocar los números.
- Los modelos del Capitán, Fuego Pesado, Andador, Tirano, Guerreros Nodo y Escupidores son provisionales (llegan en la fase 3).

## 0.14 · fase 2 (panel de unidad, #24)
- **Hoja de datos en pantalla:** al seleccionar una unidad (de cualquier bando, en mesa libre o en modo reglas) aparece su ficha: nombre en el color del bando, miniaturas vivas, coste en puntos, etiquetas de estado y sus atributos en una rejilla (M, R, Sv, Inv, H, L, CO).
- Debajo, la **tabla de armas** (alcance, A, HP, F, FP, D y habilidades; las del sargento marcadas), las **habilidades de la unidad** explicadas, las **heridas** de cada miniatura dañada y, en modo reglas, **lo que ha hecho este turno** (movió/avanzó/se retiró, disparó, cargó, combatió, trabada).
- Los botones de la fase en curso (mover, disparar, cargar, combatir) siguen arriba; *Ocultar hoja* pliega el detalle.

## 0.13 · fase 2 (moral y sinapsis, #23)
- **Chequeos de moral automáticos:** al empezar la fase de mando de un bando (en modo reglas), cada unidad suya por debajo de la mitad (de miniaturas, o de heridas si es de una sola) tira 2D6 contra su L con los dados de la semilla. Un informe enseña cada chequeo.
- **Desmoralizada:** si falla, queda desmoralizada hasta su siguiente fase de mando: CO 0 y sin PM. Se marca con un anillo rojo oscuro en la mesa y una etiqueta en su ficha.
- **Sinapsis:** las unidades del Enjambre a 12" de una unidad Sináptica (Tirano Sináptico, Guerreros Nodo) superan el chequeo sin tirar; su ficha dice «En sinapsis».
- La ficha marca también «Por debajo de la mitad».
- **Retirar a mano (mesa libre):** Supr retira las miniaturas seleccionadas (se puede deshacer). En modo reglas las bajas solo las causan los ataques.
- Código: `rules/morale.ts`, con 4 pruebas nuevas (48 en total).

## 0.12 · fase 2 (carga y combate, #22)
- **Carga:** en la fase de carga, la ficha de la unidad ofrece *Cargar a…* cada unidad enemiga a 12" o menos, con la distancia y la tirada necesaria en 2D6. Los dados salen de la semilla y ruedan en la bandeja. Si el resultado alcanza para quedar a 1", cada miniatura avanza sola hasta el contacto de peana con la enemiga más cercana (sin solapes); si no, no se mueve. Un aviso dice la tirada y el resultado.
- **Restricciones de carga:** una por unidad y turno; no si ya está trabada; no tras retirarse; no tras avanzar (salvo Rapidez, que tienen las Garras Menores).
- **Combate:** cualquier unidad trabada (de los dos bandos) puede *Combatir contra…* una enemiga con la que esté trabada, una vez por fase. Primero deben combatir las unidades que cargaron con éxito; la ficha lo indica.
- **Cómo se resuelve:** la unidad se agrupa 3" hacia el enemigo, golpean las miniaturas trabadas y las de segunda fila (a ½" de una amiga trabada), cada grupo con su arma cuerpo a cuerpo (el sargento con la espada sierra, el resto con el cuchillo), y después consolida 3". El informe reproduce cada arma seguida, con sus dados.
- La cola del informe cuenta bien las supervivientes tras cada arma; el registro de ataques ya no se recorta.
- Código: `rules/melee.ts` (carga, agruparse, consolidar, quién golpea y orden de combate) y `performAttack`, compartido con el disparo. 5 pruebas nuevas (44 en total).

## 0.11 · fase 2 (fase de disparo, #21)
- **Disparar:** en la fase de disparo, la ficha de la unidad lista sus armas a distancia con su perfil (24" A2 3+ F4 FP−1 D1…) y, para cada una, un botón por unidad enemiga con la distancia, si está en cobertura y cuántas miniaturas llegan. Al pasar el ratón por el botón, la unidad objetivo se marca en naranja.
- **Quién dispara:** solo las miniaturas que llevan el arma, ven alguna miniatura objetivo (ruinas, contenedores y búnker tapan) y la tienen al alcance. El sargento dispara su pistola por separado.
- **Restricciones:** cada arma dispara una vez por fase; tras avanzar solo armas de Asalto; tras retirarse, nada; una unidad trabada solo dispara pistolas a quien la traba; no se puede disparar a una unidad trabada con las tuyas. Cada botón deshabilitado dice por qué.
- **Resolución:** la orden `shoot` resuelve impactar → herir → salvar → daño con los dados de la semilla, dentro del estado: se puede deshacer y rehacer y sale siempre igual. Cobertura si ninguna miniatura tiradora ve el objetivo sin escenografía de por medio; el daño va primero a las heridas y luego a las más cercanas.
- **Paso a paso:** un informe arriba enseña cada tirada (impactar, herir, salvar) con sus dados en fichas (verdes los éxitos) mientras ruedan en la bandeja; *Ver bandeja* lleva la cámara allí y *Saltar* va al final. Las bajas se quedan en la mesa hasta las salvaciones y luego caen.
- Código: `rules/shooting.ts` (opciones, alcance, visión, cobertura y resolución), `view/shotPlayer.ts` (reproducción) y el registro de ataques `combatLog` en el estado. 6 pruebas nuevas (39 en total).

## 0.10 · fase 2 (fase de movimiento, #20)
- **Unidad entera:** en modo reglas, un clic selecciona toda la unidad y aparece su ficha (atributos y miniaturas vivas). **Alt+clic** selecciona una sola miniatura para recolocarla dentro de la formación.
- **Fase de movimiento:** la unidad elige en su ficha **Mover** (hasta M), **Avanzar** (M + D6; el dado sale de la semilla, se ve en la bandeja y se puede deshacer) o **Retirarse** (solo si está trabada). Arrastrarla sin elegir es un movimiento normal.
- **Límites:** cada miniatura puede alejarse como mucho su asignación desde donde empezó la fase, aunque se arrastre varias veces. Mientras se arrastra, la etiqueta dice «4,2" de 6"» y la miniatura no pasa del límite. Unos círculos azules marcan hasta dónde llega cada una.
- **Trabada:** una unidad a 1" de un enemigo solo puede retirarse o quedarse quieta. Ninguna miniatura puede acabar un movimiento a 1" de un enemigo: si se suelta ahí, vuelve a su sitio y se avisa.
- **Fuera de turno:** en modo reglas no se pueden mover las miniaturas del otro bando ni mover nada fuera de la fase de movimiento (la Mesa libre sigue permitiéndolo todo).
- Se apunta cómo movió cada unidad (avanzar o retirarse) para las restricciones de disparo y carga que llegan en las siguientes fases.
- Simplificación de esta versión: se mide en línea recta desde el origen; todavía no se comprueba el camino (atravesar enemigos o escenografía).
- Código: `rules/movement.ts` (asignaciones, recorte, trabamiento y restricciones) y `input/rulesGate.ts` (lo que el modo reglas permite a la mano), con 7 pruebas nuevas (33 en total).

## 0.9 · fase 2 (visión, coherencia y fases del turno, #18 y #19)
- **Modo reglas** (botón *Mesa libre* / *Modo reglas*): el panel del turno muestra las cinco fases (Mando, Movimiento, Disparo, Carga, Combate) con la actual resaltada, los PM de cada bando y una línea que explica qué se hace en esa fase. **Intro** o *Siguiente fase* avanza; tras el combate pasa al otro bando. Cada fase de mando da 1 PM a los dos. Tras la ronda 5 la partida termina.
- En **mesa libre** todo sigue como antes: *Pasar turno* y sin límite de rondas. Las fases aún no limitan nada; eso llega con las fases de movimiento, disparo y combate.
- **Visión en la cinta:** al medir de una miniatura a otra enemiga, la etiqueta dice *visible*, *en cobertura* o *sin visión*. Ruinas, contenedores y búnker tapan la vista (salvo estando dentro); cráteres y barricadas no la tapan, pero dan cobertura. Se comprueban tres líneas por pareja (centro y bordes): si alguna pasa, hay visión; si alguna cruza escenografía, hay cobertura.
- **Coherencia:** al seleccionar una miniatura, las de su unidad que están a más de 2" de las demás (de dos, con 6 o más miniaturas) se marcan en rojo y el panel de selección lo avisa.
- Código: `rules/geometry.ts` (coherencia, trabamiento a 1", huellas de escenografía, visión y cobertura) y `rules/turn.ts` (fases, PM y rondas), con 9 pruebas nuevas (26 en total). Órdenes nuevas: `nextPhase`, `setRulesMode` y `spendCP`.

## 0.8 · fase 2 (hojas de datos y secuencia de ataque, #16 y #17)
- **Reglamento v0.1** en la pestaña *Reglamento* del documento del proyecto: atributos M, R, Sv, Inv, H, L y CO; armas con alcance, A, HP, F, FP y D; habilidades de arma; turno de cinco fases; moral y sinapsis; ejércitos de 500 puntos.
- **Hojas de datos en el código** (`rules/datasheets.ts`): las 8 unidades (Capitán, Escuadra de Asalto Táctico, Escuadra de Fuego Pesado, Andador de Combate, Tirano Sináptico, Garras Menores, Escupidores y Guerreros Nodo), sus 16 armas, sus habilidades y sus puntos.
- **Unidades en el estado:** cada miniatura pertenece a una unidad (la Escuadra de Asalto Táctico U1 y las Garras Menores U2 en la mesa inicial) y lleva el daño recibido.
- **Secuencia de ataque** (`rules/attack.ts`), pura y con dados del RNG del estado: impactar (críticos con 6, 1 siempre falla, modificadores ±1), herir con la tabla F contra R, salvar con FP, cobertura e invulnerable, y repartir el daño empezando por la miniatura herida (el sobrante se pierde). Habilidades: Pesada, Ráfaga, Sostenida, Letal, Devastadora, Explosiva, Torrente y Blindado, además de repetir los 1 (Al mando).
- **Pruebas:** `npm test` ejecuta 17 pruebas (tabla de herir, salvaciones, la secuencia con dados fijos, cada habilidad, reparto del daño, una prueba estadística de 10 000 disparos, determinismo, puntos, colocación sin solapes y deshacer).
- Todavía no hay cambios visibles en la mesa: esto es la base de las fases de disparo y combate.

## 0.7 · fase 1 (guardar y cargar mesas, #12) — fase 1 completa
- **Mesas con nombre:** el botón **Mesas** abre la biblioteca. Pon un nombre y *Guardar*; si el nombre ya existe, se sustituye esa mesa. Cada mesa guardada muestra la ronda, de quién es el turno, cuántas órdenes lleva y cuándo se guardó.
- **Ctrl+S:** guarda al momento con el nombre actual (aviso arriba); si la mesa aún no tiene nombre, abre el diálogo.
- **Cargar y borrar** piden un segundo clic, para no perder la mesa actual por accidente. El nombre de la mesa actual se ve en el panel del turno; *Nueva mesa* empieza una sin nombre.
- **Exportar e importar:** cualquier mesa (o la actual) se descarga como `nombre.mesa.json`. *Importar archivo…* la añade a la biblioteca (con «(2)» si el nombre ya está) y la carga. Los archivos que no son JSON, no son de Mesa de Guerra o están dañados se rechazan con un mensaje, sin tocar la mesa actual.
- Un archivo guarda la semilla y la lista de órdenes, así que pesa pocos KB y reproduce la partida exacta, dados incluidos.
- Con el diálogo abierto, los atajos de la mesa (Espacio, WASD, R…) no actúan.

## 0.6 · fase 1 (modelos definitivos, #11)
- **Legionario de la Escuadra de Asalto Táctico:** hombreras grandes con ribete dorado y emblema, pecho con águila, mochila con toberas, rodilleras, casco con rejilla y visor luminoso, y bólter con cargador y mira. Tres poses: *apuntando*, *en guardia* (rifle cruzado) y *avanzando* (zancada, rifle bajo).
- **Sargento:** casco rojo con cresta y laurel, pistola al frente, espada sierra en alto y un estandarte pequeño en la mochila. La peana lleva el borde dorado.
- **Garra Menor del Enjambre:** patas digitígradas, placas de quitina en el lomo, cola segmentada, cabeza alargada con cresta, mandíbulas y ojos que brillan, guadañas curvas y bracitos con garras. Tres poses: *acechando*, *lanzándose* y *erguida*.
- **Alfa del enjambre:** un 15 % más grande, quitina más oscura, cresta alta, espinas de hueso en el lomo y sacos que brillan en violeta.
- Peanas con superficie de tierra y piedrecitas. Cada pieza guarda su `pose` y si es `leader`; en la mesa inicial cada escuadra mezcla las tres poses y lleva su líder en el centro.
- Los modelos se construyen por articulaciones (nuevos ayudantes `segment` y `spike`): una pose es otro juego de puntos. Las miniaturas iguales comparten geometría.

## 0.5 · fase 1 (escenografía, #10)
- **Seis piezas low poly:** ruina (6"×4"), ruina grande de dos alturas (8"×6"), contenedores (4"×3"), cráter (5"), búnker (6"×4") y barricada (4"×1"). Los muros son rotos, con ventanas y cascotes, y siempre salen iguales.
- **Mapa de ejemplo:** cada mesa nueva trae 11 piezas en disposición simétrica (búnker en el centro y cinco piezas por bando), así ninguno de los dos lados tiene ventaja. Las mesas guardadas con versiones anteriores lo reciben al cargarse.
- **Bloqueada por defecto:** la escenografía no se coge al hacer clic, para poder seleccionar y medir las miniaturas que hay dentro o detrás. **T** o *Escenografía* la desbloquea y abre el panel.
- **Editar:** desbloqueada, se selecciona, se arrastra y se gira (**R**) como las miniaturas, y se borra con **Supr**. El panel añade cualquier pieza en el centro de la vista. La selección se marca con un rectángulo dorado.
- Todo son órdenes (`addTerrain`, `removeTerrain` y `moveMany`, que ahora también mueve escenografía): se deshace, se guarda y se reproduce igual en cualquier navegador.
- Las miniaturas se pueden poner dentro de las ruinas; todavía no se suben a los pisos altos ni encima del búnker.

## 0.4 · fase 1 (dados en 3D, #9)
- **Bandeja de dados** en un estante a la derecha de la mesa (fondo de fieltro, paredes de madera). **B** o *Ver bandeja* lleva la cámara allí.
- **Dados en 3D:** cada tirada se lanza en la bandeja; los dados ruedan, chocan entre sí y con las paredes, y se asientan planos sin quedar unos encima de otros. Hasta 40 dados de 16 mm con sus puntos.
- **El resultado lo manda el estado:** primero se deciden los dados con la semilla y después se simula el lanzamiento; al acabar, el dibujo de cada dado se gira para que la cara de arriba sea su resultado. La animación nunca contradice al panel.
- **Marcar y repetir:** clic en un dado de la bandeja lo marca (dorado); *Marcar unos* marca todos los 1. *Repetir N* vuelve a tirar solo los marcados, que se lanzan otra vez mientras los demás se quedan quietos. Es una orden nueva (`reroll`), con su deshacer, y el panel indica cuántos se han repetido.
- **Ordenar** coloca los dados en filas por resultado, de 6 a 1. **Retirar** los quita de la bandeja (la tirada sigue en el registro).
- Al deshacer, rehacer o cargar, los dados aparecen ya quietos, sin animación.

## 0.3 · fase 1 (cinta métrica, #8)
- **Cinta métrica** (tecla **M** o botón *Cinta*): clic y arrastre sobre la mesa mide en pulgadas. Si un extremo está en una miniatura, mide desde el borde de su peana; de peana a peana mide **borde a borde**, como en el tablero real. La cinta es amarilla, con una marca por pulgada y otra más larga cada 6", y se ve a través de las miniaturas.
- La medida **sigue a las miniaturas** si se mueven (o al deshacer) y se queda en la mesa hasta medir otra vez, un clic sin arrastrar, o **Esc** (el segundo Esc cierra la herramienta). Con la cinta activa, el clic izquierdo no selecciona ni mueve miniaturas.
- **Círculos de alcance** (tecla **C**, Mayús+C hacia atrás, o botón *Alcance*): alrededor de cada miniatura seleccionada, a 3", 6", 12", 18" o 24" del borde de su peana.
- Medir no es una orden: no se guarda ni se deshace.
- El panel del turno pasa abajo al centro, para que no lo tape la barra de herramientas.
- Código: `core/measure.ts` (medida borde a borde, pura, para las reglas de la fase 2), `input/picker.ts` (rayo compartido), `tools/tapeMeasure.ts` y `view/rangeRings.ts`.

## 0.2 · fase 1 (selección y grupos, #6 y #7)
- **Seleccionar:** clic en una miniatura; **Mayús+clic** añade o quita; arrastrar sobre el tapete traza un **recuadro de selección** (con Mayús, añade). **Ctrl+A** selecciona todo el bando que juega. **Esc** suelta la selección. Las seleccionadas llevan un anillo dorado y la que está bajo el ratón, uno tenue; abajo a la izquierda se ve cuántas hay de cada bando.
- **Mover en grupo:** al arrastrar una miniatura seleccionada se mueve toda la selección conservando la formación, sin salirse del tapete; la medida muestra las pulgadas recorridas.
- **Girar en grupo:** **R** (o Mayús+R) gira 45° la selección alrededor de su centro: cambian la orientación y la formación.
- **Sin solapes:** al soltar o girar, cada peana movida va al hueco libre más cercano a donde cayó; las que no se movían no se tocan. Es determinista (igual en cualquier navegador).
- **Una orden por gesto:** mover o girar un grupo es una sola orden `moveMany`, así que un Ctrl+Z lo deshace entero. Las mesas guardadas con la v0.1 se siguen cargando.
- Corregido: en los 3 primeros segundos tras abrir el juego, un solo clic en *Nueva mesa* borraba la mesa sin pedir confirmación.

## 0.1 · fase 0 (cimientos)
- **Mesa:** tablero de madera con patas, tapete de 60" × 44" (1 unidad = 1 pulgada), rejilla de 1" y de 6" (tecla **G**), zonas de despliegue de 10" tintadas en el color de cada bando y sala en penumbra con un foco cálido y sombras.
- **Cámara de mesa** (adaptada de Señorío): WASD o botón central para desplazar, Q/E o botón derecho para girar, rueda de 8" a 120"; cerca se ve a la altura de las miniaturas y lejos desde arriba. **V**: vista cenital. **Inicio**: vista inicial.
- **Miniaturas provisionales:** 5 legionarios (peana de 32 mm) y 10 Garras del Enjambre (peana de 25 mm), cada una fusionada en una malla por color.
- **Mover:** arrastrar con el botón izquierdo; junto al cursor se ven las pulgadas recorridas. **R** gira 45° la miniatura bajo el ratón. Esc cancela el arrastre.
- **Estado y órdenes:** toda acción (mover, girar, tirar dados, pasar turno) es una orden que se aplica al estado de la partida. **Ctrl+Z** deshace y **Ctrl+Y** rehace, sin límite.
- **Dados con semilla:** el generador vive dentro del estado, así que deshacer y rehacer una tirada da los mismos dados (y en el futuro dos navegadores verán lo mismo). **Espacio** tira, **+**/**−** cambian cuántos; los resultados salen ordenados y agrupados («2×6 1×5…»), con las cinco tiradas anteriores debajo.
- **Turnos:** ronda y bando activo arriba; **Intro** o *Pasar turno*.
- **Guardado:** automático en el navegador (semilla y lista de órdenes). *Nueva mesa* (dos clics) empieza otra.
