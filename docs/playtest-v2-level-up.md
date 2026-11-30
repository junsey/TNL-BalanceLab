# Playtest v2: Level Up y diálogo de cristales

Etapa10. `/playtest/level-up` reemplaza el estado pendiente por selección de Habilidades/Atributos y un modal real de dos vistas. No agrega niveles, XP ni gasto obligatorio de los diez pequeños. Saldo real por tamaño con dado, objetivo antes de cristales, límites y requisitos del motor. Las Facultades solo aparecen para Seer, las especializaciones conservan su identidad y las Entrenadas en0 explican aprendizaje pendiente. No se calcula ni tira un dado de mejora en React.

## Selección y resultado

Elegibilidad, rangos potenciales, tope de intentos, tamaños habilitados y presentación antes/después salen de helpers puros del mismo módulo de progresión. Las cantidades solo se editan con −/+ dentro de saldo/límites. Habilidad muestra mejora efectiva posible y pérdida de excedente; Atributo muestra umbral e intentos independientes en orden medianos/grandes, deshabilita pequeños y conserva medianos en25–29. Sin cristales elegibles el diálogo permite cerrar pero no confirmar. No hay coste de oro.

Confirmar usa la operación atómica05 con revisión e ID estable. Bloquea doble envío, cambio de objetivo/cantidades y cierre durante solicitud/resultado sin confirmar. La misma ventana cambia a Resultado, con cada dado, tipo, valor y —para Atributos— umbral/éxito/incremento individual. Habilidad muestra total bruto/aplicado, excedente, Entrenamiento y Capacidad/umbrales. Atributo muestra Bonificación y reservas/Capacidades modificadas; no suma dados como si fueran puntos de Atributo. Todos los fallos se presentan como «Sin mejora en esta ocasión», con consumo registrado. Aceptar cierra y devuelve foco; no vuelve a enviar nada.

Modal560px, margen móvil16px y scroll interno. Foco inicial en título, trap explícito de Tab/Shift+Tab además de `showModal`, Escape/cerrar antes de envío y foco de retorno en fila aunque el botón haya quedado deshabilitado al alcanzar máximo. Durante petición se mantiene foco dentro. Las extensiones de `CombatDialog` son opcionales; sus consumidores avanzados conservan el comportamiento previo.

## Recuperación

Borrador local del diálogo por perfil con objetivo/cantidades/revisión/ID; nunca autoriza recursos. Tras error consulta operación/estado y reintenta el mismo cuerpo/ID. Recarga recupera solicitud o resultado, sin otra tirada. El diálogo contiene su propio reintento accesible porque el fondo es inerte. Existe consulta de última mejora guardada del personaje, de solo lectura. Saldo mostrado procede de la ficha actual del servidor; el antes/después y dados del resultado permanecen inmutables. Si otro cambio modifica la revisión, la confirmación se bloquea y pide revisar valores. Cambiar de personaje no transfiere cristales ni progreso.

## Verificación

Dos pruebas nuevas y200totales: vista previa/rango/excedente, tamaños/umbrales/caps y reconstrucción de antes/después/derivados sin RNG adicional; se mantienen pruebas atómicas anteriores. UI1440/390 con: cancelar/Escape sin consumo, foco/trap/retorno,2d4=1+4 sobre98→100 con exceso3;24con5→25,7falla,8→26; fallo que consume;29con8→30 sin intento extra; pequeños bloqueados y medianos vigentes en25–29; Entrenada0 y máximo deshabilitados; ausencia de cristales elegibles; doble confirmación; pérdida antes de aplicar y tras confirmar, reload y reintento mismo ID; consulta de Home y cambio de personaje conservando sus recursos. Se confirmaron cinco mejoras con seis envíos (uno perdido antes de aplicar); saldo inicial10/4/3del fixture termina7/0/2. Medianos/grandes, valores cercanos a topes y Entrenada0 son exclusivamente fixtures aislados, sin préstamo/recompensa en producción.

Cero violaciones axe, sin overflow y14capturas revisadas por muestra en `reports/playtest-v2/progression-ui/`. Persistencia real, propiedad, rollback y concurrencia PostgreSQL permanecen cubiertos por test:web. No requiere migración ni dependencia nueva; la raíz sigue pendiente de activación12.
