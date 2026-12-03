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
