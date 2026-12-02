# Playtest v2: entrega y QA

Plan prioritario: `TNL_BalanceLab_Playtest_Plan_Atomico.md`. Cierre de integración:02/12/2026. Esta entrega implementa la experiencia básica sobre el motor vigente y conserva el laboratorio histórico. No certifica balance ni completa las reglas que los manuales dejan abiertas.

## Uso

Entrar con alias y contraseña compartida del despliegue. La identidad privada se conserva en una cookie firmada de ese navegador; no existe contraseña separada por personaje ni recuperación por alias. Home muestra el personaje activo o permite crear el primero. La creación asistida ofrece Augyre Siege, Ficino y High Aerie; las demás ramas permanecen pendientes. Confirmar crea una nueva ficha con posesiones de origen y10/0/0cristales, sin sobrescribir otra.

Mejorar personaje abre selección y resultados de cristales. Equipamiento solo permite instancias poseídas; algunos objetos narrativos no tienen modelo de combate. Equipar un arma válida antes de iniciar encuentro; no se prestan armas ni se concede entrenamiento. La tienda es consulta, sin compra ni precios ficticios. Combate aleatorio inicia con un clic y Coliseo permite seleccionar un nivel desbloqueado/configurado. Solo controlás tu PJ y sus defensas; los enemigos deciden en el servidor. Volver a Home conserva el combate; abandono requiere confirmación. El resultado final conserva daño/consumo y luego se restituyen recursos sandbox, sin recompensas ni avance automático al siguiente nivel.

La marca superior vuelve a Home. Avanzado abre los seis modos y los datos históricos del mismo Lab. Los registros conservan versiones, configuración inicial, semilla, eventos y resultado; el detalle básico permite feedback/reproducción del último intercambio. No se incorporó telemetría ni un servicio externo de analítica.

## Matriz de aceptación

Las pruebas UI usan perfiles aislados y servicios puros con API interceptada. Las pruebas HTTP usan un servidor Next de producción y PostgreSQL efímero/local o PostgreSQL17de CI; comprueban la persistencia y autoridad reales por separado. Ninguna prueba modifica perfiles de producción.

| ID | Recorrido | Evidencia y alcance |
|---|---|---|
| E01 | Login/perfil vacío | `test:web`, `test-playtest-storage.ts`, Home UI y release UI: acceso privado, Home predeterminada y Avanzado. |
| E02 | Creación completa | Wizard UI siete pasos y600rutas; API regenera receta, confirma una sola vez,10/0/0, posesiones y activo. Base sin tabla ofrece ruta asistida, no personaje inventado. |
| E03 | Mejora de habilidad | Progresión pura/SQL y UI de selección/resultados, excedente, saldo y recuperación idempotente. |
| E04 | Mejora de Atributo | Fixtures aislados medianos/grandes,24→25→26,29→30, fallo consumido y recalculo; pequeños bloqueados. |
| E05 | Equipo | Servicio/UI/HTTP por instancia, manos, equipo exacto en snapshot inicial, bloqueo durante combate. |
| E06 | Tienda | Catálogo/UI responsive, precios pendientes, API sin compra, saldo intacto. |
| E07 | Combate aleatorio | Release UI desde raíz: error de arma conservado, doble clic único, navegación al encuentro19zonas y retorno. Combate UI: movimiento, defensa manual y replay compartido. |
| E08 | Coliseo/outcomes | Servicio por victoria/derrota/huida/abandono, HTTP idempotente; capturas victoria/derrota/abandono y progreso sin premios. |
| E09 | Cinco niveles | Prueba de motor con proveedor de ensayo aislado completa1–5y máximo5; producción muestra1–3de ensayo y4/5pendientes. No afirma balance aprobado. |
| E10 | Persistencia | SQL y HTTP: recarga, selección, logout/login con cookie de perfil, reanudación y recursos propios. Memoria local explícitamente no persiste reinicio. |
| E11 | Cambiar personaje | Home/selección y progresión UI, SQL privado; ambas fichas se conservan y crear no sobrescribe. |
| E12 | Avanzado | Baseline congelado exacto y regresiones de seis modos,1/4PJ,15enemigos, lotes, biblioteca, creación y replay. |
| E13 | Concurrencia/errores | SQL/HTTP: revisiones, doble inicio/acción, timeout antes/después de commit, misma operación, rollback y saldos sin duplicación. UI muestra reintento. |
| E14 | Aislamiento | Perfiles con mismo alias separados, ID ajeno rechazado, cookies alteradas/CSRF/sin sesión rechazados. |
| E15 | Históricos | Hashes de baseline y vectores de creación congelados; versiones explícitas y acceso histórico preservado. |
| E16 | Accesibilidad | Axe sin violaciones en pantallas verificadas, teclado/foco/trap/escape, tracker desplazable enfocable, reduced motion,1440/1280×720/900/390sin overflow y19hexágonos completos. Reflow equivalente a200%: viewport720×450a2×para1440×900, sin desborde. |

