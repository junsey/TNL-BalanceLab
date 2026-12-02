> Archivo de referencia histórica del 11/11/2026. Sus fórmulas y tablas anteriores a Resistencia no validan el CORE actual. La trazabilidad vigente se documenta en core-calculation-1.2.md, combat-documents-1.3.md y core-combat-1.4.md; CORE 01/02/03 tienen precedencia.

# Trazabilidad de reglas

## Entrega vigente Playtest v2 ·30/11/2026

Las tablas históricas inferiores se conservan como evidencia de su versión. Para las correcciones actuales prevalecen la [auditoría de90contratos y23Arquetipos](playtest-v2-audit.md), los [commits01–12](playtest-v2-progress.md) y la [matriz E01–E16](playtest-v2-release.md). Los ocho manuales mantienen la modificación24/11/2026 al revalidar sus metadatos el30/11: [evidencia](../reports/playtest-v2/release-sources.json).

| Contrato vigente | Implementación/evidencia |
|---|---|
| Atributos1–30, bono2A+2, Capacidad sin tope, grados/01/100 | `current-rules.ts`, `current-combat.test.ts`, etapa02–03 |
| Reservas y combate con Resistencia vigente | `skills.ts`, `attack.ts`, `tactical.ts`, pruebas CORE y stage03 |
| Creación sin20puntos,52habilidades,23Arquetipos, variantes/posesiones | `current-creation.ts`, `current-creation-source.ts`, vectores congelados/600rutas, etapa04/09 |
| Cristales iniciales únicos y progresión CORE04 | `playtest-profile.ts`, `current-progression.ts`, SQL concurrente/rollback y UI de mejoras, etapa05/10 |
| Inventario propio, equipo por instancia, catálogo sin compra | `playtest-equipment.ts`, API cerrada, etapa07 |
| Un encuentro privado, IA enemiga, cinco niveles y restitución | `playtest-encounters.ts`, proveedor versionado, HTTP/fixtures de niveles1–5, etapa06/11 |
| UI sin RNG autoritativo ni control de enemigos | componentes compartidos, replay con hashes, pruebas de combate/defensa, etapa11 |
| Datos históricos y capacidades experimentales | baseline exacto y regresión Lab bajo `/advanced`; reglas pendientes explícitas |

Fuentes consultadas el 11 de noviembre de 2026. Las referencias apuntan al documento y a la sección de la revisión consultada. La columna de pruebas distingue cobertura disponible de criterios pendientes.

