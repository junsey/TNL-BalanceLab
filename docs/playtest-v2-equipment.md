# Playtest v2: equipamiento y tienda de consulta

Etapa07. Rutas privadas `/playtest/equipment` y `/playtest/shop`, protegidas por la sesión con ID privado; sin modificar la entrada pública hasta08–12. Catálogo único `playtest-equipment-v1` con las mismas referencias/modelos existentes de armas y armaduras, consumibles experimentales y posesiones narrativas del catálogo actual. Precios siempre `null`, moneda Fichas doradas y disponibilidad explícita. Escudos ligeros/pesados permanecen pendientes: no existen modelos completos aprobados en fixtures y no se inventan sus cifras. No hay API de compra, venta, préstamo ni concesión de objetos.

## Posesiones e instancias

Se reconocen exclusivamente los textos exactos de Diskos de servicio ya otorgados por Watchman/Forayer y se vinculan al modelo experimental existente `diskos-off`. El ID/propiedad/cantidad de la instancia no cambia; no se equipa automáticamente ni se añade Entrenamiento. La clasificación es idempotente, se persiste con revisión y se omite mientras haya encuentro activo. También sirve para personajes confirmados antes de esta etapa. Nightsuits, gorget, kits médicos, herramientas, credenciales y negocios conservan su significado narrativo; no se convierten en armadura, inyecciones o dinero adicional. Energía de capacidad desconocida no se rellena ni se vuelve infinita.

El proyector de combate usa las mismas referencias de catálogo y cantidades de consumibles poseídos, sin un regalo universal. Escudos pendientes no pueden equiparse por la API; el contrato admite modelos futuros completos sin cambiar la lógica de ranuras. No hay límite nuevo de inventario. El comercio muestra todas las referencias para consulta, incluso objetos que el personaje no posee; consultarlos no modifica la ficha.

## Gestión del equipo

`POST /api/playtest` agrega `equip`, con operationId, characterId, expectedRevision del personaje, slot (mainHand/offHand/armor) e itemId nullable para desequipar. Motor/servidor verifican propiedad, instancia, tipo, modelo utilizable, revisión y descanso. Dos manos usan el mismo ID en ambas ranuras; una instancia de una mano no puede duplicarse. Equipar un arma de dos manos requiere liberar la otra ranura y desequiparla libera ambas. Equipo incompatible se rechaza sin cambios parciales. El escudo se representa vinculado a su mano, sin instancia adicional. Guardar no gasta Vigor, Fichas ni cristales. La operación y configuración se confirman juntas y los reintentos idénticos devuelven el mismo resultado.

La pantalla tiene equipo en columna37% e inventario/detalle en63%; en móvil se apila. Ranuras fijas, cantidades, estados definidos de Durabilidad/Energía, filtros, selección y detalles reales. La comparación de arma muestra el modelo actualmente equipado. Los objetos narrativos explican por qué no se equipan. Cambios durante encuentro activo están bloqueados. Feedback: «Equipamiento guardado» solo tras confirmar/recuperar la operación en servidor.

## Tienda

Tarjetas3/2/1columnas, búsqueda por nombre y seis filtros, detalles de Dominio/Atributo, Vigor, daños, alcance, manos, requisitos, Durabilidad y campos aplicables. Información pendiente identificada por modelo. Detalle inline con foco de teclado y retorno al botón al cerrar. Mensaje único de catálogo provisional y «Precio pendiente»; no existe botón Comprar. Contrato de compra futura con IDs, comprador, cantidad, precio unitario/total, moneda, fecha y revisión validables, sin conectarlo a ninguna operación.

El hook compartido conserva una solicitud pendiente como borrador local por ID de perfil, nunca como saldo/resultado autorizado. Ante pérdida de respuesta consulta al servidor; si ya existe la operación la recupera. Si no puede confirmar, mantiene el mismo cuerpo/ID a través de reload y ofrece reintentar, bloqueando nuevas mutaciones hasta resolverlo. No acepta como autoridad un borrador editado: toda operación pasa nuevamente por las validaciones del servidor.

## Verificación

Cuatro pruebas nuevas de dominio: reconocimiento sin concesión, modelo compartido, no modificación de catálogo/global, propiedad, narrativa, idempotencia, equipo de dos manos/duplicados/ranuras, bloqueo en combate y precios/contrato futuro. La suite HTTP verifica equipar/desequipar concurrente, reload, propiedad y bloqueo durante encuentro; `buy` se rechaza y no altera inventario/Fichas. Las pruebas UI usan fixtures aislados y el motor real de equipo, con API interceptada para no modificar perfiles del servidor:1440/390px, filtros/búsqueda/detalles, narrativa no equipable, reload, pérdida de respuesta antes y después de guardar, reintento del mismo ID, ausencia de compra y axe. Persistencia real se verifica aparte mediante test:web y su DB efímera. Capturas en `reports/playtest-v2/equipment-ui`, revisadas visualmente. CI ejecuta y conserva estos reportes además de toda la UI avanzada anterior.
