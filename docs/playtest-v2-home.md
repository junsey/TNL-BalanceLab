# Playtest v2: Home y Avanzado

Etapa08. `/playtest` es la vista previa privada de Home y un alias funcional. La entrada `/` conserva el laboratorio hasta la aceptación de12. `PLAYTEST_PORTAL_ENABLED=1` permite probar Home en la raíz sin modificar la autenticación; no se habilitó esta variable ni se migró producción durante esta entrega. `/?mode=creation` conserva el creador técnico anterior, incluso con el flag. Todas las rutas básicas exigen una sesión que incluya el ID privado.

## Home y ficha

Cabecera única con THE NIGHT LAND RPG/Playtest, Avanzado, alias y Salir. Contenido centrado1120px, tarjetas adaptables, skip link y foco visible. Con perfil vacío muestra únicamente crear/elegir personaje propio según corresponda; no inventa saldos, personaje, reservas o actividades. Un error de DB se muestra con Reintentar y no se interpreta como colección vacía.

Con personaje activo presenta los tres saldos de cristal, Fichas, nombre, Arquetipo/procedencia/origen de fuente, condición Seer y reservas calculadas por servidor. Ficha de lectura con seis Atributos/Bonificaciones, habilidades agrupadas por Atributo, Entrenamiento/Capacidad/umbrales, Facultades correspondientes, rasgos, posesiones/equipo y recursos. No agrega nivel genérico, XP ni edición de derivados. Resistencia canónica pendiente diferenciada del valor4del ensayo autorizado.

Personajes propios en `/playtest/characters`, sin borrado. Selección explícita por revisión con operación idempotente; no modifica recursos ni progreso de los otros. Las instancias históricas del laboratorio continúan en Avanzado, sin asignar propiedad por alias ni convertirlas silenciosamente en personajes privados. Una sesión antigua sin ID privado puede volver a ingresar: login no la redirige en bucle a una Home que todavía no autoriza esa sesión.

Durante encuentro activo las reservas son las vivas del motor; hay Continuar combate y Abandonar con confirmación explícita. Se ocultan cambios de personaje/creación/equipo/mejoras incompatibles y se bloquean nuevas actividades, además de la validación obligatoria del servidor. Abandonar conserva outcome y snapshot, restituye el sandbox y no concede recompensas.

## Entrega progresiva

Esta etapa no activa pantallas inexistentes ni publica Home incompleta como entrada. Las rutas de Crear/Level Up/Combate muestran su estado explícito de preparación hasta09/10/11. Coliseo muestra los cinco estados reales con aviso de preparación y sin iniciar desde esta vista;4/5siguen pendientes de composición. Combate aleatorio está deshabilitado con explicación hasta conectar su vista11. Estos estados se reemplazan en sus etapas, antes de la activación pública12. Equipamiento/Tienda, ficha, selección, error/reintento y abandono ya operan sobre los servicios reales. Los enlaces Volver a Home usan el alias de vista previa, que sigue siendo Home también tras activar la raíz.

## Avanzado conservado

`/advanced` monta el mismo `Lab` con sus seis modos: Automático, Control total, Coliseo de supervivencia, Crear personaje técnico, Lotes y Biblioteca. Conserva editores, semillas, escenarios, replays, métricas, IA, importaciones y almacenamiento histórico. Agrega Volver a Home en cabecera. Un ensayo avanzado en curso confirma la salida; el creador mantiene su protección de borrador ya existente. Su perfil local/partida no escribe el perfil privado, cristales ni Coliseo básico. Abrir Avanzado y volver no selecciona otro personaje Playtest ni termina su encuentro.

## Verificación

195pruebas de dominio correctas, incluida selección idempotente añadida al caso de perfil. test:web verifica por HTTP autorización de páginas, reingreso de sesión antigua sin loop, selección concurrente/reintento, propiedad y continuidad de recursos. UI aislada a1440/390: vacío/activo/error sin datos ficticios, recuperación, ficha, selección y reload, bloqueo/abandono de encuentro y navegación hacia Avanzado con los seis modos. Cero violaciones axe y sin overflow de Home. Equipamiento/Tienda mantienen su regresión UI; sus PNG históricos se conservaron y Home tiene reportes nuevos en `reports/playtest-v2/home-ui/`. Baseline manual/automático/lotes/replay/Coliseo histórico sin cambios. Sin nuevas dependencias ni migración DB.
