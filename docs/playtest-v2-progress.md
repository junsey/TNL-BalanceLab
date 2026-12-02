# Playtest v2: seguimiento de entrega

Prioridad indicada por el usuario: `TNL_BalanceLab_Playtest_Plan_Atomico.md` (24/11/2026). Revisión de trabajo: 28/11/2026. Entrega secuencial en `main`, un commit por etapa, sin activar Home antes de cumplir aceptación. Los otros lotes quedan subordinados a este plan.

## Base y fuentes

- Base solicitada y comprobada: `49aba7167813e0df96fdd5814a17c613c862bb5e`. `git fetch origin`: sin divergencia. No se encontraron instrucciones `AGENTS.md` aplicables. Revisados README, PLAN, manifiestos, CI y despliegue. Node24/npm; sin actualizaciones de dependencias.
- Ocho manuales actuales leídos mediante Google Drive/Docs; revisiones nativas y hashes en [sources.json](../reports/playtest-v2/baseline/sources.json). Todos con modificación24/11/2026. Copias íntegras fuera del repo. Ninguna modificación de fuentes.
- Auditoría: [playtest-v2-audit.md](playtest-v2-audit.md),90 reglas/contratos y23 filas por Arquetipo. La fuente tiene23 entradas desarrolladas frente a24 mencionadas en el plan; prevalece fuente, sin entrada inventada.
- Antes de este plan había trabajo local de simplificación del Coliseo ilimitado. Conservado íntegramente en rama local `codex/coliseum-before-playtest-v2`, commit `cbc8171`. No publicado como nuevo portal. Se reutilizará únicamente lo compatible con las etapas aprobadas.

## Corrección previa necesaria para la línea base

`772ebd07a1b49b076fef57c43b0cb2ba68403800` — `fix(coliseum): restore saved runs with an active profile`, publicado en `main`; SHA remoto verificado. En49aba71, el perfil Vigía activo por defecto impedía reanudar una carrera porque `initialExisting` también significaba omitir autoguardado. Ahora solo una entrada explícita desde creación omite la carrera; elegir Coliseo desde cabecera conserva reanudación.

Verificación local: lint, format:check, typecheck,155/155tests, build, test:web con PGlite aislado y test:ui con1/4PJ,15enemigos,390px, reanudación y replay. CI remoto: ejecución `46216920304` completada con éxito (incluye toda la regresión UI). Sin cambio de mecánica ni rediseño en esta corrección.

## Etapas

| Etapa | Entrega | Estado / commit |
|---:|---|---|
|01|Auditoría y baseline reproducible|`035f7be` + ajuste `5baf09e`; remoto verificado, árbol limpio, CI46217440870 verde|
|02|Versiones, Atributos y resolución|`3af9a9e`; remoto verificado, árbol limpio al entregar, CI46218363630 verde|
|03|Combate alineado con CORE|`1e3e2f7`; remoto verificado, árbol limpio al entregar, CI46271402990 verde|
|04|Catálogos, creación y cristales iniciales|`03df8e9`; remoto verificado, árbol limpio al entregar, CI46299895414 verde|
|05|Persistencia y mejoras atómicas|`09d3d37`; remoto verificado, árbol limpio al entregar, CI46300801413 verde|
|06|Lifecycle, mapa y Coliseo cinco niveles|`52cb040`; remoto verificado, árbol limpio al entregar, CI46301529714 verde|
|07|Equipamiento y tienda solo lectura|`33fa4b7`; remoto verificado, árbol limpio al entregar, CI46302619460 verde|
|08|Home y acceso Avanzado|`c297f5e`; remoto verificado, árbol limpio al entregar, CI46331557995 verde|
|09|Wizard básico|`7d129ba`; remoto verificado, árbol limpio al entregar, CI46333589031 verde|
|10|Mejoras y diálogo de resultados|`e893c7b`; remoto verificado, CI46404343639 verde|
|11|Combate tres columnas y selector Coliseo|`58ab86b`; remoto verificado, CI46521150322verde; navegación corregida en `9d38c25`, CI46522122056verde|
|12|QA integral, documentación y activación|Verificación local completa; commit `release(playtest): validate and activate the new playtest portal` de esta entrega; CI remoto se comprueba después del push|

## Etapa01: evidencia y reproducción