| ruleId | Referencia | Estado | Módulo | Pruebas |
| --- | --- | --- | --- | --- |
| ROLL-D100 | [CORE 01](https://docs.google.com/document/d/1VStCBzbHJWPHsW_VRNJdnbKklWAmD8bzZrSTDDeskHY/edit) · DEFINIDO · tirada, umbrales, extremos y modificadores | confirmed | engine/dice | T01–T04 |
| PC-DERIVED | [CORE 02](https://docs.google.com/document/d/15D3CWXjoYmwbRMJFsUhT0F7Le5_idJLIfMG-GFGoSdo/edit) · Valores derivados al terminar creación | confirmed | engine/character | T05–T07 (parcial) |
| HP-MAX | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · Banco de pruebas de balance · Salud humana provisional | experimental | engine/character | Salud 37 |
| ATTACK-TARGET | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · DEFINIDO · Dominios y probabilidad de ataque | confirmed | engine/character | T05 |
| ATTACK-DAMAGE | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · Secuencia de daño y Salud para playtesting · pasos 1–6 | confirmed | engine/attack; engine/playtest | Ensayo pasivo y pruebas tácticas |
| EQUIPMENT | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · Banco de pruebas de balance · armas, Diskos y armaduras | experimental | fixtures | Validación al cargar fixtures |
| DEFENSE | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · Defensas activas; secuencia de daño · pasos 1–4 | confirmed | engine/attack; engine/tactical | T10–T11 y T13–T14; T12 pendiente |
| INITIATIVE | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · Apertura del enfrentamiento | confirmed | engine/combat-math; combate | T18 en aritmética y orden de tiradas |
| ACTIONS | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · Economía de acciones y Vigor; preparación de acciones | confirmed | engine/tactical | T08; acciones preparadas pendientes |
| RECOVERY | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · Recuperación de Vigor | confirmed | engine/combat-math; engine/tactical | T09 |
| ZONES | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · Movimiento, distancias y zonas hexagonales; ataques de oportunidad | confirmed | engine/tactical | T17 y T21; T15–T16 pendientes |
| AGONY | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · Estados de Salud · umbrales provisionales para pruebas | experimental | engine/tactical | T19 |
| LIGHT | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · Visibilidad | experimental | mapas | T27 pendiente |
| TABLES | [CORE 03](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · Pendiente de diseño y validación | pending | engine/attack; engine/tactical | Diagnóstico T38; T20 pendiente |
| ARMOR | [CORE 04](https://docs.google.com/document/d/16ix5U6S3a8j1KlezqWSZY-o3fuS9CnyLWBgXAtRlqiY/edit) · DEFINIDO · Protección y reducción directa | confirmed | engine/playtest; equipo | T06 parcial |
| INJURY | [CORE 05](https://docs.google.com/document/d/1qbFScgrel13i95FEDC7V3SV6URLmPWLBrE35DEdJ5mw/edit) · DEFINIDO · separación de Salud y lesiones | confirmed | condiciones | Pendiente |
| PROGRESSION | [CORE 06](https://docs.google.com/document/d/1q3YK3hURoJ3SZoIwnBBDUfWTD8pEoJeRsSUzKVPxMZ8/edit) · DEFINIDO · entrenamiento y memoria | pending | Fuera de alcance v0 | Fuera de alcance |

## Revisiones consultadas

- [01 - Resolución de acciones](https://docs.google.com/document/d/1VStCBzbHJWPHsW_VRNJdnbKklWAmD8bzZrSTDDeskHY/edit) · `AHj4eMT6n9Zexn-4H6O4ZaQ3xPCqw-o_fWA15qdiogB2eP75mLFofnlbN9WJZtK94tvS-Zz17ttZnh9zNUyV0LK99uNBHSbpsco_CijOQwo`
- [02 - Creación de personajes](https://docs.google.com/document/d/15D3CWXjoYmwbRMJFsUhT0F7Le5_idJLIfMG-GFGoSdo/edit) · `AHj4eMTnuwmUnn0nKlsJzvBBhm8BXcwzIJDCjKhtRBQ-Dpp-E9s0B4f7seDFgKuYu2e2eCeHcyJ7od0bxT4N37Ca9c864CSD4IffGdrF90Q`
- [03 - Combate](https://docs.google.com/document/d/1sXRXLuB6rFQ8XTGH0BesdaFhgWm0mcIBm4Rtb8Y_ZsI/edit) · `AHj4eMTLFzI610E-f2608eI6BVsDt7UIv-3up9ndrXkHd08TlBGfk7sbIakRFwFWPmZ0Wqs9kpE-rUlav8IgZuCjb5yN7cS7bZ2SM1SbJXE`
- [04 - Vulnerabilidad y armaduras](https://docs.google.com/document/d/16ix5U6S3a8j1KlezqWSZY-o3fuS9CnyLWBgXAtRlqiY/edit) · `AHj4eMTYwM5QeXFWcCaPmlwFOsNVadKcGd6ZXbEU9OWAcuCcOO3X_HSqEBIMRpvrXflJ8_jz2mYvdP4mD8KylylIJkyiiP7meMFuJDeSUpU`
- [05 - Salud y consecuencias](https://docs.google.com/document/d/1qbFScgrel13i95FEDC7V3SV6URLmPWLBrE35DEdJ5mw/edit) · `AHj4eMQwmofKCvgFZv_nLdf9Sii04pdi86efVFqy3sqCXM67qPVd6e9jKOhxApL6wCrfCvBfuP5zqQDwbjx1Dthl0AEacoxIpE7dwT4mOcQ`
- [06 - Progresión](https://docs.google.com/document/d/1q3YK3hURoJ3SZoIwnBBDUfWTD8pEoJeRsSUzKVPxMZ8/edit) · `AHj4eMRyRgbDV2Vuc5uzkGqIBWPyquOkq-gehWZCIXS1FitfUoBArcfwDWWQ8SsiJMMctG_LG-eyEXWcK6H8kQ2xO30fGEmTskAXoGR-lOQ`
