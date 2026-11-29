# Auditoría de Playtest v2

Fecha de revisión: 28/11/2026. Referencia solicitada: `49aba7167813e0df96fdd5814a17c613c862bb5e`. Baseline ejecutable tras corregir la regresión previa: `772ebd07a1b49b076fef57c43b0cb2ba68403800`.

Esta es una auditoría de diferencias y cobertura, **no una certificación de conformidad ni de balance**. CONFORME se limita a la condición descrita; no certifica el archivo completo. PENDIENTE distingue ausencia de implementación de reglas pendientes de diseño mediante la columna de corrección. Los archivos sin prefijo son relativos a `packages/engine/src/`, salvo indicación explícita. Las pruebas sin prefijo están en `packages/engine/tests/`.

## Fuentes vigentes y conflictos

Se reabrieron los ocho documentos nativos mediante Google Drive/Docs, con metadatos y revisión del 24/11/2026. El registro completo de URL, revisión nativa, fecha de modificación y SHA-256 de texto está en [sources.json](../reports/playtest-v2/baseline/sources.json). Las copias íntegras se mantienen fuera del repositorio; no se modificaron los manuales.

1. El plan menciona 24 Arquetipos. La fuente vigente contiene **23 entradas desarrolladas**, coincidentes con las 23 del catálogo actual; no se inventará una entrada24. La etapa04 sincroniza las23 y deja la diferencia documentada.
2. La exclusión de talentos experimentales del plan es condicional a su ausencia en CORE. **Combate con Dos Dagas sí está expresamente documentado**:1Vigor por pareja. Se conserva; interrupción entre golpes sigue pendiente de diseño. No se extrapola esto a otros talentos.
3. La inyección especializada del chat y Hemorragia son ensayos históricos. La médica del CORE vigente mantiene2d6+4 y no elimina lesiones. No mezclar estos modelos.
4. Restaurar recursos al volver a Home, ordenar medianos antes que grandes, limitar intentos de mejora al espacio disponible y cinco niveles son contratos de este entorno, no nuevas reglas narrativas del RPG.

## Matriz de reglas y contratos

