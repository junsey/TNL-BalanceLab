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
