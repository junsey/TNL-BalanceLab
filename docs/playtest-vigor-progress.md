# Combate y recuperación activa

Solicitud: `TNL_BalanceLab_Update_Combate_Vigor.md`, recibida03/12/2026, después del bloque de correcciones de equipo/combate. Este documento registra implementación; las seis etapas no se consideran terminadas por crear el contrato.

## Baseline y fuentes

Antes de editar: fetch de origin/main sin divergencias. Baseline solicitado1efeec6; después35140017d205a00372810693ea26b7d7d908d9b2 contiene las correcciones autorizadas de equipo, Diskos a dos manos, presentación, fin de turno y footer. Su SHA remoto fue comprobado; Vercel publicó correctamente. No se revierte ese diseño con la referencia al layout anterior del nuevo documento.

Consulta autenticada de Google Docs03/12/2026: CORE03 Combate `1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI`, modificado03/12/2026 13:29:57UTC; CORE01 Resolución `1VStCBzbHJWPHsW_VRNJdnbKklWAmD8bzZrSTDDeskHY`, modificado02/12/2026 13:39:37UTC. El CORE03 ya contiene perfiles, Guardia, Apuntar, Amagar y los valores experimentales solicitados. CORE01 conserva enfrentadas ordenadas por Capacidad, empate favorece primero, naturales01/100 y ambos fallan sin vencedor. No se editan los manuales.

El aprendizaje mínimo10 fue orden directa posterior del usuario y está documentado en playtest-fixes-progress.md; se conserva `playtest-learning-v2`. La referencia anterior a20 no modifica este lote ni bloquea el desarrollo.

## Etapa01: contrato y datos

Archivos: schemas/src/attack-profiles.ts y exportación/opcional en weapon; engine/src/attack-profiles.ts y exportación; fixtures/src/weapon-attack-profiles.ts; engine/tests/attack-profiles.test.ts.

Versiones nuevas independientes: `weapon-attack-profiles-v1`, `core03-combat-vigor-v1`, `core03-weapon-profiles-2026-12-03-v1`. Contrato estricto de identidad, nombre, daño, extras, costes y permisos de efectos/estados/lesiones. Resolver exacto, sin cambiar automáticamente perfil por recursos, devuelve copia congelada. Daños constantes no consumen RNG; mitad/cuarto no se acumulan. Se conservan modelos anteriores íntegros y los perfiles no se activan en encuentros hasta completar su propagación de etapa02.

Inventario: siete armas físicas y ocho adaptadores internos: daga, espada-corta, espada-ancha, hacha, espadon, lanza, diskos-off y diskos-on. Valores contenidos1/1d4/1d4/1d6/1d8/1d6/1d8; preciso conserva sus expresiones originales y Vigor1/1/2/2/3/3/3. Diskos encendido solo especial4d8+4, extras1d8/2d8, Vigor3/Energía1. Ambos adaptadores comparten identidad física diskos-off y dos manos. Para contenido/preciso físico es obligatorio apagar con el control existente; no se ofrece un perfil físico que evite ese gasto de Menor. Sin cambio de reserva10, recarga, activación ni precios. Espada ancha conserva ID y no se confunde con Espada larga pendiente. Ningún objeto comercial nuevo. Acciones naturales de criaturas y modelos históricos ajenos al catálogo humano se conservan sin perfiles inventados.

Pruebas focales: tres casos verifican schema, constantes, RNG intacto, extras, equivalencia exacta de daño preciso con las ocho armas anteriores, manos, modos, captura inmutable, siete identidades físicas, precio único Diskos100 y modelos anteriores intactos. Regresión completa:226pruebas aprobadas, lint, format:check, typecheck y build correctos. Etapa01 cerrada; publicación como commit independiente con comprobación del SHA remoto. El circuito HTTP/SQL/navegador real pasó en3514001 y se repetirá con las mecánicas nuevas en etapa06.

## Pendientes

02 Resolución/legalidad y captura en comandos/Impact/continuaciones/replay.03 Recuperación y preparación persistente con turnos reales; amago separado de Impact.04 IA y reporte reproducible.05 UI compartida y QA de flujos.06 integración SQL/navegador autenticado aislado/publicación. Ninguna de estas cinco etapas se declara implementada en la entrega de datos.

## Etapa02: resolución y legalidad

Etapa01 publicada en8eb1ca8e37fec3aed08ad9c37024afc1ab5c9231, SHA remoto confirmado. Etapa02 modifica schemas/index, engine/attack, tactical, attack-profiles, versions y profile-resolution.test. Reglas nuevas opt-in por attackProfilesVersion; motor0.16.0-combat-vigor. Los inicios normales todavía conservan el modelo anterior hasta completar IA/UI y activación de integración; no se cambian encuentros en curso. Informes distinguen motor y reglas y no mezclan ambas series.