Artefactos versionados compactos en `reports/playtest-v2/baseline/`: `engine.json` con semillas/configuraciones/versiones/hashes/métricas; `sources.json` con identidad de las8fuentes; `screens.json` con medidas;8capturas de viewport Home/Lab, combate, creación y Coliseo a1440×900 y390×900. Solo presets y nombres de fixtures; sin datos personales ni secretos. Las capturas son del estado actual, no una propuesta de rediseño. No se sobrescribieron las referencias históricas de otros lotes.

Reproducción: `node scripts/capture-playtest-baseline.ts` compara contra el JSON congelado y falla si cambian resultados. `--screens` vuelve a capturar con `npm run dev` iniciado; opcional `TNL_UI_URL` para servidor de ensayo. `--capture` es una operación explícita para crear otra referencia y no debe usarse para ocultar una regresión. `--sources <carpeta>` requiere extracciones nativas verificadas y solo guarda metadatos/hashes, no los manuales completos.

La comprobación contrasta ejecución automática, secuencia de acciones manuales idénticas, lote y replay desde un mismo snapshot inicial; en el caso Coliseo también ejecución directa de oleada. Las razones textuales de IA no forman parte de igualdad mecánica; sí los detalles, hashes, dados y resultado. Las tres creaciones asistidas fijan sexo/elecciones y registran input completo; son casos reproducibles, no una muestra mundial ni una calibración de balance.

Pendientes de diseño y diferencias vigentes están en la auditoría. No se solicitaron estadísticas nuevas ni se ejecutaron migraciones en producción. La etapa01 no cambia reglas ni activa rutas nuevas.

Checks de etapa01: `node scripts/capture-playtest-baseline.ts --capture --sources <extracciones verificadas>` y comparación posterior sin `--capture`; capturas con `--screens`; lint, format:check, typecheck,155/155tests, build y test:web correctos. CI de la corrección previa completó toda la suite UI con éxito. En Windows se normalizaron finales de línea en el working tree para Prettier, sin cambios de contenido fuera de la etapa. `git diff --check` sin errores;8PNG suman menos de1MB y JSON de baseline menos de40KB. No hay cambios de dependencias, secretos ni archivos de entorno.

## Etapa02: modelo y migración explícitos

Contratos y límites contextualizados en `packages/schemas/src/current-rules.ts`; cálculo universal y cinco categorías en `packages/engine/src/current-rules.ts`; conversión/archivo en `current-migration.ts`; versiones de informe independientes en `versions.ts`. Detalles y fronteras de integración en [playtest-v2-rules.md](playtest-v2-rules.md). El laboratorio anterior conserva su motor/catálogos; la conexión táctica es etapa03 y el generador nuevo etapa04. No se adelantaron pantallas ni persistencia privada.

Reglas auditadas R01/R02/R04/R06/R13–15/R20 tienen implementación vigente pura y pruebas nuevas; R03 dispone de clasificación01garantizada pero su aplicación táctica se cierra en03. R07/R69 se mantienen con requisitos de acceso explícitos. R08/R09/R10/R11 continúan con el alcance y pendientes indicados en auditoría. La tabla inicial describe la base49aba71; este seguimiento no reescribe esa evidencia.

Verificación de entrega (29/11/2026):7 pruebas específicas correctas,162/162suite total correcta, lint/formato/types correctos, build y test:web correctos, comparación del baseline histórico idéntica. Se rechazan reservas nativas cuyos máximos no correspondan a los Atributos. Las migraciones de esta etapa son funciones puras explícitas, no se ejecutan contra ninguna DB ni conceden recursos a fichas antiguas. Los recursos de tipo cristal pertenecen a04/05. No se afectaron componentes visuales; la regresión UI completa se conserva en CI.

## Etapa03: combate con versión vigente

Implementación, criterio de01con escudo, cobertura parcial del banco y modelos de criaturas documentados en [playtest-v2-combat.md](playtest-v2-combat.md). Se cerraron los consumidores tácticos de R03/R21–43/R47–49 y el dado de recuperación alto. R56–58 tienen funciones puras y pruebas; R59 tiene outcome propio sin muerte. Los eventos/cuantías psicológicas y las tablas de consecuencias siguen pendientes, sin inventarse. R60–62 conservan procedimientos y consumen las nuevas Capacidades. El fixture de humano vigente deriva del Vigía autorizado mediante la conversión explícita; los modelos de criatura mantienen sus bases/dados y procedencia.

