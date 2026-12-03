# TNL-BalanceLab

Portal privado de Playtest para The Night Land RPG, con personajes persistentes, creación, mejoras con cristales, equipamiento, combate y Coliseo. El laboratorio de balance, sus lotes y la biblioteca versionada siguen disponibles en **Avanzado**.

## Instalación y comprobación

Con Node.js 24 y npm, ejecutar desde la raíz del repositorio.

```sh
npm ci
npm run dev
```

Abrí `http://127.0.0.1:3000`. El inicio es Home; `/playtest` conserva el mismo portal como alias. Sin credenciales, desarrollo usa perfiles en memoria que se pierden al reiniciar. Producción requiere sesión y PostgreSQL según la [guía de despliegue](docs/deployment.md).

Creá un personaje con una localidad desarrollada y elegí Dominios entre sus habilidades adicionales. Comprá equipo en Tienda y equipalo manualmente; un arma admite Dominio0 sin penalización extra. La selección activa se usa en toda la experiencia básica. Level Up permite mejorar y aprender Entrenadas con cristales: aprender exige una suma de dados de al menos10 y un fallo consume lo seleccionado. Las habilidades disponibles se muestran en listas con pestañas Dominios/Especializaciones/Facultades/Otras. La tienda compra y vende artículos comerciales con los precios experimentales aprobados. En combate controlás únicamente tu personaje y sus defensas; los enemigos actúan solos. Podés volver a Home y continuar el encuentro guardado, o abandonarlo con confirmación. Al finalizar se restituyen los recursos de ensayo; las victorias nuevas conceden un lote aleatorio, y Coliseo premia solo la primera victoria de cada nivel por personaje. El Coliseo tiene cinco niveles y conserva el progreso;4/5esperan composiciones aprobadas. Detalles/versiones en [seguimiento de fixes](docs/playtest-fixes-progress.md).

En `/advanced`, **Automático** mantiene control del personaje e IA enemiga, **Control total** permite manejar a todos y **Lotes** simula ambos bandos. La creación histórica sigue accesible mediante `/?mode=creation`; los archivos históricos conservan sus versiones y no se convierten silenciosamente.

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run test:web
```

## Primer ensayo

```sh
npm run playtest -- mi-semilla
```

La prueba enfrenta a un atacante con daga a un blanco pasivo con armadura media y corta al incapacitarlo o al alcanzar 100 rondas. Devuelve la configuración efectiva, las tiradas, los cambios de Salud y Vigor por ronda y un hash SHA-256. El resultado identifica el modelo reducido con las consecuencias de pifias, las lesiones críticas y el desgaste desactivados expresamente.

## Estado

El motor táctico incluye oportunidades, dos disparadores de ataques preparados, Primeros Auxilios, tablas experimentales, Energía y visibilidad. El tablero permite guardar y reanudar una defensa antes de tirar daño. Los lotes separan resultados de modelo reducido, censuras y fallos. Los checkpoints compartidos se confirman en PostgreSQL.

La liberación v0 sigue abierta. La matriz de aceptación identifica el alcance verificado, las brechas funcionales y las pruebas pendientes en producción.

El plan prioritario Playtest v2 se entrega según [seguimiento](docs/playtest-v2-progress.md) y [aceptación E01–E16](docs/playtest-v2-release.md). No equivale a una certificación de balance ni a completar reglas pendientes de diseño. Cada encuentro conserva versión, semilla, estado inicial y eventos; la vista básica permite consultar el detalle y reproducir el último intercambio.

- [Plan completo](PLAN.md)
- [Trazabilidad del CORE](docs/rules-traceability.md)
- [Reglas pendientes](docs/unresolved-rules.md)
- [Arquitectura y responsables](docs/architecture.md)
- [Contrato del encuentro táctico](docs/tactical-engine.md)
- [Presentación del combate](docs/combat-interface.md)
- [Matriz D01–D40](docs/acceptance.md)
- [Despliegue privado](docs/deployment.md)
