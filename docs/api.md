# API privada

## Perfil Playtest

`GET /api/playtest` exige sesión con `profileId` y devuelve exclusivamente el agregado propio, vistas derivadas de personajes, catálogo de equipo y cinco niveles. Respuesta `no-store`. Una sesión histórica sin ID debe reingresar. El servidor nunca determina propiedad por alias o ID enviado por el cliente.

`POST /api/playtest` acepta JSON de hasta65536bytes, origen válido y los comandos cerrados `create`, `select`, `improve`, `equip`, `start`, `act` y `abandon`. Creación lleva receta nativa vigente; el servidor la regenera. Las mutaciones llevan `operationId` y revisión del agregado/personaje/encuentro correspondiente. Repetir la misma operación devuelve la confirmación original sin volver a tirar ni consumir. Cambiar su contenido con el mismo ID o usar revisión desactualizada devuelve409; entradas inválidas400. No existe endpoint de compra, recompensa, crédito de cristales ni carga de outcomes cliente.

`start` valida tipo `random`/`coliseum`, nivel y desbloqueo, equipo y ausencia de otro encuentro. `act` acepta solo una acción legal del PJ propio. `abandon` exige `confirmed:true`; guardar/volver o leer no abandona. Crear/cambiar/mejorar/equipar durante combate se rechaza. La finalización y recuperación son del servidor.

Los fallos de almacenamiento devuelven503con `STORAGE_NOT_CONFIGURED`, `STORAGE_SCHEMA_MISSING` o `STORAGE_UNAVAILABLE`, sin secretos. Una escritura no confirmada debe recuperarse leyendo el historial o reenviando exactamente el mismo ID y cuerpo. La cookie de perfil sobrevive al logout; perderla o cambiar SESSION_SECRET no permite recuperar propiedad por alias. Ver [persistencia](playtest-v2-persistence.md).

## Laboratorio compartido

El servidor exige cookie de sesión para recursos compartidos. Las escrituras requieren que el origen coincida con `APP_ORIGIN`. Las solicitudes JSON se limitan a 1 MiB.

| Método | Ruta | Uso |
| --- | --- | --- |
| POST | `/api/session` | Formulario con alias y contraseña compartida. |
| DELETE | `/api/session` | Cerrar sesión. |
| GET | `/api/records?kind=…` | Revisiones vigentes. La página admite cursor `after`. |
| GET | `/api/records?kind=…&id=…` | Historial de un registro. Admite cursor `before`. |
| POST | `/api/records` | Guardar documento con `kind`, `expected` y `data`. Enviar `id` al actualizar y revisión esperada 0 al crear. |
| GET | `/api/checkpoints` | Últimos lotes compartidos. |
| GET | `/api/checkpoints?job=…` | Estado, plan y checkpoints, con cursor `after`. |
| POST | `/api/checkpoints` | Confirmar un bloque con `job`, `plan`, `chunk` y `canceled`. |

La edición concurrente responde 409 con la revisión vigente. Restaurar equivale a guardar los datos históricos con la revisión vigente como base. Para importar un estudio, enviar las `dependencies` verificadas en el ZIP junto con el documento y, si existe, su `origin`. El servidor asigna nuevos IDs y conserva procedencia en la misma transacción.

El checkpoint se confirma en orden por índice. Retransmitir el mismo bloque conserva los conteos. Un bloque incompatible o fuera de orden devuelve 409. Al cerrar la pestaña, las partidas futuras dejan de ejecutarse y se pueden consultar los bloques confirmados.