| ID | Fuente / apartado | Condición | Resultado esperado | Implementador o frontera revisada | Prueba existente | Estado | Corrección / seguimiento | Etapa |
|---|---|---|---|---|---|---|---|---|
| R01 | CORE01 · Pruebas | Habilidad aplicable | 2×Atributo+2+Entrenamiento, sin tope de Capacidad | skills.ts · skillValue | core-calculation.test.ts | DESVIACIÓN | Suma el bruto y limita a 100; versionar sin reinterpretar históricos | 02 |
| R02 | CORE01 · Grados | Resultado porcentual | Normal / mitad / cuarta, redondeo inferior incluso >100 | dice.ts · thresholds/classifyModified | engine.test.ts | DESVIACIÓN | thresholds rechaza >100; rama vigente y pruebas 130/162 | 02 |
| R03 | CORE01/03 · 01 natural | Ataque contra cualquier Resistencia | Impacto crítico garantizado, defensa activa válida | skills.ts · coreNaturalOnePolicy; attack.ts · declareAttack | resistance.test.ts | DESVIACIÓN | requiresImpact permite fallar un 01; separar versión nueva | 02–03 |
| R04 | CORE01 · Pifia | 100 natural | Falla incluso con Capacidad >100 | dice.ts · classifyModified | engine.test.ts | CONFORME | Preservar prioridad del 100 al ampliar umbrales | 02 |
| R05 | CORE01 · Ventaja | Ventaja/desventaja | Dos decenas y una unidad, mínimo/máximo; cancelación binaria | dice.ts · rollPercentile | rng-audit.test.ts | CONFORME | Conservar corrientes y consumo de dados | 02 |
| R06 | CORE01 · Atributo directo | Sin habilidad aplicable | Prueba de Bonificación; no sustituye habilidad Entrenada | creation-catalog.ts; skills.ts | Sin prueba específica | PENDIENTE | Añadir contrato de prueba directa; no crear acciones narrativas arbitrarias | 02/04 |
| R07 | CORE01 · Entrenada | Entrenamiento 0 | No utilizable salvo excepción; comunes sí | tactical.ts · getLegalActions; creation.ts · generateCharacter | core-combat.test.ts; creation.test.ts | CONFORME | Mantener controles y ampliar a servicios de progresión | 04–05 |
| R08 | CORE01 · Memoria | Cambio de cuerpo | Preservar entrenamiento, recalcular contra cuerpo nuevo | fixtures/creation-catalog.ts · skills | creation-catalog.test.ts | PENDIENTE | Etiquetas presentes; cambio de cuerpo fuera de alcance | 04 |
| R09 | CORE01 · Cooperación | Ayuda legal | Solo mejor ayudante, cuarta de Capacidad, sin tirada | Sin implementador dedicado | Sin prueba específica | PENDIENTE | No hay cooperación en portal de un PJ; conservar pendiente explícito | 02 |
| R10 | CORE01 · Enfrentadas | Prueba enfrentada | Mayor Capacidad primero, desempate iniciador, excepciones 01/100 | Sin resolvedor genérico vigente | Sin prueba específica | PENDIENTE | No confundir con Esquivar independiente; resolver contrato compartido | 02 |
| R11 | CORE01 · Exploración | Percepción pasiva/sentidos | Fórmula pendiente; no inventar derivados | ai-interpreter.ts; tactical.ts · canSee | ai-interpreter.test.ts | PENDIENTE | Percepción táctica no certifica subsistema narrativo | 03 |
| R12 | CORE02 · Orden | Nueva ficha | Procedencia→origen→arquetipo→atributos→habilidades→posesiones | creation.ts · generateCharacter | creation.test.ts | CONFORME | Conservar determinismo por versión | 04 |
| R13 | CORE02 · Categorías | Generación humana | Cinco categorías y dados directos, sin ×5 | creation-catalog.ts · attributeCategory/attributeGeneration | creation-catalog.test.ts | DESVIACIÓN | Siete categorías antiguas y multiplicador cinco | 02/04 |
| R14 | CORE02 · Límites | Creación/progresión humana | Bruto ≤24 al crear; ≤30 posteriormente | schemas/src/index.ts; creation.ts | creation.test.ts | DESVIACIÓN | Contratos antiguos 5–50; versionar | 02 |
| R15 | CORE02 · Reservas | Cuerpo humano | Salud/Mental=25+floor(bonus/2); Vigor=4+floor((bonuses)/20) | character.ts · deriveCharacter; creation.ts · generateCharacter | core-calculation.test.ts | DESVIACIÓN | Fórmulas usan bruto antiguo; falta derivación mental común | 02 |
| R16 | CORE02 · Recursos iniciales | Crear una vez | 10 pequeños, 0 medianos, 0 grandes; sin 20 puntos libres | creation.ts · choicesSchema/generateCharacter | creation.test.ts | DESVIACIÓN | freePoints obligatorio y sin cristales; preservar fichas anteriores | 04–05 |
| R17 | CORE02 · Veteranos | Concesión de Arquetipo | Primer dado máximo, restantes normales, sin alterar modificador | creation.ts · roll/add/chooseFaculties | creation.test.ts | CONFORME | No aplicar sustitución a concesión social; actualizar fórmulas vigentes | 04 |
| R18 | CORE02 · Facultades | Origen + Arquetipo | Distintas, sin acumulación; Foretelling reservado antes de elegir | creation.ts · chooseFaculties | creation.test.ts | PENDIENTE | Validar cruce origen/Foreteller ante catálogo nuevo y decisiones parciales | 04 |
| R19 | CORE02 · Adicionales | Elección de habilidad | No Entrenada, no ya concedida, distintas | creation.ts · generateCharacter | creation.test.ts | CONFORME | Mantener restricción con catálogo sin cinco habilidades antiguas | 04 |
| R20 | CORE02 · Migración | Ficha antigua con versión comprobada | round-half-up((antiguo−2)/2), conservar original y déficits | documents.ts; creation-record.ts | documents.test.ts; wizard-compatibility.test.ts | PENDIENTE | Migrador existente no implementa nueva escala; añadir informe idempotente | 02 |
| R21 | CORE03 · Secuencia | Ataque normal | Confirmar impacto→una defensa→daño→reducción→Salud | attack.ts · declareAttack/resolveImpact; tactical.ts | core-combat.test.ts | CONFORME | Mantener orden; corregir cálculo y 01 por versión | 03 |
| R22 | CORE03 · Grados | Ataque impacta | Dados propios normal/mitad/cuarto; sin multiplicador universal | attack.ts · declareAttack/resolveImpact | core-combat.test.ts | CONFORME | No transferir Hemorragia experimental al CORE vigente | 03 |
| R23 | CORE03/05 · Lesión | Crítico | Solo si daño efectivo a Salud ≥1, tabla por tipo/especie | attack.ts · resolveImpact | core-combat.test.ts | DESVIACIÓN | Comprueba residual >0 antes de reducción; corregir gate | 03 |
| R24 | CORE03 · Iniciativa | Apertura | Mínimo agresores, Alerta exitosa estrictamente menor, tres grupos | combat-math.ts · rollInitiative | core-combat.test.ts | CONFORME | Ampliar Alerta >100; mantener intercalación | 03 |
| R25 | CORE03 · Turnos | Grupo actual | Mayor y Menor; intercalación dentro del grupo | tactical.ts · getLegalActions/stepTacticalAction | tactical.test.ts; core-combat.test.ts | CONFORME | No imponer orden individual rígido en portal | 03/11 |
| R26 | CORE03 · Zonas | Movimiento | Menor una zona; Correr Mayor hasta dos; distancias relativas | tactical.ts · getLegalActions; generator.ts | tactical.test.ts | CONFORME | Mapa universal de 19 zonas es política de portal, no nueva distancia | 06 |
| R27 | CORE03 · Costes | Ataque ligero/medio/pesado | 1/2/3 Vigor | attack.ts · attackVigorCost | core-combat.test.ts | CONFORME | Conservar coste visible desde acciones legales | 03 |
| R28 | CORE03 · Fatiga | Vigor 0 | No ejecutar coste impagable; Respirar Menor recupera 1 inmediato | tactical.ts · getLegalActions/stepTacticalAction | core-combat.test.ts | CONFORME | No regalar Menor luego de Respirar | 03 |
| R29 | CORE03 · Tomar Aliento | Mayor | Termina turno, no reacciones; siguiente turno 2+dado Aguante | tactical.ts; combat-math.ts · recoverVigor | core-combat.test.ts | CONFORME | Conservar momento y tope de Vigor máximo | 03 |
| R30 | CORE03 · Dado Aguante | Capacidad 0–24/25–49/50–74/75–99/100–124/125+ | d2/d4/d6/d8/d10/d12 | combat-math.ts · recoverySides | core-calculation.test.ts | DESVIACIÓN | Limita a d8 y thresholds rechaza >100 | 03 |
| R31 | CORE03 · Interrupción de recuperación | Impacto confirmado aun con daño 0 | Mitad de 2+dado, floor; fallo anunciado no interrumpe | attack.ts · resolveImpact; tactical.ts | core-combat.test.ts | PENDIENTE | Agregar caso de impacto con reducción completa; no confundir HP con impacto | 03 |
| R32 | CORE03 · Esquivar | Reacción válida | 2 Vigor, bonus Destreza+Entrenamiento; una defensa por ataque | attack.ts · resolveImpact; skills.ts · commonSkills | core-combat.test.ts | DESVIACIÓN | Coste/secuencia existentes; Capacidad aún antigua | 03 |
| R33 | CORE03 · Parar | Arma equipada apta | 1 Vigor ligera/media,2 pesada; bonus Destreza+Dominio; intercepción propia | attack.ts · resolveImpact/parry | core-combat.test.ts | DESVIACIÓN | Parry limita a 100; tablas estructurales mantienen procedencia de ensayo | 03 |
| R34 | CORE03/04 · Escudo | Reacción tras impacto | Recomparar mismo natural con Resistencia temporal, sin nuevo d100 | resistance.ts · compareResistanceAttack; attack.ts | resistance.test.ts | PENDIENTE | Conservar RNG; probar interacción 01 y documentar alcance de regla específica | 03 |
| R35 | CORE03 · Oportunidad | Alcance mayor o salir de Cerca | Antes del desencadenante, coste normal, una por adversario/ronda | tactical.ts · opportunities/getLegalActions | core-combat.test.ts | CONFORME | Conservar límite compartido y no interrupción automática | 03 |
| R36 | CORE03 · Preparación | Una reserva activa | Vigor al disparar, expira siguiente turno; no preparar recuperación en ensayo | tactical.ts · legacyPreparation/getLegalActions | tactical.test.ts | CONFORME | prepareBreathe ya exige ausencia de combatVersion; conservar exclusión del modo actual | 03 |
| R37 | CORE03 · Escabullirse | Mayor +1 Vigor | Mover ≤2, éxito Esquivar evita oportunidad, fracaso mueve igualmente | tactical.ts · stepTacticalAction | core-combat.test.ts | CONFORME | Actualizar Capacidad común sin alterar movilidad | 03 |
| R38 | CORE03 · Patear | Menor +1 Vigor en misma zona | Sin tirada/daño; solo suprime oportunidades de ese rival este turno | tactical.ts · stepTacticalAction | tactical.test.ts | CONFORME | Mantener alcance del efecto | 03 |
| R39 | CORE03 · Barrido | Dos manos, Mayor +coste+1 | Un natural, defensas/daño individual, mitad antes de protección; sin lesión crítica | tactical.ts; attack.ts · resolveImpact | tactical.test.ts | CONFORME | Actualizar 01 sin inventar lesión de Barrido | 03 |
| R40 | CORE03 · Arrojar arma | Arrojadiza Cerca/Lejos | Bonus Percepción+Dominio Arrojadizas; +1d6; cae en destino incluso fallo | skills.ts · attackSkill; tactical.ts | tactical.test.ts | DESVIACIÓN | Usa Destreza; reemplazar solo para nueva versión | 03 |
| R41 | CORE03 · Manos | Cambiar configuración | Menor; validar dos manos/escudo; cancelar no gasta | loadout.ts; tactical.ts | loadout.test.ts; secondary-dagger.test.ts | CONFORME | Validar mismas instancias en servicio persistente | 07 |
| R42 | CORE03 · Daga secundaria | Daga en secundaria | Ataque con Menor, coste ligero; no concede otra Menor | tactical.ts · getLegalActions | secondary-dagger.test.ts | CONFORME | Conservar excepción guardada con mano libre y Parar solo equipada | 03 |
| R43 | CORE03 · Dos Dagas | Talento, ambas dagas, sin pesada | Dos ataques independientes por acción; 1 Vigor por pareja al inicio | tactical.ts; attack.ts | dagger-pairs.test.ts | CONFORME | Talento sí está en manual actual; adquisición e interrupción intermedia pendientes | 03 |
| R44 | CORE03 · Consumibles | Dotación de ensayo explícita | Dos estamina/dos médicas; Menor; mismo aliado/zona | tactical.ts · stepTacticalAction | core-combat.test.ts; tactical.test.ts | CONFORME | No convertir en posesiones universales | 06 |
| R45 | CORE03/05 · Médica | Vivo, incluso incapacitado | 2d6+4 hasta máximo, sin quitar lesión ni revivir muerto | tactical.ts · stepTacticalAction | core-combat.test.ts | CONFORME | Especializada 2d10 de chat es ensayo aparte, no sustituye esta ficha | 03 |
| R46 | CORE03 · Estamina | Uso legal | Vigor hasta máximo, sin Salud ni lesiones | tactical.ts · stepTacticalAction | tactical.test.ts | CONFORME | Restauración posterior solo por política sandbox | 06 |
| R47 | CORE03 · Criaturas | Atributo/acción de especie | Bonus fórmula universal; acción0–50, sin Dominio añadido ni límite humano | skills.ts · attackSkill; schemas/src/index.ts | documents.test.ts; minor-fauna.test.ts | DESVIACIÓN | Suma bruto y cap100; schema requiere expansión de reservas opcionales | 02–03 |
| R48 | CORE03 · Reservas de especie | Instancia criatura | Bases+dados propios+bonus; Vigor/Mental opcionales según especie | documents.ts; coliseum.ts | minor-fauna.test.ts | PENDIENTE | Migrar generadores sin asignar bases humanas ni estadísticas nuevas | 03 |
| R49 | CORE03 · Conducta IA | Acciones de criatura | Recuperación propia; sin Respirar/Tomar Aliento humanos por defecto | ai-decision.ts; tactical.ts · getLegalActions | ai-base.test.ts | CONFORME | Mantener legalidad desde motor y separación RNG de decisión | 03 |
| R50 | CORE04 · Resistencia | Humano | Independiente, fórmula/límites pendientes; ensayo4 explícito | creation-record.ts · creationBenchProfile/prepareCreatedCharacter | creation-record.test.ts | CONFORME | No derivar de Vulnerabilidad ni aplicar ensayo sin política visible | 04/06 |
| R51 | CORE04 · Armadura | Equipada funcional | Suma Resistencia; reducción directa solo si modelo, una sola vez | skills.ts · bodyResistance; attack.ts | resistance.test.ts; core-combat.test.ts | CONFORME | Actualizar fórmula ofensiva sin duplicar protección | 03 |
| R52 | CORE04 · Desgaste | Armadura ordinaria | Solo con daño efectivo a Salud y tabla del modelo | attack.ts · resolveImpact/wear | core-combat.test.ts | CONFORME | No desgastar por ataque fallido; interceptores por regla propia | 03 |
| R53 | CORE04 · Durabilidad0 | Equipo agotado | Pierde función hasta reparación, no eliminación irreversible | attack.ts; loadout.ts | loadout.test.ts | CONFORME | Conservar instancia y reparación/recuperación separada | 03/07 |
| R54 | CORE04 · Reparar | Requisitos del modelo | Tirada Reparar por grado, consume suministros incluso fallo, no herramientas | loadout.ts; schemas/src/index.ts | loadout.test.ts | PENDIENTE | No inventar materiales/tiempos/tramos ausentes; tienda solo lectura | 07 |
| R55 | CORE05 · Reservas | Salud física y mental | Independientes; sin lesiones por umbral intermedio | creation.ts; attack.ts · fighterSchema | creation.test.ts | PENDIENTE | Mental existe en ficha creada pero sin resolvedor psicológico completo | 03 |
| R56 | CORE05 · Temple leve | Daño psicológico definido | Cualquier éxito evita, fallo completo | Sin resolvedor específico | Sin prueba específica | PENDIENTE | Añadir función pura; monto queda en evento autorizado | 03 |
| R57 | CORE05 · Temple grave | Daño psicológico definido | Mitad/cuarto evita, normal mitad, fallo completo | Sin resolvedor específico | Sin prueba específica | PENDIENTE | Mitades floor; no sustituir por Defensa Psíquica | 03 |
| R58 | CORE05 · Temple extremo | Daño psicológico definido | Cuarto evita, normal/mitad mitad, fallo completo | Sin resolvedor específico | Sin prueba específica | PENDIENTE | Manejo explícito de 01/100 | 03 |
| R59 | CORE05 · Control mental0 | Mental llega a0 | Pérdida de control, no muerte física; termina encuentro básico | tactical.ts · outcome | Sin prueba específica | PENDIENTE | Nuevo outcome sin imponer conducta narrativa | 03/06 |
| R60 | CORE05 · Incapacidad | Salud≤0 | Sin acciones/reacciones; Agonía1d4 final ronda no estabilizado | tactical.ts · stepTacticalAction | core-combat.test.ts | CONFORME | Mantener valores de playtesting y separar de Mental | 03 |
| R61 | CORE05 · Muerte | Salud≤−ceil(max/4) | Muerte provisional de ensayo | tactical.ts; attack.ts | core-combat.test.ts | CONFORME | Restaurar Home solo política sandbox, no resurrección canónica | 06 |
| R62 | CORE05 · Auxilios | Otro actor Mayor exitosa | Detiene Agonía sin curar ni devolver acciones; fallo ordinario no daño | tactical.ts · stepTacticalAction | core-combat.test.ts | CONFORME | Actualizar Capacidad de Auxilios | 03 |
| R63 | CORE06 · Cristales | Inventario de progresión | Pequeño d4/mediano d8/grande d12 separados, sin conversión | Sin contrato persistente de cristales | Sin prueba específica | PENDIENTE | Modelo + transacciones + validación servidor | 04–05 |
| R64 | CORE06 · Mejorar habilidad | Objetivo elegible | Sumar dados al Entrenamiento≤100; exceso perdido | Sin resolvedor de progresión | Sin prueba específica | PENDIENTE | Función pura engine, consumo atómico servidor, sin aprender Entrenada0 | 05 |
| R65 | CORE06 · Mejorar Atributo | Valor1–24 | Cada mediano/grande≥5 añade1; consume fallo también | Sin resolvedor de progresión | Sin prueba específica | PENDIENTE | Un intento por cristal; pequeños bloqueados | 05 |
| R66 | CORE06 · Mejorar Atributo | Valor25–29 | Cada mediano/grande≥8 añade1; máximo30 | Sin resolvedor de progresión | Sin prueba específica | PENDIENTE | Recalcular umbral tras éxito; medianos antes que grandes, contrato del plan | 05 |
| R67 | CORE06 · Aprendizaje | Entrenada0/Facultad no elegible | No adquirir sin regla; generales0 permitidas | creation-catalog.ts; sin servicio de progresión | Sin prueba específica | PENDIENTE | No usar cristales como bypass de Seer/formación | 05 |
| R68 | Catálogo · Habilidades | Cinco habilidades antiguas | Eliminar Fuerza Bruta/Coordinación/Sentidos/Raciocinio/Impresión del actual | fixtures/creation-catalog.ts · creationCatalogData.skills | creation-catalog.test.ts | DESVIACIÓN | 52 habilidades vigentes; retener57 históricas para replay | 04 |
| R69 | Catálogo · Dominios | Atributo/Entrenada/Memoria | Mapeo del catálogo, no asignación por arma intuitiva | fixtures/creation-catalog.ts · skills; creation-record.ts | creation-catalog.test.ts | CONFORME | Arrojadizas catálogo Percepción; corregir consumidor attackSkill | 03/04 |
| R70 | Procedencias · Nacionalidad | Sorteo mundial | Tablas originales y pendientes visibles, sin renormalizar3 ciudades | creation.ts; fixtures/creation-catalog.ts | creation.test.ts | CONFORME | Conservar cobertura mundial limitada identificada | 04 |
| R71 | Procedencias · Augyre | Origen social | 10/15/20/55%; concesiones y categorías nuevas | fixtures/creation-catalog.ts · socialOrigins | creation-catalog.test.ts | DESVIACIÓN | Tablas existentes; siete categorías y narrativa vieja deben sincronizarse | 04 |
| R72 | Procedencias · Ficino | Todas las rutas | Lectura táctil2d10+20; ceguera01–05; especialización no repetible | creation.ts · generateCharacter | creation.test.ts | CONFORME | Preservar regla y verificar duplicación con Scholar | 04 |
| R73 | Procedencias · High Aerie | Sexo/origen | Seer01–10 y tablas femeninas/masculinas sin inventar sexo | creation.ts; fixtures/creation-catalog.ts | creation.test.ts | DESVIACIÓN | Ruta existente; categorías deben migrar a cinco | 04 |
| R74 | Procedencias · Foreteller | Arquetipo concedido | Seer automático, Foretelling3d10+15 y Facultad distinta2d10+15 | creation.ts · generateCharacter/chooseFaculties | creation.test.ts | DESVIACIÓN | Concesiones principales existentes; Raciocinio debe ser Intuición | 04 |
| R75 | Procedencias · Variantes | Praetorian/Censor/Chaperone | 10%/20%/20%; concesiones exactas, no truncar50 | creation.ts · generateCharacter | creation.test.ts | CONFORME | Agregar máximos analíticos de todas fórmulas y bonos | 04 |
| R76 | Procedencias · Posesiones | Ficha inicial | Ahorros líquidos distintos del valor del negocio; sin equipo genérico | creation.ts · possessions; creation-record.ts | creation-record.test.ts | PENDIENTE | Texto/tiradas presentes; estructurar instancias y saldo con procedencia | 04–05 |
| A01 | Plan · Autoridad | Cualquier ejecución | Motor único, UI sin RNG de reglas; versiones registradas | ai-decision.ts; automation.ts; tactical.ts; apps/web/lib/coliseum-worker.ts | integration-metrics.test.ts; audit-integration.ts | CONFORME | Reutilizar funciones compartidas en servidor del portal | 02–06 |
| A02 | Plan · Identidad | Perfil privado | ID estable autorizado; alias no acredita propiedad | apps/web/lib/session.ts · issueSession/currentSession | scripts/test-web.ts | DESVIACIÓN | Sesión solo alias/nonce; definir identidad opaca firmada sin nuevo login | 05 |
| A03 | Plan · Persistencia | Activo/inventario/cristales/progreso | PostgreSQL, revisiones, transacción e idempotencia | player-profile.ts; lib/records.ts; db/migrations/004_created_characters.sql | player-profile.test.ts; scripts/test-web.ts | DESVIACIÓN | Activo localStorage; catálogo compartido no es ficha privada | 05 |
| A04 | Plan · Encuentro | Inicio y finalización | Snapshot/versión/seed/eventos servidor; finalizar antes de restaurar | lab.tsx; coliseum.tsx; lib/records.ts | scripts/test-web.ts; coliseum.test.ts | PENDIENTE | Lifecycle persistente, locks, restauración sandbox única y resultados inmutables | 06 |
| A05 | Plan · Cinco niveles | Progreso por personaje | 1 inicial; victoria desbloquea siguiente;5 final; sin recompensa | engine/src/coliseum.ts; app/coliseum.tsx | coliseum.test.ts | DESVIACIÓN | Actual es supervivencia ilimitada; mantenerla en Avanzado | 06/11 |
| A06 | Plan · Mapa | Nuevo encuentro básico | 19 zonas radio2, PJ centro, rivales borde, sin obstáculos nuevos | generator.ts; fixtures/tactical-demo.ts | tactical.test.ts | PENDIENTE | Nuevo proveedor explícito de ensayo, no balance ficticio | 06 |
| A07 | Plan · Catálogo tienda | Consulta | price:null no gratuito; sin compra ni adquisición | catalog-editor.tsx; fixtures; loadout-editor.tsx | loadout.test.ts | PENDIENTE | Reutilizar catálogo con detalle solo lectura y procedencia | 07 |
| A08 | Plan · Navegación | Portal básico | Home personaje, rutas privadas, Advanced conserva laboratorio | app/page.tsx; app/lab.tsx | scripts/test-creation-route-ui.ts | PENDIENTE | Flag hasta aceptación; compatibilidad ?mode=creation | 08 |
| A09 | Plan · Wizard | Creación básica | 7 pasos, tiradas únicas, sin editor ni20puntos; confirmar una ficha | character-creator.tsx; creation-training.tsx; lib/creation-wizard.ts | scripts/test-creation-accessibility.ts | DESVIACIÓN | Wizard avanzado8pasos conserva controles técnicos y freePoints | 09 |
| A10 | Plan · Mejoras UI | Seleccionar objetivo | Modal selección→RNG servidor→resultados; cancelar sin gasto | Sin pantalla de progresión | Sin prueba específica | PENDIENTE | Focus trap/reintento idempotente/saldos reales | 10 |
| A11 | Plan · Combate UI | Desktop/mobile | Jugador izquierda, mapa central, rival derecha, tracker/log vinculados | combat-layout.tsx; lab.tsx; coliseum.tsx | scripts/test-combat-ui.ts | PENDIENTE | Reutilizar componentes, selección consistente y defensa del PJ manual | 11 |
| A12 | Plan · Compatibilidad | Versiones anteriores | No cambiar significado/hash/RNG; migración explícita | versions.ts; state.ts; portability.ts; creation-record.ts | wizard-compatibility.test.ts; documents.test.ts | CONFORME | Mantener fixture congelado y crear nueva versión en vez de cambios globales | 02–12 |
| A13 | CORE03 + Plan · Experimentos | Sangrado/derribado/contraataques | Solo reglas documentadas en actual; resto Advanced histórico | grade-effects.ts; attack.ts · attackRules | bleeding.test.ts; grade-effects.test.ts; counter-talents.test.ts | HISTÓRICO | Hemorragia y extras del chat no se transfieren al portal; Dos Dagas sí consta en CORE | 03 |
| A14 | Plan · QA | Entrega | E01–E16, propiedad directaAPI, concurrencia, mobile, rollback | .github/workflows/ci.yml; scripts/test-web.ts | CI y scripts UI actuales | PENDIENTE | Extender sin retirar regresiones; producción no validada sin acceso | 12 |

