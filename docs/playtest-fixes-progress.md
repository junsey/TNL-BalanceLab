# Fixes de jugabilidad: seguimiento

Fuente de requisitos: `TNL_BalanceLab_Fixes_Jugabilidad.md`, recibido02/12/2026. HEAD inicial comprobado: `26a6c3ee229cb9ba194ca11848c54cb1a83a43e1`; remoto y CI46890593663verdes. No hay AGENTS aplicables ni cambios ajenos. El lote amplía la entrega Playtest v2 y mantiene Avanzado e históricos.

Se conserva la aprobación directa del usuario: dinero de cada origen, escudos de ensayo ligero+3/D8/1Vigor y pesado+6/D12/2Vigor; Diskos único con10Energía y controles Menor sin Vigor. Tras consultar la contradicción de precios, el usuario confirmó **usar la tabla nueva del archivo**: reemplaza la propuesta anterior de145/140/125. No se normalizan los ahorros de todos los personajes a150.

| Etapa | Entrega | Estado |
|---|---|---|
| Previa | Localidades sin descripción duplicada | `3e69815`; cuatro resoluciones del wizard correctas, remoto verificado |
| 1 | Entrenadas/Dominios elegibles en creación | `00ec920`; publicado y remoto verificado |
| 2 | Uso de armas con Dominio0 | `87eb7fa`; publicado y remoto verificado |
| 3 | Aprendizaje con riesgo de cristales | `e7cdf58`; publicado, remoto y despliegue Vercel verificados |
| 4 | Catálogo comercial, compras y ventas | `e6289e4`; publicado y remoto verificado |
| 5 | Lotes de recompensa por victoria | `8e4d00d`; publicado; corrección de prueba de rollback incluida en etapa6 |
| 6 | QA real de ciclo jugable y publicación | `b459790`; publicado, remoto y Vercel verificados; test:web también verde en CI |
| Extra | Iconos y tres pestañas comerciales | Implementado y verificado; commit de esta etapa |

Cada etapa se publica en `main` con verificación y SHA remoto. Los snapshots históricos y los saldos existentes se conservan; no se actualizan reglas de encuentros guardados silenciosamente.

## Etapa2

Los encuentros nuevos habilitan `bonus-plus-domain-v1`: el Dominio ausente equivale a0 para armas, Arrojar y Parar, manteniendo modelos, manos, Vigor, energía, condición y durabilidad. La UI distingue Dominio de Capacidad. Provider de encuentrosv2 y rulesVersion con política explícita; snapshots sin la política conservan su legalidad y hashes históricos. No cambia la elegibilidad de otras Entrenadas.

Verificación02/12:213 pruebas, lint/formato/typecheck/build correctos. Tests focales comprueban34,54, Parar26, Percepción,24/25/01/100, los modelos de armas y bloqueo por durabilidad/Vigor; restauración histórica sin política. UI actual1440/390 y API con PostgreSQL aislado correctas. La primera ejecución de test:web coincidió con el build incompleto; se repitió tras finalizarlo y pasó. No requiere migración SQL.

## Etapa1

Creaciónv4con Entrenadas/Dominios y especializaciones adicionales, búsqueda/filtros, agrupación por Atributo, fórmula y contador; Foreteller/Seers conservan su vía. V3sigue reproducible y los borradores migran tras verificar su hash, sin repetir Atributos. Avanzado conserva su histórico y enlaza el creador actual. Detalle en [playtest-fixes-creation.md](playtest-fixes-creation.md).

Verificación02/12:210pruebas, lint/formato/types/build correctos; test:web con Scholar que aprende Dagas en creación y rechazo de duplicado por API, aislamiento/SQL/concurrencia intactos. Auditoría100rutas asistidas+100mundiales por versión, vectoresv3exactos y nuevosv4separados. UI1440/1280/900/390del wizard y UI focal1440/900/390en las tres ciudades, Dominios y corrección de especialización; reload conserva elecciones, axe0/sin overflow. Baseline histórico sin cambios. No requiere migración SQL ni altera personajes ya confirmados.

## Etapa3

