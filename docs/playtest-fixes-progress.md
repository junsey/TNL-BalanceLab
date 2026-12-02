# Fixes de jugabilidad: seguimiento

Fuente de requisitos: `TNL_BalanceLab_Fixes_Jugabilidad.md`, recibido02/12/2026. HEAD inicial comprobado: `26a6c3ee229cb9ba194ca11848c54cb1a83a43e1`; remoto y CI46890593663verdes. No hay AGENTS aplicables ni cambios ajenos. El lote amplía la entrega Playtest v2 y mantiene Avanzado e históricos.

Se conserva la aprobación directa del usuario: dinero de cada origen, escudos de ensayo ligero+3/D8/1Vigor y pesado+6/D12/2Vigor; Diskos único con10Energía y controles Menor sin Vigor. Tras consultar la contradicción de precios, el usuario confirmó **usar la tabla nueva del archivo**: reemplaza la propuesta anterior de145/140/125. No se normalizan los ahorros de todos los personajes a150.

| Etapa | Entrega | Estado |
|---|---|---|
| Previa | Localidades sin descripción duplicada | `3e69815`; cuatro resoluciones del wizard correctas, remoto verificado |
| 1 | Entrenadas/Dominios elegibles en creación | Implementado y verificado; commit de esta etapa |
| 2 | Uso de armas con Dominio0 | Pendiente |
| 3 | Aprendizaje con riesgo de cristales | Pendiente |
| 4 | Catálogo comercial, compras y ventas | Pendiente de implementación y decisión de precios |
| 5 | Lotes de recompensa por victoria | Pendiente |
| 6 | QA real de ciclo jugable y publicación | Pendiente |

Cada etapa se publica en `main` con verificación y SHA remoto. Los snapshots históricos y los saldos existentes se conservan; no se actualizan reglas de encuentros guardados silenciosamente.

## Etapa1

Creaciónv4con Entrenadas/Dominios y especializaciones adicionales, búsqueda/filtros, agrupación por Atributo, fórmula y contador; Foreteller/Seers conservan su vía. V3sigue reproducible y los borradores migran tras verificar su hash, sin repetir Atributos. Avanzado conserva su histórico y enlaza el creador actual. Detalle en [playtest-fixes-creation.md](playtest-fixes-creation.md).

Verificación02/12:210pruebas, lint/formato/types/build correctos; test:web con Scholar que aprende Dagas en creación y rechazo de duplicado por API, aislamiento/SQL/concurrencia intactos. Auditoría100rutas asistidas+100mundiales por versión, vectoresv3exactos y nuevosv4separados. UI1440/1280/900/390del wizard y UI focal1440/900/390en las tres ciudades, Dominios y corrección de especialización; reload conserva elecciones, axe0/sin overflow. Baseline histórico sin cambios. No requiere migración SQL ni altera personajes ya confirmados.