Hallazgo en verificación: activar tablas de deterioro/lesiones ausentes detiene el encuentro como `UNRESOLVED_RULE`. Se preservó ese comportamiento y las omisiones explícitas del banco anterior, se añadieron sus etiquetas visibles y se separaron versiones de informe por cobertura. No se lo ocultó como un fallo de dados ni se inventaron consecuencias. Los tests de criatura usan el banco parcial autorizado; las pruebas de lesión habilitan la consulta de tabla para verificar la condición exacta.

Verificación de entrega:13 pruebas específicas,175/175suite total, lint, format:check, typecheck, build, test:web, baseline congelado y test:current-core-ui correctos. Test:web también guarda/restaura un replay vigente por HTTP/PostgreSQL de ensayo y rechaza versiones ajenas. Test:ui histórico pasó1/4PJ,15enemigos,390/1440px, defensa/equipo/reanudación/replay. Sin migraciones DB, cambios de dependencias ni activación de Home. Las capturas históricas generadas por test:ui se revisaron y conservaron sus originales en git; el nuevo reporte UI se guarda separado. CI de la etapa02 completo y verde antes de entregar03.

## Etapa04: catálogo y generador actuales

Fuentes de creación revalidadas29/11, sin cambios de revisión. Transcripción nativa, catálogo versionado y procedimiento compartido con versión histórica; detalles en [playtest-v2-creation.md](playtest-v2-creation.md). Resuelve R12–19/R68–76 para la generación vigente. R19 se corrigió en auditoría: el generador anterior permitía algunas Entrenadas como adicionales. Los históricos conservan su comportamiento por versión; la nueva entrada pública rechaza puntos libres y describe10/0/0 cristales únicamente al completar. La confirmación y concesión persistentes se implementan en05. No se acuñó ningún recurso real durante las auditorías.

Verificación de entrega:8 pruebas específicas y183/183suite total; lint, formato, types, build y test:web correctos. `audit:creation` verificó1000creaciones actuales y1000rutas mundiales, conservando960pendientes; tres vectores actuales congelados. El baseline01 y las10000creaciones históricas permanecen exactos. Se conservó el comando histórico separado. No cambió UI ni DB: el wizard básico entra en09. Sin secretos, dependencias nuevas ni datos personales en los reportes.

## Etapa05: perfil privado y progreso atómico

Identidad estable firmada ligada a la sesión existente; mismo alias en distintos navegadores no comparte propiedad. Migración005 aditiva y agregado PostgreSQL con bloqueo por perfil; desarrollo sin credenciales usa memoria de ensayo aislada incluso si DATABASE_URL existe. Receta nativa inmutable por personaje,10 pequeños una sola vez por confirmación, Fichas de fuente, inventario por instancias y contratos de equipo/encuentro. Motor puro de cristales; operación idempotente con semilla de servidor, secuencia y resultado completo. No se activó Home ni se migró producción. Límites y continuidad por navegador documentados en [playtest-v2-persistence.md](playtest-v2-persistence.md).

Verificación:4 pruebas específicas,187/187 totales; lint, format:check, typecheck y build correctos. test:web correcto con migración005 en DB aislada: propiedad entre alias idénticos, confirmación concurrente única, mejora repetida simultánea, conflicto entre operaciones distintas, rollback SQL forzado sin consumo ni evento, saldo insuficiente, reload/cambio/logout/reingreso. También mantiene sesiones/CSRF y persistencia compartida anterior. Baseline congelado idéntico. Durante verificación se corrigió la serialización JSONB para usar el serializador nativo de postgres; el caso real por HTTP ya pasa. Ningún nuevo paquete ni secreto. CI04 completo y verde.

## Etapa06: encuentros y cinco niveles

Controlador persistente sobre motor/IA compartidos, mapa19zonas, acciones/defensas exclusivamente del PJ, pausa/reanudación y eventos reproducibles. Finalización transaccional guarda resultado antes de restitución, sin recompensas; progreso por personaje solo por victoria. Tres presets heredados compatibles en estado test; niveles4/5pendientes conforme alternativa06.3, sin composiciones inventadas. Informe90simulaciones y limitaciones en [playtest-v2-encounters.md](playtest-v2-encounters.md).

