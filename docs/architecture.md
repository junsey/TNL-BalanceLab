# Arquitectura

## Portal Playtest vigente

`/` y `/playtest` montan la misma Home privada; `/advanced` conserva Lab. El flag `PLAYTEST_PORTAL_ENABLED=0` revierte temporalmente la raíz sin borrar perfiles ni deshabilitar el alias privado. Las sesiones firmadas llevan un UUID de perfil, respaldado por la cookie de identidad de este navegador; un alias compartido no concede propiedad ni recuperación entre dispositivos.

`playtest-profile.ts`, `current-creation.ts`, `current-progression.ts`, `playtest-equipment.ts` y `playtest-encounters.ts` son servicios puros del motor. `/api/playtest` aporta reloj/semillas/IDs y ejecuta cada mutación en PostgreSQL con bloqueo de fila, revisión esperada y operación idempotente. Personaje, saldo, historial, encuentro y restitución se confirman juntos en `playtest_profiles`. La UI conserva únicamente borradores y la petición pendiente del mismo ID; no concede recursos ni decide resultados.

El proveedor materializa modelos de ensayo versionados,19zonas y un PJ. La IA compartida avanza hasta una decisión legal del PJ. La finalización conserva el snapshot final antes de restituir equipo y recursos sandbox. El cliente reproduce eventos y reutiliza menú, defensa, presentación y log del Lab; consulta las mismas acciones legales, sin RNG de combate cliente ni edición de enemigos. El resultado usa las métricas del snapshot final.

Las migraciones001–005se ejecutan antes del build npm cuando existe conexión configurada. Un bloqueo transaccional coordina despliegues y todas las migraciones se confirman o revierten juntas, también con pooler. Sin conexión, el build puede completar, pero producción no sustituye la persistencia por memoria y muestra un diagnóstico explícito. Desarrollo sin autenticación usa memoria aislada y lo informa. Detalles: [persistencia](playtest-v2-persistence.md), [combate](playtest-v2-combat-ui.md), [release](playtest-v2-release.md).

`schemas` valida contratos JSON v1, `fixtures` contiene el catálogo de prueba y `engine` ejecuta lógica reproducible sin interfaz, red ni reloj. `apps/web` contiene el tablero Next.js, los workers de lote y estudios, y las rutas privadas.

Las referencias de catálogo se materializan en la configuración del encuentro. El snapshot conserva los datos de entrada y su versión aunque se edite el catálogo. Las rutas privadas validan el documento y aplican revisiones en PostgreSQL. Los lotes usan checkpoints por índice y los workers hacen el cálculo en el navegador. El replay aplica eventos con hashes de estado.

## Responsables de las decisiones

| Decisiones | Módulo responsable |
| --- | --- |
| D01, D16–D19, D26, D32–D33 | Motor de combate, condiciones y supervivencia |
| D02, D04, D22–D24, D27–D28, D30 | Escenarios, mapas y generación de encuentros |
| D03, D06, D21 | Perfiles y selección de acciones de IA |
| D05, D31 | Ejecución individual y por lotes |
| D07, D13, D15, D39 | Laboratorio, catálogos y configuración |
| D08–D09, D20, D38 | Persistencia, revisiones, sesiones y replay |
| D10–D12, D25, D29 | Interfaz táctica |
| D14, D34, D36–D37 | Estudios y analítica |
| D35 | Portabilidad ZIP |
| D40 | Integración y aceptación |
