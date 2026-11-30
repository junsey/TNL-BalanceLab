# Combate básico y Coliseo: etapa11

La Home inicia un encuentro aleatorio con un clic o abre el selector ordinal de cinco niveles. El servidor sigue siendo la única autoridad para inicio, acciones, reacciones, IA, finalización y recuperación. Se reutilizan `CombatLayout`, `PartyBar`, `CommandMenu`, `TacticalBoard`, `EnemyPanel`, `CombatExchange`, `EncounterWindow` y los registros existentes; el formato de acciones se extrajo sin cambiar sus reglas.

La vista de `/playtest/combat/[id]` restaura y valida el snapshot inicial, reproduce el registro con `replayTacticalEvent` y compara su estado con el guardado. Rechaza discrepancias en el registro y snapshot final. No resuelve acciones ni lanza dados. Las métricas del resultado salen de `coliseumMetrics` sobre el estado final anterior a la restitución; no se calculan desde el personaje ya restaurado.

El diseño básico tiene un PJ a la izquierda con recursos, Resistencia, equipo plegable y el menú actual anclado debajo; mapa central de19zonas ajustado a su contenedor; enemigos identificados E1/E2 a la derecha. En tablet los enemigos bajan; en móvil el orden es ficha, mapa, acciones y enemigos. El vínculo token/tarjeta funciona con teclado y ratón. La ausencia de Vigor no se representa como0/0. Los enemigos incapacitados conservan texto legible y estado explícito.

El tracker refleja los tres grupos del motor y su fase real, incluyendo reacciones pendientes, sin imponer orden individual ni habilitar control de enemigos. La iniciativa es consultable sin un modal obligatorio. La presentación consume secuencialmente los eventos confirmados, detiene la IA de servidor ante decisiones del PJ y conserva Continuar al final de cada intercambio. La recarga no repite acciones ni reproduce involuntariamente una acción ya consumida al recrearse sus objetos. Reduced motion, velocidad y continuación automática solo afectan a la presentación. El último intercambio puede reproducirse sin modificar el encuentro.

Todos los envíos usan el ID idempotente/revisión del servicio05–06 y bloquean clics simultáneos. El menú vuelve al inicio después de la acción. Una petición sin confirmar mantiene el mismo ID y el acceso al reintento. Un inicio rechazado conserva el motivo (por ejemplo, equipar un arma poseída), en lugar de borrarlo con una segunda lectura. Salir a Home conserva el encuentro; abandonarlo exige confirmación. La finalización no inicia otro encuentro ni concede recompensas.

Los niveles4/5 continúan pendientes de composición aprobada. No se inventaron criaturas, precios, recompensas ni balance; el aviso de ensayo parcial conserva las omisiones documentales del motor actual.

## Evidencia

- `apps/web/tests/playtest-combat-view.test.ts`: replay de cada decisión de un encuentro real del servicio, igualdad con snapshots, métricas, detección de registro/final alterados y abandono anterior a restitución.204tests totales.
- `scripts/test-playtest-combat-ui.ts`: capturas1440×900,1280×720,900y390;19hexágonos completos, centro dominante, vínculo de selección, movimiento real por HTTP simulado con servicio puro, menú reiniciado, recarga sin otro POST, defensa manual y resultado, victoria real y selector con cinco niveles/pending. Sin control de enemigo, sin overflow y cero violaciones axe.
- HTTP con PostgreSQL aislado en `test:web` mantiene cobertura de aislamiento, revisiones, doble inicio/acción, reintento y restauración del servicio compartido. Las capturas y métricas solo usan perfiles de ensayo, nunca datos de usuarios.

El acceso básico continúa en `/playtest` hasta la activación12. Esta etapa no activa la raíz ni aplica migraciones de producción.
