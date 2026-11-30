# Playtest v2: wizard básico

Etapa09. `/playtest/create` reemplaza el estado de preparación por siete pasos: Procedencia, Origen social, Arquetipo, Atributos, Habilidades, Posesiones y Revisión. Reutiliza las tarjetas de selección y nombres de Atributos existentes, con presentación básica sobre el generador vigente de04; el creador técnico, su modo manual y sus archivos congelados siguen intactos en Avanzado.

No hay editor de Atributos, semilla visible, elección manual de Arquetipo ni puntos libres. La ruta asistida elige una de las tres localidades desarrolladas y sortea las tablas aplicables; mundial conserva sus probabilidades y muestra ramas pendientes sin crear una ficha ficticia. High Aerie solicita el sexo que exige su tabla. Texto de procedencia/origen/Arquetipo viene del catálogo nativo actualizado; variantes, Seer, ceguera y primer dado máximo de Veterano se presentan conforme al resultado del motor.

## Borrador y navegación

Borrador local por ID de perfil con versión de catálogo/generador, ID de confirmación, semilla opaca creada una sola vez, decisiones editables, pasos revelados y hash reproducible. No contiene saldos autorizados ni concede recursos. Restaurar verifica perfil, contrato y reproducción; un borrador incompatible se informa y exige descartarlo explícitamente para comenzar otro. No se interpreta como una nueva tirada al refrescar.

Los botones de determinación revelan el resultado determinista y luego se deshabilitan. Anterior/Continuar y visitas a pasos previos conservan tiradas/decisiones. Cambiar procedencia o sexo después de ver un resultado exige confirmación y limpia solo dependencias; la misma elección de vuelta reproduce sus números. No hay un botón de reroll gratuito. Cancelar ofrece conservar el borrador y volver a Home sin alterar el personaje activo. Navegación externa/recarga mantiene protección de salida. El nombre conserva espacios al escribir y se valida/normaliza en el contrato final.

## Habilidades y posesiones

Decisiones parciales se conservan como borrador y solo se aplican al generador cuando cumplen el contador exacto. Se muestran especializaciones, adicionales y Facultades concedidas, sin duplicados ni acceso de un no Seer. Opciones inválidas no permiten continuar y pueden corregirse; Ficino no permite duplicar Lectura táctil. Habilidades agrupadas por Atributo, Entrenamiento y Capacidad; dados relevantes desplegables y sustitución veterana identificada. Entrenada y Memoria tienen explicación de fuente disponible antes de elegir; no se implementó un cambio de cuerpo al explicar esa marca.

Posesiones conservan su significado narrativo. Los dados de valoración comercial se multiplican en un helper puro del motor y se muestran diferenciados del efectivo inicial, sin alterar recetas nativas ni vectores congelados. El aviso de diez cristales es una promesa de concesión al confirmar; no se gastan ni se acuñan durante pasos. No exige elegir equipo de laboratorio ni asigna armadura por una descripción de ropa.

## Confirmación

Revisión exige nombre y receta completa. El botón envía decisiones al servidor, que regenera y confirma mediante la operación idempotente05. Deshabilitado y guardia contra doble click mientras confirma. Un error conserva el mismo cuerpo/ID y el borrador; si la respuesta se pierde pero el servidor confirmó, se recupera esa operación y vuelve a Home. Recargar tras una confirmación encontrada no crea otra ficha. El nuevo personaje se activa con sus10/0/0cristales y progreso vacío; el anterior permanece intacto. No inicia combate. Home usa el alias de vista previa mientras la raíz siga desactivada; al activar12la misma confirmación vuelve a `/`.

## Verificación

Tres pruebas nuevas y198totales:600rutas de las tres localidades con los diez orígenes, más de20Arquetipos, Facultades/especializaciones y decisiones parciales; atributos/hash estables al navegar/recargar/cambiar nombre; entradas manuales y borradores alterados rechazados; dependencia de sexo y ruta mundial pendiente. Los10000casos históricos y vectores actuales de04 conservan sus resultados.

UI a390/900/1280/1440 con Scholar Seer, Foreteller, Praetorian Watchman y Scholar de Ficino con ceguera: siete pasos, categorías/dados, error de especialización duplicada corregible, back/forward/reload, nombre escrito con espacios, doble confirmación, respuesta perdida después de commit, una sola ficha con10pequeños, regreso a Home y personaje anterior intacto. También mundial pendiente, cambio confirmado a localidad desarrollada, cancelación con borrador conservado y posterior reingreso sin nueva semilla. Cero violaciones axe, sin overflow y controles táctiles; capturas de los siete pasos a1440/390, revisión a900/1280y estados de error/pending en `reports/playtest-v2/creation-ui/`. La API interceptada usa el motor/confirmación reales para aislar UI; SQL real se verifica en test:web. Sin nuevas dependencias ni migración DB.