Verificación:4 pruebas específicas,191/191 totales; lint, formato, types y build correctos. test:web verifica además inicio/acción/abandono concurrentes e idempotentes, reload, actor enemigo rechazado, pertenencia, revisiones, bloqueos y conservación de recursos. Baseline anterior sigue exacto y CI05terminó verde con toda la regresión UI del laboratorio y Coliseo avanzado. No cambia UI pública ni requiere otra migración. El proyector no concede equipo/Entrenamiento: una ficha sin arma equipada produce error hasta gestionar sus objetos en07.

## Etapa07: equipamiento y tienda provisional

Catálogo único de modelos/posesiones con precio null; clasificación idempotente de Diskos ya poseído, equipo persistente por instancias/ranuras y sin concesiones automáticas. Rutas privadas de Equipamiento y Tienda, detalle de modelos/pendientes, filtros/búsqueda y gestión de manos validada por motor. Borrador de guardado conserva el mismo ID tras pérdida de respuesta/reload y consulta resultado autorizado antes de continuar. No habilita compras ni cambia la entrada pública. Detalles y fronteras en [playtest-v2-equipment.md](playtest-v2-equipment.md).

Verificación:4 pruebas nuevas,195/195 totales; lint, formato, types, build y test:web correctos. HTTP incluye equipo concurrente/idempotente, propiedad, reload, bloqueo durante combate y rechazo de compra sin cambios. UI1440/390correcta con cero violaciones axe, sin overflow, filtros/detalle/equipar/desequipar, narrativa no equipable y pérdidas de respuesta antes/después de guardar, conservando ID a través de reload. Cuatro capturas revisadas, reporte separado y nuevo check en CI. Baseline exacto; CI06terminó verde. Sin migración nueva, dependencias ni cambios de cifras en catálogos anteriores.

## Etapa08: Home centrada en personaje y Avanzado

Home privada en `/playtest`; raíz detrás del flag hasta12. Estados vacío/activo/error, saldos reales y ficha derivada por motor; selección privada idempotente y navegación de gestión. Banner de encuentro activo, bloqueos y abandono confirmado. Avanzado monta el mismo Lab con seis modos y protección al volver. Sesiones anteriores pueden reingresar sin loop. Estado progresivo de las pantallas09–11 explícito, sin publicar Home incompleta como default. Detalles en [playtest-v2-home.md](playtest-v2-home.md).

Verificación:195/195 pruebas, lint, formato, types, build y test:web correctos; HTTP incluye permisos de páginas, sesión histórica, selección concurrente e idempotente. UI1440/390con vacío/activo/error, ficha, cambio/reload, encuentro/abandono y seis modos avanzados; cero violaciones axe y sin overflow. Capturas nuevas revisadas y CI ampliado; regresión Equipamiento/Tienda correcta, PNG históricos conservados. Baseline exacto y CI07verde. No se activó la raíz ni se modificó producción.

## Etapa09: wizard básico de siete pasos

Generador vigente compartido, tarjetas/etiquetas existentes y presentación básica sin controles técnicos/puntos libres. Borrador por perfil reproducible, decisiones parciales, cambios de dependencia confirmados, tiradas conservadas al navegar/recargar y confirmación idempotente con retorno a Home. Texto nativo, valores brutos/bonos actuales, explicación de Entrenada/Memoria, variantes y Fichas diferenciadas de negocios. Documento [playtest-v2-wizard.md](playtest-v2-wizard.md).

Verificación:3 pruebas nuevas,198/198 totales,600rutas en los diez orígenes; lint, formato, types, build y test:web correctos. UI390/900/1280/1440con siete pasos, Scholar/Foreteller/Praetorian/ceguera, error de especialización duplicada corregible, back/reload, doble click y respuesta perdida con una ficha/10pequeños, previo intacto y sin combate automático. Mundial pendiente y cancelación conservan borrador/semilla. Cero violaciones axe y sin overflow;18PNG revisados por muestra y metadatos separados, sin sobrescribir referencias anteriores. Regresión Home/Avanzado correcta; baseline congelado exacto y CI08verde. No se activó la raíz ni hubo migración/dependencias nuevas.

## Etapa10: selección y resultado de mejoras