Comandos reproducibles: `npm ci`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run audit:ai`, `npm run audit:integration`, `npm run build`, `npm run test:web` y los scripts `test:*ui` de CI. `test:playtest-release-ui` verifica específicamente inicio raíz, doble clic, abandono y derrota real sin alterar estadísticas. Capturas/metadatos en `reports/playtest-v2/*-ui/`; la CI adjunta artefactos. Los metadatos de los ocho manuales se revalidaron30/11sin cambios respecto de las fuentes24/11registradas en baseline.

## Pendientes de diseño y límites

Resistencia humana:4es ensayo explícito, no fórmula definitiva. Los niveles4/5no tienen composición aprobada. No hay precios, compras, recompensas, economía ni adquisición posterior de Entrenadas. No se inventan Percepción pasiva, descanso narrativo, tablas de pifias/lesiones/desgaste ni reglas ausentes de Parada. La omisión de esos módulos se informa y una configuración que exige una tabla ausente se detiene. Ceguera y otras rutas sin soporte de combate mantienen diagnóstico. Hay23Arquetipos desarrollados frente a24mencionados por el plan; Rogue carece de ruta de origen aprobada. Los ensayos históricos de talentos/condiciones no se aplican silenciosamente al CORE vigente.

## Despliegue y reversión

Home se activa por defecto en `/`; `/playtest` es alias. `PLAYTEST_PORTAL_ENABLED=0` permite revertir la raíz a Lab sin tocar la base. `npm run build` desde `apps/web` ejecuta primero las migraciones001–005cuando existe conexión; todas comparten transacción y bloqueo, son repetibles y no eliminan datos. La prueba HTTP ejecuta el runner varias veces, también desde la raíz efectiva de Vercel. Detalles de conexión, backup y rollback en [despliegue](deployment.md).

El usuario creó Neon, conectó Production, aplicó005y confirmó entrada al wizard mediante capturas. La release final se entrega en `main`; su despliegue autenticado debe comprobarse en Vercel. Sin acceso al proyecto o credenciales no se afirma que el build remoto de Vercel ni su aspecto privado fueron verificados por el agente. No copiar secretos al informe ni resetear personajes para QA.

Los SHA y estados de CI por entrega se mantienen en [seguimiento](playtest-v2-progress.md). La auditoría inicial se conserva como diferencia histórica; esta matriz y los módulos/versiones entregados registran su resolución posterior.

## Dependencias de herramientas

La instalación limpia de02/12detectó el aviso de Windows en `cross-spawn`. Se actualizó únicamente esa dependencia transitiva de ESLint de7.0.6a7.1.2en el lockfile, dentro del rango compatible; [aviso oficial](https://github.com/advisories/GHSA-ghv9-86vm-4v8m). `npm audit --omit=dev` devuelve0vulnerabilidades. Quedan9avisos moderados en la cadena de lint por `minimatch`, fuera de las dependencias de producción; [aviso oficial](https://github.com/advisories/GHSA-c859-jr93-m5j4). La actualización mayor de esa cadena queda como mantenimiento de herramientas y no altera las reglas ni los catálogos del juego.
