# Tienda y equipo: iteración aprobada

El usuario autorizó habilitar compras y definir precios de ensayo manteniendo el dinero de cada origen. El02/12 confirmó **usar la tabla nueva de Fixes de jugabilidad**, que reemplaza la propuesta inicial145/140/125. Equipo básico: media60+espada corta30+escudo ligero25=115; Diskos100 y pesada100. Los orígenes conservan su riqueza real y pueden permitir otras combinaciones.

## Catálogo comercialv3

Solo `commercial:true`, precio entero definido y modelo del mismo tipo permiten comprar o vender. Narrativa y referencias siguen en inventario, fuera de la tienda. No hay restricción por origen o Dominio ni equipamiento automático. Precios por ID: daga15, espada-corta30, lanza35, hacha45, espadon70 (arma pesada), diskos-off100, ligera35, media60, avanzada100 (pesada), shield-light25, shield-heavy45, medical-injection10, stamina-injection8. `espada-ancha` conserva modelo e inventario, sin venta: no se presume equivalente a Espada larga50, cuyo modelo inequívoco falta.

Compra y venta son operaciones server-side atómicas con revisión, idempotencia y precio de catálogo. Cada arma/armadura/escudo tiene UUID propio; consumibles admiten cantidades. Venta=floor(precio/2) por unidad, bloqueada si equipado. No hay comercio en combate activo. Las compras incluyen Durabilidad inicial y Diskos10Energía; no conceden entrenamiento ni alteran creación. Los escudos usan exclusivamente los parámetros provisionales aprobados. Sin migración SQL: JSON admite nuevo origen purchase y nuevos tipos de operación; los valores previos siguen válidos.

Verificación etapa4:218pruebas, lint/formato/types/build/test:web correctos; HTTP real aislado prueba precio falso, narrativa, propiedad, compra/venta repetida y dos pestañas. UI1440/900/390 prueba saldo insuficiente, cantidades, compra2dagas, venta7, equipado bloqueado, respuesta perdida y recarga, axe0 y sin overflow. Capturas nuevas en reports/playtest-fixes/commerce. Las capturas shop-v1/sprites conservan la referencia de siete modelos, aunque ahora la tienda muestra seis armas comerciales.

## Una instancia de Diskos

La entrega adicional del02/12 organiza Tienda en tres pestañas: Armas, Armaduras (incluye escudos) y Consumibles. Se conserva Comprar/Vender y la búsqueda dentro de cada pestaña. Flechas izquierda/derecha y Home/End cambian la pestaña; hay una sola parada de Tab y estado seleccionado accesible. Se excluyen narrativa y referencias del catálogo comercial sin borrar inventarios.

Todos los13artículos comerciales tienen sprite:6armas,3armaduras,2escudos y2inyecciones. `ItemSprite` reutiliza armas y agrega geometría pixelada para vestimenta ligera/placas media y pesada, escudos ligero/pesado e inyecciones médica/estamina con fluidos diferentes. Las mismas imágenes aparecen en detalle e inventario utilizable. No se descargan assets ni se cambian reglas o precios.

UI de categorías1440/900/390:13iconos, tres pestañas en una fila, compra y venta sin narrativa, teclado/foco, axe0/sin overflow. Regresiones de comercio, equipo y Diskos correctas; el ciclo real de test:web se repitió con la navegación nueva. Capturas en reports/playtest-fixes/shop-categories; las referencias previas se conservan.

La tienda y el inventario representan un arma con dos modos, no dos productos. Los modelos internos apagado/encendido permanecen para interpretar ataques y archivos históricos; solo el objeto físico aparece en el catálogo. El ID anterior apagado se mantiene compatible. Los IDs antiguos encendidos de inventarios en descanso se normalizan sin borrar instancias, cambiar cantidades o tocar snapshots ya guardados.

Configuración provisional aprobada por el usuario:10Energía,1por ataque encendido, Menor sin Vigor para encender/apagar o extender/retraer. Empieza apagado, no recarga durante el encuentro y se restituye al finalizar el ensayo. Se conserva Energía ya gastada al normalizar una reserva existente. Los escudos aprobados para la siguiente parte son ligero+3/Durabilidad8/1Vigor y pesado+6/Durabilidad12/2Vigor, sin absorción extra ni nuevo desgaste.

Sprites originales de código en `weapon-sprite.tsx`: daga, espada corta, espada ancha, hacha, espadón, lanza y Diskos. Son SVG de píxeles enteros, comparten paleta y se reutilizan en tienda/inventario/detalle. El Diskos tiene un disco cortante fijado al mango; el modo encendido modifica su borde luminoso. No se descargaron ni generaron assets externos.

Verificación de esta parte:206pruebas, types/lint/formato/build; UI de equipo y sprites1440/390con siete armas físicas, un Diskos/dos modos, sin overflow ni violaciones axe. Las capturas nuevas están en `reports/shop-v1/sprites`; se conservan las referencias de la entrega anterior.