Aprender es una operación independiente, con catálogo autoritativo, especialización normalizada, condición Seer, revisión e idempotencia. Consume todos los cristales en éxito y fallo; total20 aprende, máximo100, no acumula fallos. Si el máximo posible es inferior a20, UI y servidor rechazan sin consumir. Generales ausentes se materializan a0 y mejoran normalmente. Las filas no aprendidas aparecen en ficha, con excepción explícita para armas. Atributos conservan su procedimiento.

La nueva entrada de Level Up permite buscar, filtrar y seleccionar Dominios/especializaciones/Facultades/otras, elegir cristales, ver riesgo y resultados por dado. Recupera operación persistida tras respuesta perdida y recarga; foco retorna al botón. No se alteran tiradas de creación ni encuentros históricos.

Verificación02/12:215 pruebas, lint/formato/typecheck/build y API PostgreSQL aislado correctos. HTTP verifica intento imposible sin consumo, aprendizaje concurrente idempotente y materialización de general. UI1440/900/390 verifica19falla,24aprende, dos intentos/dos cobros, recarga tras respuesta perdida, teclado/foco, axe0 y ausencia de overflow. Regresión completa de Level Up previa también correcta. Capturas en reports/playtest-fixes/learning. Sin migración SQL; ampliación compatible del discriminante de operaciones JSON.

## Etapa4

Catálogo comercialv3 con tabla nueva aprobada, Comprar/Vender, búsqueda/filtros, detalle/sprites, cantidades e importes, confirmación accesible y recuperación tras red/recarga. Precio y saldo calculados en servidor, ventas floor(precio/2) por unidad, equipo puesto bloqueado, sin autoequipar ni entrenar. Narrativa preservada en inventario y excluida de comercio. Escudos aprobados integrados al proveedorv3 de encuentros nuevos; snapshots previos intactos. Correspondencias y única referencia sin equivalencia (Espada larga) en docs/shop-v1.md.

Verificación02/12:218pruebas, lint/formato/types/build/test:web correctos. Transacciones HTTP reales aisladas verifican propiedad, precio falso, concurrencia, idempotencia y saldos. UI1440/900/390 con axe0, sin overflow, saldo insuficiente, compra repetida recuperada, venta/equipado. Regresión equipo y sprites1440/390 correcta. La actualización del catálogo reduce a seis las armas comerciales; el séptimo sprite/modelo sigue disponible en inventario y Avanzado. Sin migración SQL destructiva.

## Etapa5

Recompensas experimentales playtest-rewards-v1: seis tablas de diez lotes equiprobables, una tirada d10 independiente de los dados de combate. Se registra tabla/versión/lote/cantidades/encuentro/personaje/evento de victoria. Cierre, premio y desbloqueo comparten transacción; solo primera victoria de cada nivel de Coliseo, aleatorio premia cada victoria nueva. Derrota, huida, abandono e históricos no cobran. Encuentros previos sin política no migran ni ganan premios retroactivos. Niveles4/5 conservan sus composiciones pendientes.

Se conserva finalSnapshot antes de restituir el baseline autorizado, sin modificar cristales/oro salvo el premio ni crear objetos comprados extra. Resultado muestra solo recursos positivos y motivo si no cobra; Home consulta el saldo persistido. JSON agrega campos opcionales sin alterar históricos ni requerir DDL.

Verificación02/12:220pruebas, las60filas extraídas del documento como fixture independiente y comparación exacta; techos, caras1–10, idempotencia/primera victoria, derrota/huida/abandono e históricos. Reporte de60000victorias elegibles con distribución y medias, sin reajuste automático. API real PostgreSQL aislado completa tres victorias con IA, comprueba rollback SQL al cerrar, doble petición final, premio único, desbloqueo y repetición sin premio. Lint/formato/typecheck/build correctos; UI de combate y resultado/reload1440/1280/900/390 con axe0 y baseline anterior preservado. CI47011929169 de etapa3 y despliegue Vercel correctos.

## Mejora adicional solicitada durante la etapa5

Después del cierre integral: iconos para todos los artículos de Tienda y navegación en tres pestañas Armas/Armaduras (incluye escudos)/Consumibles. No se borran posesiones narrativas del inventario; permanecen fuera de la tienda comercial.

## Etapa6: QA integral