Pantalla de Level Up, objetivos y modal de dos vistas con guardado atómico05; elegibilidad/rangos/derivados y decodificación del resultado en motor. Trap/foco/escape/retorno, guardia de petición y recuperación por mismo ID tras recarga. No hay RNG cliente, gasto de Fichas ni niveles abstractos. Documento [playtest-v2-level-up.md](playtest-v2-level-up.md).

Verificación30/11/2026:2 pruebas nuevas,200/200totales; lint, formato, types, build y test:web correctos. UI1440/390con límites,excedente,24→25→26/29→30,fallo consumido,pequeños bloqueados,Entrenada0,máximo,cristales cero,cancelación,foco/trap y respuesta perdida antes/después de aplicar con mismo ID. Cinco mejoras confirmadas por seis envíos y recursos separados al cambiar personaje. Cero violaciones axe,sin overflow,14PNG revisados por muestra y CI ampliado. Baseline idéntico y CI09verde. Sin nuevas dependencias,migración ni activación de raíz.

## Corrección de configuración durante ensayo de producción

`6e9ee4f`: diagnóstico explícito de DATABASE_URL/tablas/conexión sin exponer secretos;202pruebas y CI46406553691verde. El usuario creó PostgreSQL Neon, conectó Production, ejecutó005 y redesplegó. La siguiente captura confirmó acceso al wizard; no se inspeccionaron credenciales ni datos de producción. La rama Base pendiente es una limitación documental prevista, no un fallo de persistencia.

## Etapa11: combate básico y selector de Coliseo

Vista privada conectada al servicio06, tres columnas y adaptación tablet/móvil, mapa19zonas, tracker real por grupos, menú/defensa/presentación/log compartidos, reanudación y resultado del snapshot final. Selector ordinal con cinco tarjetas, estados y bloqueo de niveles pendientes. Detalles en [playtest-v2-combat-ui.md](playtest-v2-combat-ui.md).

Verificación30/11/2026:204/204pruebas; lint, formato, types, build y test:web correctos. UI1440/1280×720/900/390con mapa completo, centro dominante, selección token/tarjeta, movimiento, reinicio de menú, recarga sin otro POST, defensa manual con respuesta efectiva, victoria y Coliseo. Cero violaciones axe, sin overflow,24PNG revisados por muestra. Regresión compartida1/4PJ,15enemigos,replay y combate vigente162% correctos; Home/Avanzado y baseline exactos. Se corrigieron referencia de evento tras refetch, mensaje de inicio rechazado y Vigor ausente. CI ampliado para repetir esta verificación. Raíz aún sin activar; ninguna fórmula ni composición nueva.

## Etapa12: integración, QA y activación

Home predeterminada en raíz y alias `/playtest`; retorno de marca/Avanzado coherente y flag0de reversión sin tocar perfiles. Build npm prepara migraciones001–005con conexión directa o pooler, transacción única y bloqueo entre despliegues; prueba repetida y desde `apps/web`. El mecanismo no imprime credenciales. Los tests históricos abren explícitamente `/advanced`; la creación histórica sigue accesible por query. Documentación operativa, arquitectura, API, pendientes, trazabilidad y [aceptación E01–E16](playtest-v2-release.md) actualizadas.

Verificación02/12/2026: instalación limpia,205/205pruebas, lint, formato, types, build y test:web correctos; auditorías IA/integración y baseline exactos. Pasaron los20scripts UI de CI, incluidos creación histórica/actual, mejoras, equipo, Home, combate/Coliseo, dagas, contraataques, estados, IA y replay. Release UI verifica raíz, mensaje de arma faltante, doble clic único, navegación confirmada, abandono/restauración y derrota real; también reflow equivalente a200%. Cero violaciones axe en estados comprobados. Nuevas9capturas separadas; artefactos históricos conservados. [Recibo de QA](../reports/playtest-v2/release-checks.json).

El lockfile actualiza solo `cross-spawn` a7.1.2por aviso nuevo de Windows. Auditoría de producción:0vulnerabilidades;9moderadas en herramientas de lint documentadas para mantenimiento. No se agregaron paquetes ni se alteraron reglas/catálogos. Fuentes revalidadas30/11sin cambios sobre baseline24/11. CI11y corrección de navegación verdes. El usuario confirmó Neon e ingreso al wizard; no se afirma verificación autenticada independiente del despliegue final de Vercel. Niveles4/5y restantes vacíos de diseño siguen explícitamente pendientes según el plan.