## Catálogo: revisión por Arquetipo

Todas las fórmulas deben probarse por mínimo/máximo analítico, sin recortar resultados a50. Los cambios de habilidad conservan la fórmula confirmada en fuente. Las especializaciones de Scholar/Artist/Ficino y las Facultades exigen validación de duplicados cruzada. La etapa04 debe contrastar de nuevo cada concesión y cada posesión con la revisión registrada.

| ID | Arquetipo | Desviación confirmada o cobertura actual | Responsable |
|---|---|---|---|
| O01 | Artisan | Raciocinio2d6+5→Investigación2d6+5 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O02 | Merchant | Concesiones coinciden; validar posesiones y adicionales | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O03 | Artist | Impresión2d10+15→Persuasión2d10+15 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O04 | Scholar | Raciocinio3d10+5→Concentración3d10+5; dos Sapiencias distintas | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O05 | Medic | Raciocinio3d8+5→Concentración3d8+5 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O06 | Current Tek | Raciocinio3d8+10→Investigación3d8+10 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O07 | Maintenance Worker | Concesiones coinciden; adicionales3×3d6 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O08 | Monstruwacan | Concesiones y condición Seer50% existentes; facultades cruzadas | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O09 | Censor | Raciocinio2d10+15→Persuasión2d10+15 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O10 | Masquer | Impresión2d10+10→Persuasión2d10+10 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O11 | Foreteller | Raciocinio3d8+10→Intuición3d8+10; Seer y Foretelling reservados | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O12 | Chaperone | Concesiones coinciden; variante20%, adicionales2d6 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O13 | Eugenicist | Raciocinio2d10+15→Concentración2d10+15 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O14 | Power Proctor | Concesiones coinciden; posesiones/créditos de acceso | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O15 | Stress Master | Concesiones coinciden; adicionales2×3d6 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O16 | Logomachist | Raciocinio3d10+15→Investigación3d10+15 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O17 | Watchman | Máximos46/41/35 con variante; equipo propiedad Watch | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O18 | Reclaimer | Concesiones coinciden; posesiones de restauración | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O19 | Oneiromancer | Raciocinio3d8+10→Intuición3d8+10 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O20 | Forayer | Concesiones coinciden; adicionales3d6+4; equipo no genérico | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O21 | Rogue | Concesiones coinciden; Dagas3d8+5 y daga poseída | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O22 | Matchmaker | Impresión3d8+5→Interpretación3d8+5 | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |
| O23 | Hospitaller | Concesiones coinciden; no confundir con Medic | Etapa04; fixtures/creation-catalog.ts · archetypes; creation-catalog.test.ts/creation.test.ts |