`test:web` ahora incluye el ciclo real de navegador, sesión firmada y base aislada: Scholar con Dominio de Dagas y10cristales/150Fichas de origen, compra Hacha45+Media60+Escudo25, equipo manual, combate con Hachas0/Capacidad32, victoria y lote, Home, intento19fallido y20aprendido consumiendo5pequeños cada vez, mejora de Dagas, compra/venta, primera victoria Coliseo1/desbloqueo2, repetición sin premio, reload, huida y derrota sin premio. Los resultados salen del motor y se guardan por HTTP, sin response.fulfill ni cambios a estadísticas/dinero/equipo para ganar. Solo se eligen semillas legales en el fixture SQL y se persisten dos tiradas controladas de aprendizaje para verificar recuperación idempotente. El resto de las peticiones recorre el servidor real. Transporte de cookies adaptado solo al HTTP de loopback del build aislado; producción conserva Secure.

HTTP adicional crea un Foreteller real, verifica condición Seer/aprendizaje de Facultad y rechaza no Seer; aprende especialización y rechaza su duplicado por mayúsculas, acentos y espacios. Sus cristales extra son fixture exclusivo de QA, después de comprobar concesión inicial10. Las pruebas previas mantienen personajes/históricos/narrativa y Avanzado. Capturas390/900/1440del ciclo con axe0, sin overflow ni errores de página; reporte en reports/playtest-fixes/loop.

Verificación:220pruebas, lint/formato/types/build/test:web correctos. Se corrigió el constraint temporal de rollback de recompensa: ahora se limita al perfil de prueba; antes podía chocar con revisiones mayores de otros perfiles, causa del fallo de CI47013825464. No era un fallo del cierre ni de la transacción del producto. CI47012831476 de etapa4 quedó verde.

Producción: GET de https://tnlbt.vercel.app/playtest/level-up devuelve307a/login; login devuelve200. **No se verificó el flujo privado en producción**, porque esta sesión no dispone de sus credenciales. No se inventa un QA autenticado ni se usa la base real. El ciclo privado está verificado con build de producción y SQL aislado; corresponde QA del usuario en el despliegue final.

## Entrega adicional: iconos y categorías

Tienda muestra únicamente artículos comerciales de Armas, Armaduras (incluye escudos) y Consumibles en tres pestañas, con búsqueda y Comprar/Vender. Navegación por flechas/Home/End, foco y selección accesible. Todos los13artículos tienen icono; armaduras/escudos/inyecciones se suman a las armas con la misma paleta pixelada. Se reutilizan en detalle y equipo. Narrativa e inventarios anteriores permanecen intactos.

Verificación:220pruebas y lint/formato/types/build correctos; UI390/900/1440de todas las categorías, trece sprites, compra/venta, teclado y axe0/sin overflow. Regresión de equipo/Diskos y flujo completo contra build+SQL real nuevamente correctos. Reportes de esta entrega en reports/playtest-fixes/shop-categories; no se sobrescriben referencias gráficas anteriores. CI47015423052 ya aprobó test:web sobre PostgreSQL17 y continúa las regresiones compartidas; publicación Vercel de b459790 verificada.

Cierre funcional del documento y mejora adicional: listo para QA del usuario. Límites explícitos conservados: Espada larga sin correspondencia inequívoca de modelo, composiciones de Coliseo4/5 pendientes de diseño y verificación privada del despliegue a realizar por el usuario. No se inventaron esos modelos/composiciones ni se declaró QA autenticado en producción.

## Iteración03/12: selector visible y aprendizaje mínimo10

Solicitud directa del usuario: sustituir los selects de tipos/habilidades por pestañas y lista visible, y bajar el umbral de aprendizaje de20a10. Esta decisión reemplaza el umbral del documento original para intentos nuevos.

`playtest-learning-v2` usa una constante compartida de mínimo10 entre motor y UI, y guarda minimumTraining en el resultado. Totales9fallan,10aprenden, sin acumulación entre intentos; sigue consumiendo lo seleccionado y bloquea intentos cuyo máximo no alcanza10. Mejoras ordinarias, Atributos, requisitos Seer y especializaciones conservan sus reglas. Los resultados previos mantienen versión/umbral20 y no se vuelven a tirar al reabrir o reintentar una operación confirmada. Sin migración SQL.

