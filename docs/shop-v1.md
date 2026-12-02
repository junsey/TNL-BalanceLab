# Tienda y equipo: iteración aprobada

El usuario autorizó habilitar compras y definir precios de ensayo manteniendo el dinero de cada origen. Referencia150Fichas: armadura media80+espada corta40+escudo ligero25=145. Diskos140impide añadir armadura ligera30con ese presupuesto; pesada125impide dos dagas de15. Otros orígenes conservan su riqueza real.

## Una instancia de Diskos

La tienda y el inventario representan un arma con dos modos, no dos productos. Los modelos internos apagado/encendido permanecen para interpretar ataques y archivos históricos; solo el objeto físico aparece en el catálogo. El ID anterior apagado se mantiene compatible. Los IDs antiguos encendidos de inventarios en descanso se normalizan sin borrar instancias, cambiar cantidades o tocar snapshots ya guardados.

Configuración provisional aprobada por el usuario:10Energía,1por ataque encendido, Menor sin Vigor para encender/apagar o extender/retraer. Empieza apagado, no recarga durante el encuentro y se restituye al finalizar el ensayo. Se conserva Energía ya gastada al normalizar una reserva existente. Los escudos aprobados para la siguiente parte son ligero+3/Durabilidad8/1Vigor y pesado+6/Durabilidad12/2Vigor, sin absorción extra ni nuevo desgaste.

Sprites originales de código en `weapon-sprite.tsx`: daga, espada corta, espada ancha, hacha, espadón, lanza y Diskos. Son SVG de píxeles enteros, comparten paleta y se reutilizan en tienda/inventario/detalle. El Diskos tiene un disco cortante fijado al mango; el modo encendido modifica su borde luminoso. No se descargaron ni generaron assets externos.

Verificación de esta parte:206pruebas, types/lint/formato/build; UI de equipo y sprites1440/390con siete armas físicas, un Diskos/dos modos, sin overflow ni violaciones axe. Las capturas nuevas están en `reports/shop-v1/sprites`; se conservan las referencias de la entrega anterior.