## Caminos de ejecución y hallazgos de infraestructura

- `tactical.ts → getLegalActions/resolveAction` gobierna tanto el menú como las decisiones de `ai-decision.ts/ai-interpreter.ts`; `automation.ts`, los lotes y el worker de Coliseo reutilizan ese motor. La nueva versión debe atravesar todos los caminos, no cambiar solo la ficha dibujada.
- `versions.ts`, `state.ts` y `portability.ts` registran y verifican identidad/hashes. `creation-record.ts` regenera contra el catálogo recibido. Hay que conservar el catálogo histórico además del motor, no entregar resultados viejos al generador nuevo.
- `apps/web/app/page.tsx` comprueba sesión; `api/records` comprueba sesión/origen/revisión, pero la biblioteca es compartida. `session.ts` contiene alias/expiry/nonce, no identidad estable propietaria. No usar alias para autorizar personajes privados. Nuevo perfil e inventario requieren migraciones aditivas en etapa05.
- `player-profile.ts` y `coliseum.tsx` usan almacenamiento del navegador. El perfil activo no es persistencia PostgreSQL ni continuidad segura entre equipos. La nueva experiencia no puede declarar persistencia servidor basándose en ese almacenamiento.
- La migración004 solo amplía tipos de registros: no crea tablas privadas de perfil, cristales, encuentros ni progreso. `test-web.ts` ensaya en PGlite aislado (CI con PostgreSQL17), nunca se apuntó a producción.
- La UI técnica actual conserva seeds, editor de atributos,20puntos y modo de múltiples PJ. Debe quedar accesible en Avanzado; la nueva Home todavía no existe y no se ha activado anticipadamente.