La ventana muestra pestañas Dominios/Especializaciones/Facultades/Otras y lista completa de habilidades pendientes por tipo, con búsqueda y Atributo. Seleccionar abre los cristales; Cambiar habilidad vuelve a la lista y devuelve el foco. No hay selects. Navegación por flechas/Home/End, diseño de dos columnas en escritorio y una en móvil. Las Facultades aprendidas se excluyen de aprender nuevamente, manteniendo especializaciones nuevas elegibles.

Verificación de esta iteración:221pruebas, lint/formato/typecheck/build correctos. API con SQL aislado acepta3pequeños (máximo12), aplica mínimo10 y consume una vez; conserva rechazos e idempotencia. Ciclo E2E real repitió creación/comercio/combate,9fallido/10aprendido, mejora y Coliseo con la nueva lista. UI1440/900/390 verifica ausencia de selects, cuatro pestañas, listado completo por tipo, búsqueda, teclado, Cambiar habilidad/foco y respuesta perdida con reload. Capturas nuevas en reports/playtest-fixes/learning-v2; referencias anteriores preservadas.

## Iteración03/12: equipo y continuidad de combate

Inventario permite arrastrar armas, armaduras y escudos propios a ranuras compatibles; conserva botones encima del detalle para móvil/teclado. La previsualización usa el mismo validador puro del motor. Se rechazan objetos ajenos, ranuras incompatibles y cambios durante encuentro o escritura pendiente. No hay concesiones ni equipamiento optimista. Los equipados tienen tarjeta, icono, recursos y × con nombre accesible; consumibles conservan su icono.

Diskos apagado/encendido son adaptadores del mismo objeto y ahora ambos modelos tienen dos manos, revisión2, catálogo playtest-equipment-v4 y proveedor playtest-presets-v4. Equipar ocupa ambas manos y desequipar cualquiera libera las dos; no desplaza escudos ni armas distintas. Solo fuera de encuentro se completa la segunda mano libre de un Diskos antiguo. Si hay conflicto se conserva y permite quitar el objeto incompatible. Snapshots/encuentros ya guardados mantienen sus modelos y hashes originales. El menú Ataque ofrece Encender/Apagar Diskos directamente con el control Menor existente; no gasta Energía al encender y muestra el ataque del modo vigente.

Playtest registra un end automático cuando ambas acciones se consumen, incluido Respirar después de gastar Mayor; no salta reacciones pendientes. La presentación recorre los pasos intermedios hasta el último intercambio visible, espera aceptación final y mantiene defensa manual. Los pasos administrativos posteriores no esconden ese resultado. Victoria/derrota/huida muestran diálogo modal con fondo oscuro, recompensa y Home; se puede cerrar para revisar y reabrir. Comandos pasan a un footer amplio con tres atajos en una línea. Combate aleatorio usa el mismo botón principal que Coliseo.

Verificación:223pruebas, typecheck, lint, formato y build; test:web con build de producción, sesión firmada y SQL aislado cubre de nuevo el ciclo completo y persistencia. UI de equipo1440/390, Home1440/390 y combate1440/1280/900/390 sin overflow ni violaciones axe; pruebas de arrastre real y de encendido directo. Prueba normal de animación confirma avance automático hasta aceptación final sin pulsaciones intermedias; una ejecución durante recompilación HMR se repitió en estado estable. Reportes nuevos en reports/playtest-fixes/equipment-drag y combat-corrections. Producción privada no verificada por falta de sesión autenticada; no se usó su base.

Siguiente lote solicitado: TNL_BalanceLab_Update_Combate_Vigor.md, seis etapas todavía pendientes al cerrar esta iteración. Se preserva el mínimo de aprendizaje10 solicitado directamente por el usuario; la referencia previa a20 no lo revierte.

Corrección de CI posterior: la prueba release-ui para inicio sin arma vaciaba solo mainHand y dejaba la segunda mano del Diskos. Eso generaba correctamente combinación inválida en vez del caso esperado sin arma. El fixture ahora guarda/restaura el equipo completo y vacía ambas manos; no cambia validación del producto ni expectativas. test:playtest-release-ui1440/390/720 al200% pasó con inicio inválido/válido, doble clic, abandono, recuperación y derrota real. En CI47169887380 ya pasaban motor, build, PostgreSQL17/test:web y las regresiones de combate anteriores a ese caso.
