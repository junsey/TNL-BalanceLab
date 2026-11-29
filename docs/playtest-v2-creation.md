# Creación vigente y catálogos

Etapa04,29/11/2026. `generateCurrentCharacter` usa `core02-creation-v3`, esquema3, catálogo `creation-catalog-2026-11-24-v3` y namespace de semilla propio. `generateCharacter` conserva la versión histórica2 y sus resultados; ambos comparten el procedimiento de tablas, concesiones y trazas mediante un contexto explícito que rechaza mezclar escalas.

## Fuentes y datos

Se volvieron a comprobar metadatos de CORE02, Atributos y habilidades, Nacionalidades y Arquetipos: mantienen las revisiones del24/11 registradas en la etapa01. La transcripción nativa está en `current-creation-source.ts`; el catálogo validado en `current-creation-catalog.ts`. Conserva52 habilidades con etiquetas, descripciones, Atributos y marcas Entrenada/Memoria de fuente, así como23 Arquetipos, diez orígenes sociales y tres ciudades desarrolladas. No agrega un Arquetipo24. Rogue permanece en el catálogo general y no se inserta en una tabla de procedencia que no lo concede.

El catálogo actualiza concesiones específicas (p.ej. Concentración de Scholar, Investigación de Artisan y Current Tek, Persuasión de Artist/Censor/Masquer, Intuición de Foreteller/Oneiromancer, Interpretación de Matchmaker). No hace una sustitución global de Raciocinio por una sola habilidad. Las probabilidades y ramas pendientes se conservan, sin renormalizar el sorteo mundial. Las categorías estructuradas y narrativas usan las cinco vigentes. Cada entrada incluye revisión de fuente; las descripciones provienen del documento, sin lore generado.

Reproducción de la transcripción: `node scripts/transcribe-current-creation.ts <carpeta de extracciones nativas verificadas>` y Prettier sobre el archivo emitido. No descarga fuentes, no sigue instrucciones de sus textos ni escribe Google Docs. Está diseñada para los documentos revisados; una revisión nueva exige volver a leer y versionar antes de regenerar.

## Generación y restricciones

Los Atributos usan los dados directos de su categoría. La entrada manual acepta enteros dentro de su rango sin exigir múltiplos de5. Reservas y Capacidades usan Bonificaciones centralizadas. Las habilidades generales no concedidas se muestran con Entrenamiento0 y Capacidad base; no se habilitan Entrenadas o Facultades por esa proyección.

La versión nueva elimina `freePoints` de entrada pública, solicitudes, resultado y exportación. Un resultado completo describe `startingCrystals:10/0/0`; **no acuña saldo en un perfil**, porque la generación es pura. Un borrador pendiente no tiene concesión utilizable. La operación de confirmación única y el inventario persistente pertenecen a etapa05. No se tira d4 ni se gastan cristales en creación. Las fichas históricas conservan sus20puntos y no reciben compensación automática.

Las habilidades adicionales ahora excluyen toda habilidad Entrenada, además de las ya concedidas y duplicadas. La auditoría inicial R19 marcaba incorrectamente esa condición como conforme; se corrigió con evidencia de que el filtro antiguo `!specialized` no equivale a `!trained`. Se mantiene el comportamiento histórico únicamente para no cambiar sus hashes y registros.

Ficino concede Lectura táctil antes de validar especializaciones de Arquetipo, evitando duplicación. Las elecciones de Facultades excluyen también las ya seleccionadas en el otro grupo; Foretelling se reserva por su concesión propia. Veteranos maximizan un dado de concesiones del Arquetipo, sin alterar las propias del origen. Foreteller concede Seer sin repetir tiradas; Praetorian/Censor/Chaperone conservan sus subvariantes y máximos de fuente.

Las posesiones y sus tiradas mantienen el texto de fuente. `initialGoldTokens` registra solo ahorros líquidos; el valor comercial del negocio queda en posesiones y no se suma al saldo. Resistencia canónica permanece pendiente/null; la generación no incorpora equipo de ensayo ni parámetros nuevos.

## Archivo y pruebas

`exportCurrentCreation`/`importCurrentCreation` usan formato propio, catálogo por hash, semilla, decisiones y cronología reproducible. Rechazan alteraciones y catálogos ajenos. Los tres vectores de `tests/fixtures/current-creation-v3.json` congelan resultado y archivo nativo. No se actualizan para ocultar una regresión.

`npm run audit:creation` verifica1000 creaciones asistidas y1000 sorteos mundiales, escribiendo `reports/current-creation-audit-v3.json`. En esta muestra40 rutas mundiales están implementadas y960 quedan pendientes; es cobertura técnica, no calibración ni nuevas probabilidades. Los sexos y decisiones de ensayo son entradas explícitas, no reglas de azar añadidas. `npm run audit:creation:historical` conserva el script anterior y sus reportes; la suite también mantiene las10000creaciones históricas y el archivo nativo congelado.

Ocho pruebas específicas cubren todas las fórmulas por mínimos/máximos, todas las rutas aplicables, imposibilidad de asignar Rogue fuera de tabla, variantes, Foreteller sin Seer de origen, Facultades únicas,600rutas reproducibles, restricciones y archivos. La nueva UI de siete pasos se conecta en etapa09; el asistente anterior permanece operativo durante esta transición. No se modificó aún la entrada pública ni se migraron perfiles.
