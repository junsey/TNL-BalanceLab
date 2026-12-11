# Coliseo por oleadas y tecnología

Baseline: 0145d43, origin/main sin divergencias al comenzar. Pedido local:
TNL_BalanceLab_Update_Coliseo_Tecnologia.md, 10 de diciembre de 2026.
Consulta de Materiales de simulación confirma las secciones 02 bis, 03 bis y 03 ter.
No se editan manuales. Los valores y mecanismos nuevos son experimentales.

El usuario pidió ahorrar tokens y posponer pruebas extensas. Cada etapa lleva
verificación focal, commit y push; QA masivo y calibración quedan para el cierre,
sin afirmar resultados no ejecutados ni esperar toda la CI entre etapas.

## 01 — Oportunidad de salida

Nueva regla zone-exit-opportunity-v2 para encuentros nuevos. Recupera ventana antes
de salir de Cerca; mantiene ventaja de alcance y límite compartido, perfiles,
Escabullirse/Patear y continuaciones del motor. zone-entry-opportunity-v1 permanece
interpretada con sus reglas originales en snapshots/replays. No se cambian valores
del Diskos, Espadón, Guardia, Apuntar ni Amagar.

Archivos: attack.ts, tactical.ts, combat-vigor.ts y pruebas focales de salida.
Pendientes generales: etapas 02–08; todavía no se activa proveedor de oleadas.

Verificación 01: cuatro casos focales aprobados (salida, cero Vigor, recarga/replay e históricos). Suite extensa diferida por pedido. Proveedor general v7-zone-exit conserva semilla de composición random anterior.

## 02 — Contrato persistente
Agregado estricto opcional por encuentro: planes congelados, semillas independientes, historial de oleadas y fases. API continue-wave idempotente conserva recursos, recupera Vigor y recoge armas propias sin ocupar manos automáticamente. No hay restitución Home ni premio en victorias intermedias; random/guardados previos siguen de un encuentro. Proveedor nuevo aún sin activar. Comprobación: tsc y dos pruebas focales de semillas/spawns y conservación aprobadas; circuito SQL/UI diferido.

## 03 — Lotes y tienda
Bandas I–VI con dos d10 de servidor, recibos provisionales persistidos y suma con el lote final existente solo al completar; pérdida al fallar/abandonar y sin lotes en repetición. Mantiene random y recibos históricos. Bloqueo comercial servidor/tienda por personaje: avanzada N1, Diskos N2; posesiones previas intactas. Tipado y comprobación focal de las 600 combinaciones de caras aprobados; economía masiva y SQL diferidos. Tecnologías nuevas se incorporan en 04, sin activar oleadas aún.

## 04 — Tecnología corporal
Slots aditivos de dispositivo/accesorio por instancia, cargas y snapshots; Aliento 3 cargas con área de d100 común, defensas/daño por blanco incluidos aliados y proyectil con Apuntar; Bobina 10 cargas, control Menor y descargas por entradas reales, protector independiente. Tipado térmico explícito sin lesiones inventadas. Exoesqueleto +5/+5 efectivos con capacidades +10, reservas naturales intactas y sin bono roto. Cargas y manos se conservan; solo Home recarga. Catálogo con precios/desbloqueos aprobados, sin duplicar Diskos. Tres pruebas focales pasaron (exo, área con replay, Bobina/protector); tipado del motor correcto y frontend revisado. QA de todas las combinaciones y UI de 07 pendiente.

## 05 — Catálogo operativo
Catálogo experimental aparte con siete criaturas originales (misma generación) y tres humanos nuevos por semillas individuales: Saqueador, Lancero y Bruto. Variantes con Golpe múltiple, Aplastamiento y Rodar de área (tirada común/daño individual sin mitad); notas definitivas pendientes conservadas, sin Sujeta/veneno ni permisos especiales. Humanos usan fórmulas y entrenamiento aprobados, dominios actuales, armaduras y manos reales; estilos de IA solo ponderan acciones legales. Bruto tiene sprite propio. Tipado completo y comprobación focal de los diez modelos reproducibles aprobados; calibración de balance pendiente.

## 06 — 25 oleadas y runner
75 entradas aprobadas, semillas separadas y modelos/spawns congelados antes de iniciar. Cinco niveles de 3/4/5/6/7 oleadas, random conserva un encuentro. Proveedor nuevo construido pero no activado aún. Runner parametrizado: simulate:coliseum-waves con attempts, levels, profile, isolate y post-clear; JSON/CSV/Markdown. Muestra mínima explícita: cinco intentos débiles terminaron sin victoria, sin fallo técnico; un intento fuerte N1 ganó las tres oleadas reales y acreditó parciales más final. No hay equivalencia ni viabilidad económica demostrada: cargas fijas mecánicas, progreso prerequisito de fixture, muestras 30/100 diferidas por pedido. Comprobación de las 75 entradas y tipado correctos. La muestra detectó y permitió corregir capacityBonus cero y defensa térmica/aliada con reanudación; la prueba focal térmica exige ahora un impacto real.

## 07 — Interfaz
Selector muestra cantidades de oleadas, bloqueo, desbloqueo comercial y repetición sin premios. Combate mantiene layout compacto/intercambio y añade contador de oleada, transición bloqueada sin compras/equipo/curación y botón de continuación idempotente, Salud/Mental/cargas/consumibles y premio provisional. Cierre separa lotes y total; fracaso avisa pérdida y reinicio. Nuevo slot corporal/protector, iconos SVG internos, tarjeta de atributos naturales/efectivos, catálogo bloqueado visible. Tecnología compartida con Avanzado: proyectil selecciona objetivo del mapa, área pide confirmar aliados/coste antes de declarar, Bobina control Menor y registro de descargas. Tipado de frontend correcto; capturas multi-ancho y axe masivos diferidos por pedido.
