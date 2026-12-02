# Fix1: creación con Entrenadas y Dominios

La creación nueva usa `core02-creation-v4`. Conserva cantidades, fórmulas, modificadores de veteranos, límite50y10cristales sin gastar de origen; amplía únicamente las elecciones adicionales a Generales, Entrenadas y Dominios elegibles. Las Facultades mantienen su vía específica y condición Seer (Foreteller ya la adquiere). El umbral20no interviene en creación.

La identidad proviene del catálogo existente. No se duplica una habilidad ya concedida ni una selección. Artesanía/Sapiencia requieren nombre de especialización explícito, normalizado y diferente de las concedidas; un nombre vacío/puntuación no crea una habilidad base arbitraria. La API usa el mismo generador y rechaza elecciones inválidas. La UI agrupa por Atributo, permite búsqueda y filtros, mantiene contador y fórmula; conserva los campos editables ante error de especialización y elimina el borrador de una especialización desmarcada.

No se reescriben personajes o archivos previos. El importador/exportador reproduce v3con sus restricciones originales y v4con las nuevas. Se conserva el namespace RNGv3para no cambiar Atributos/posesiones por ampliar opciones. Los borradores v3se validan antes de actualizar su versión, preservando semilla y decisiones. Los tres vectores v3siguen idénticos y los tres de v4tienen archivo nuevo separado. La auditoría rechaza sobrescribir referencias existentes.

Avanzado conserva su asistente histórico y sus archivos, identificado como tal, con acceso directo al creador vigente. El recorrido actual desde Avanzado usa el mismo generador y wizard de Playtest; no agrega20puntos a las reglas nuevas.

Evidencia: pruebas Scholar/Dagas y Medic/Espadas con resultados inferiores a20, duplicados/Facultades rechazados, especialización adicional y duplicado de Lectura táctil,600rutas por ciudad/origen y veteranos, migración de borrador, roundtrip v3/v4. UI1440/900/390en las tres ciudades, entrada desde Avanzado, filtros, elección de Dominio, corrección de especialización, reload y axe. Capturas en `reports/playtest-fixes/creation/`.
