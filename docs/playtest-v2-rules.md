# Modelo vigente y compatibilidad

La escala vigente usa `schemaVersion:3`, `rulesVersion:core-2026-11-24-v1`, `calculationVersion:core03-sheet-v2` y motor `0.15.0-current-core`. `core03-sheet-v1` conserva exactamente su significado anterior. El identificador `core-fixtures-v3` queda reservado para modelos vigentes de ensayo; migrar una ficha conserva su referencia de catálogo original y sus IDs de equipo, no sustituye modelos ni inventa estadísticas.

`packages/schemas/src/current-rules.ts` separa Atributos humanos de creación1–24 y progresión1–30, Entrenamiento de creación0–50 y progresión0–100, y Atributos/acciones de criatura sin límite humano. El límite técnico de enteros seguros evita pérdida de precisión; no impone una escala humana a criaturas. Una Resistencia humana numérica requiere procedencia confirmada o de ensayo; `null` conserva la generación pendiente.

Las funciones vigentes de `packages/engine/src/current-rules.ts` son la única aritmética del nuevo modelo: `attributeBonus`, `skillCapacity`, `capacityThresholds`, `deriveHumanReserves`, `classifyCurrent`, generación/trazas por categoría y validación manual contextual. El resolvedor de habilidad aplica requisitos Entrenada/Seer; una prueba directa rechaza sustituir una habilidad específica aplicable. Memoria no suma bonificación. El dado porcentual y la cancelación de ventaja/desventaja reutilizan `dice.ts`, sin cambiar su RNG.

Las nuevas funciones no se conectan prematuramente al generador anterior ni al combate histórico. La etapa03 adapta el combate y sus consumidores UI/IA/workers a la versión explícita; la etapa04 aporta catálogo/generador actual. Hasta entonces la entrada publicada continúa en el laboratorio anterior. No se acepta una ficha3 en una ruta2 haciéndola pasar por compatible. Cooperación, enfrentadas narrativas y tareas prolongadas no tienen flujo de aventura en este alcance; se mantienen identificadas en auditoría, sin añadir una interfaz innecesaria.

## Conversión y archivo

`migrateCurrentHuman(document, resources?)` solo convierte una ficha2 válida con `rulesVersion:core03-sheet-v1`, pues confirma que sus Atributos representan la escala anterior. Convierte con `floor((antiguo−2)/2+0.5)`. Preserva documento original completo, entrenamiento, dominios, IDs y catálogo de equipo, Resistencia explícita y su procedencia. No deriva Resistencia de Vulnerabilidad. Desconocer versión, no validar datos o no poder conservar déficits produce estado `review` y conserva original sin recortes. El reporte tiene hash del original y del resultado; al releerlo se recalcula la conversión, por lo que alterar resultado y recalcular solo su hash tampoco valida.

Las reservas opcionales de entrada incluyen valor actual y máximo anterior. Se recalculan los máximos con Bonificaciones y se restan los puntos previamente perdidos. Salud negativa se conserva; una reserva de Vigor cuyo déficit exceda el máximo nuevo requiere revisión en lugar de truncarse silenciosamente. Releer el reporte no migra otra vez; una ficha3 válida devuelve estado `current`. No otorga cristales, puntos ni posesiones.

`exportCurrentCharacter`/`importCurrentCharacter` usan formato distinto `tnl-current-character`, con versiones de motor/RNG, hash de contenido, reservas opcionales e informe de migración verificable. Los formatos y hashes anteriores permanecen intactos. El hash verifica integridad, no autoriza propiedad: las operaciones del portal deberán comprobar sesión, dueño y revisión en etapa05. No confiar en un hash enviado por cliente como autorización.

`currentSimulationVersions` genera metadatos compatibles con el contrato de informes, pero con versiones y política `CORE:alwaysCritical` propias. `sameReportVersions` impide mezclar esos resultados con los anteriores. La etapa03 conectará ese registro a snapshots tácticos nuevos; no se reetiquetan replays anteriores.

## Verificación

`node --test packages/engine/tests/current-rules.test.ts`: ejemplos14→30→55,30+100→162/81/40,100natural pifia,01extremo aun con Resistencia elevada, reservas40/40/7 y Vigor10, límites contextualizados, extremos exactos de las cinco categorías,1000 generaciones reproducibles con trazas, acceso entrenado/Seer, migración idempotente, preservación de déficits/equipo y rechazo de corrupción incluso con hash recalculado.

`node scripts/capture-playtest-baseline.ts` y los fixtures de compatibilidad anteriores verifican que la etapa no cambió los resultados históricos. Las pruebas de combate vigente, reacciones y previsión probabilística corresponden a la etapa03; estas pruebas puras no certifican todavía esos caminos.