## Clasificación de coincidencias solicitadas

Búsqueda reproducible: `rg -n 'vulnerability|legacy|freePoints|slightly_favored|slightly_harmed|requiresImpact|Math.min\(100|max\(50\)|Raciocinio|Coordinación|Sentidos|Fuerza Bruta|Impresión|throwing' packages apps/web scripts docs`.

| Coincidencia / ubicación | Clasificación | Tratamiento |
|---|---|---|
| `character.ts` deriveHistoricalCharacter/attackTarget; `attack.ts` armorProfile y rama sin calculationVersion; `schemas` character.vulnerability | Dato/ejecución histórica | Conservar bajo versión explícita; no usar en portal actual |
| `documents.ts` delete fighter.vulnerability; `versions.ts` legacy-*; `playtest.ts` legacyDefense | Compatibilidad de lectura/migración | No reemplazo global ni derivación de Resistencia nueva |
| `combat-log.tsx` impresión de detail.vulnerability; `catalog-editor.tsx` descriptor/filtrado | Presentación de formatos históricos | No atribuir a ficha nueva; revisar formularios actuales en etapa07 |
| `freePoints` creation.ts, character-creator.tsx, creation-training.tsx, creation-wizard.ts | Uso activo de regla anterior | Etapa04/09 crea versión sin20puntos; preservar importación vieja |
| `slightly_*` creation-catalog.ts y creation-training.tsx, categorías de fixture | Uso activo y texto obsoleto para CORE actual | Mapear categorías solo al nuevo catálogo, no editar históricos |
| `requiresImpact` skills.ts, attack.ts, playtest.ts, versions.ts, coliseum.ts y resistance.ts | Política activa antigua/ensayo configurable | Nueva versión01garantizado; conservar lectura/configuración histórica |
| `Math.min(100)` skills.ts y parry en attack.ts; `dice.thresholds` límite100 | Uso activo incompatible | Etapa02/03, pruebas de162 y100natural |
| `max(50)` schemas/index.ts, fighterSchema, resistance.ts, records.ts | Mixto: límite de creación/criatura válido, progresión humana incompatible | Separar contrato creación50 de progreso100, sin ampliar acciones de criatura |
| Cinco habilidades eliminadas en fixtures/creation-catalog.ts, generador y UI de puntos | Datos activos obsoletos | Sincronización etapa04, no conservar como elegibles actuales |
| `throwing` creation-record.ts/mapeos, tactical.ts, attack.ts y skills.ts | Uso activo, parte mapeo correcto y consumidor incorrecto | Conservar Dominio; usar Percepción en versión vigente |
| `legacy` de borrador en character-creator.tsx | Compatibilidad UI | Mantener importación de borradores y validación por versión |
| Coincidencias en tests y scripts de auditoría/captura | Prueba de compatibilidad o evidencia de desviación antigua | No borrar pruebas/hashes para forzar nueva suite |
| Coincidencias en reports y docs históricos versionados | Evidencia histórica; algunos textos de guías actuales obsoletos | Preservar reportes, actualizar guías vivas en etapa12 y enlazar versiones |

## Regresiones previas y pendientes humanos

La CI de49aba71 fallaba al reanudar Coliseo: `initialExisting=true` del perfil predeterminado inhibía el autoguardado. Corregido por772ebd0, separando selección inicial de omisión explícita de carrera guardada. Verificado localmente con `test:ui` (incluye recarga y Reanudar IA),155tests, lint, formato, types, build y test:web. No cambió reglas ni rediseñó el portal. CI remoto se registra en progreso.

Permanecen pendientes de diseño: generación/límites/progresión de Resistencia humana; restantes procedencias; aprendizaje de Entrenadas; tablas de pifias/lesiones; interrupción de Dos Dagas; percepción pasiva; cuantías psicológicas; absorción de algunos escudos; reparación y Energía por modelo; dificultad/composición definitiva de encuentros y cinco niveles; precios/recompensas/economía. Se usan solo fixtures autorizados identificados, sin presentar ensayos como reglas finales. La restauración de Home es política sandbox del plan. Estos pendientes no impiden implementar estructura, validaciones y pruebas con fixtures explícitos.