Perfil explícito en ataque, oportunidad aceptada, preparación y Barrido. La lista legal enumera perfiles exactos y step rechaza la omisión o sustitución ilegal; canAttack sin elección es únicamente una consulta de existencia de alguna opción, nunca declara un ataque. El Impact congela datos del perfil y modelo, conservados en continuación, segunda daga, evento y replay. Preciso paga su coste, contenido0. Se conservan controles/Energía del Diskos: agotarse no lo cambia automáticamente al perfil físico; apagarlo sigue siendo necesario. Preparar no paga hasta dispararse y omite un preciso que entonces no pueda pagarse. Oportunidades contenido/preciso conservan el límite por adversario/ronda. La pareja guarda el mismo perfil y paga una vez; hasta4golpes cuestan0/2. Se conserva la interrupción vigente sin nueva política.

Contenido tira daño propio y +1/+2 por grado no acumulativos, mantiene defensa/reducción/desgaste/pifia y deshabilita efectos ofensivos/estados/lesiones. Preciso conserva daño; Barrido exige preciso y recargo1. Arrojar mantiene preciso,+1d6, Percepción y caída, sin variante contenida. Talentos históricos de contraataque no se habilitan en CORE actual (la validación ya los excluía); en su modelo previo conservan sus reglas. No se activa ningún módulo de consecuencias pendiente.

Verificación:235pruebas, lint, formato, typecheck y build correctos. Nueve regresiones nuevas cubren0Vigor, selección obligatoria,01/100, grados, arma rota/incapacidad/manos, captura independiente del arma actual, cuatro golpes, reducción por golpe, preparación con reload y pago al disparar, oportunidad gratis/límite/continuación/hash, Arrojar y Diskos sin Energía. Comparación de informes e históricos congelados correctos. Etapa02 cerrada para commit y push independiente.

Pendientes actuales:03,04,05,06. No se declara disponible al jugador el selector nuevo antes de completar05/06.

## Etapa03: recuperación y preparación

Etapa02 publicada enae115929fc51f546fcf1ff46b44f9b484d1d22aa, SHA remoto confirmado. La recuperación activa tiene contrato propio `active-preparations-v1`, opt-in por preparationsVersion y motor0.17.0-active-recovery: los encuentros0.16 de perfiles no adquieren acciones nuevas al reabrirse. Estado por actor con número de turno propio, Guardia hasta siguiente turno y Apuntar utilizable en el siguiente. Los cambios de pasos/animaciones/acciones intercaladas no gastan su duración. Renovar no acumula.

Guardia, Apuntar y Amagar consumen Mayor, recuperan min(2,hueco) inmediatamente incluso a0o máximo, preservan Menor y no terminan el turno. Guardia tira nuevo d20 en cada Esquivar/Parar y suma a Capacidad; Bloquear suma a Resistencia de escudo sin otro d100. No modifica costes ni naturales, no se gasta por la primera defensa y none no tira d20. El evento guarda base/d20/total. Apuntar consume el beneficio en el primer Arrojar del siguiente turno, acertado o fallado, congela capacityBonus en el contexto de Resistencia del Impact y expira al acabar ese turno si no se usa. Solo Arrojar tiene actualmente un contrato mecánico inequívoco a distancia; se prueba con un modelo de fixture marcado Arrojadiza, sin inventar un arco ni alterar el catálogo comercial. Pendiente la cobertura de futuros arcos/armas de fuego cuando tengan modelo aprobado.

Resolver central CORE01 enfrentado aplica orden por Capacidad, empate inicia atacante, comparación estricta y naturales de ambos participantes, sin tiradas posteriores cuando el primer01/100 decide. Amagar usa Presencia+Engaño y Percepción+Intuición reales; el adaptador Playtest conserva entrenamientos catalogId engano/intuicion como deception/intuition. Solo objetivo Cerca visible/vivo. Criaturas sin Intuición explícita no se ofrecen como blanco: no se asume0ni se inventa Capacidad. Los presets actuales de fauna carecen de esa habilidad; Guardia/Apuntar siguen siendo recuperaciones humanas y no se conceden a criaturas.

El pendiente de amago es distinto de Impact, se guarda/reproduce y bloquea el avance. Fuerza una de las defensas legales con coste; no existe none si hay alternativas. Sin reacción válida termina sin efecto adicional. Al elegir se paga una sola vez y no se lanzan dados defensivos sin resultado útil: tampoco d20 de Guardia, daño, desgaste, estados, contraataques ni desplazamientos ficticios. Se conserva Engaño/Intuición y recuperación aunque falle. Esta interpretación de gasto sin tirada está autorizada por el documento, se registra como FEINT_REACTION y no como DEFENSE de impacto.

Archivos nuevos active-preparations.ts/opposed-test.ts y pruebas; cambios en action, attack, tactical, resistance, versions, adaptador y etiquetas compartidas. Pruebas focales7casos incluyen cap, turnos propios, varias defensas/dados, escudo, none, enfrentadas/empates/naturales, amago recargado y pago único sin daño, fuera de Cerca/sin Vigor, Apuntar hit/miss/01/100, bloqueo sin repetir bono, expiración, uso en Arrojar real y reapuntar. Verificación integral:242pruebas aprobadas, lint, formato, typecheck y build correctos. Etapa03 cerrada para commit/push independiente. Faltan04/05/06; no se declara QA de producción.
