# Despliegue privado

## Local

Con Node 24 y npm, ejecutar `npm ci` y `npm run dev`. El servidor local escucha en `127.0.0.1:3000`. Sin configuración de sesión, el modo de desarrollo habilita el tablero y el editor local. La API compartida requiere sesión y base de datos.

Para probar el flujo privado con un PostgreSQL propio, copiar los nombres de variables de `.env.example` a `apps/web/.env.local` y aplicar las migraciones con `npm run migrate`. Configurar `APP_ORIGIN` con el origen exacto del navegador, por ejemplo `http://127.0.0.1:3000`.

## Vercel

1. Crear o enlazar el proyecto privado en Vercel al repositorio. Elegir Next.js, Node.js 24, `apps/web` como directorio raíz e incluir los archivos compartidos fuera del directorio raíz. Usar `npm run build` como comando (o el valor automático del preset). No reemplazarlo por `next build`: se omitiría el paso de migraciones. [Configuración de monorepos en Vercel](https://vercel.com/docs/monorepos).
2. Configurar `DATABASE_URL`, `SESSION_SECRET`, `SHARED_PASSWORD_HASH` y `APP_ORIGIN` por ambiente. Usar una base o rama de PostgreSQL separada para preview. `SESSION_SECRET` debe tener al menos 32 bytes. Generar el hash con `node scripts/hash-password.ts`, pasando la contraseña por entrada estándar desde un gestor de secretos.
3. El prebuild npm aplica las migraciones001–005si existe conexión: usa `DATABASE_URL_UNPOOLED` cuando está disponible, o `DATABASE_URL`. Un bloqueo transaccional serializa despliegues y todo el conjunto se confirma o revierte junto. Las migraciones son idempotentes, aditivas y no borran personajes. El comando funciona desde la raíz o `apps/web`. Si falla, el build se detiene con diagnóstico sin credenciales. También se pueden ejecutar manualmente con `npm run migrate`.
4. Abrir dos sesiones con alias distintos. Verificar lectura compartida, escritura con revisión esperada y persistencia de un lote. Confirmar que las rutas privadas denieguen lecturas y escrituras sin sesión.
5. Para revertir código, promover el último despliegue compatible con las migraciones aplicadas. Conservar las revisiones y los checkpoints de producción.

`npm run test:web` prueba el build de producción local con una base efímera. En CI utiliza PostgreSQL 17 y lanza dos ediciones concurrentes. La prueba local efímera verifica el conflicto con dos sesiones mediante escrituras secuenciales.

## Perfil Playtest: error al cargar en producción

El login requiere las variables de sesión, pero el perfil privado también requiere PostgreSQL. Poder iniciar sesión no confirma que la base esté configurada. Desde la etapa12, `npm run build` prepara las tablas automáticamente cuando hay conexión configurada.

1. Comprobar que `DATABASE_URL` existe para el ambiente del despliegue. Si no hay base, conectar una integración PostgreSQL desde el Marketplace de Vercel al proyecto y a Production. La integración puede inyectar las variables de conexión; verificar el nombre exacto `DATABASE_URL`. No compartir su valor en chats ni capturas.
2. Aplicar las migraciones con `npm run migrate`, desde la raíz del repositorio y con la conexión del ambiente correspondiente configurada localmente en `apps/web/.env.local`. Para una base existente que solo carece del perfil Playtest, también se puede ejecutar `db/migrations/005_playtest_profiles.sql` en su editor SQL. La migración es aditiva e idempotente y no elimina datos.
3. Si se agregó o cambió una variable en Vercel, hacer un nuevo despliegue para que el servidor la reciba. Reintentar la carga del perfil.

La API devuelve `STORAGE_NOT_CONFIGURED` si falta la variable, `STORAGE_SCHEMA_MISSING` si PostgreSQL informa tablas inexistentes y `STORAGE_UNAVAILABLE` para los demás fallos. Los logs registran únicamente un código de diagnóstico seguro, sin URLs, contraseñas, SQL ni contenido de perfiles. Una lectura fallida ya no afirma que hubo un intento de guardado; una escritura sin confirmación conserva las instrucciones de recuperación idempotente.

Referencia: [Postgres en Vercel](https://vercel.com/docs/postgres), [integraciones de almacenamiento](https://vercel.com/docs/marketplace-storage).

## Activación, continuidad y reversión

Home es la raíz por defecto; `/playtest` es alias de la misma experiencia y `/advanced` conserva el laboratorio. `PLAYTEST_PORTAL_ENABLED=0` vuelve a mostrar Lab en la raíz; eliminar el flag o usar1reactiva Home. Esto no modifica la base ni elimina el acceso privado. Una sesión anterior sin identidad de perfil debe volver a iniciar sesión.

Los perfiles pertenecen a la identidad firmada de ese navegador. Logout/login conserva identidad y personaje activo mientras siga `tnl_profile`; el alias por sí solo no recupera propiedad en otro navegador. Mantener SESSION_SECRET estable. Los personajes locales de desarrollo en memoria no se transfieren automáticamente a producción.

Antes de migrar una base con datos, guardar un backup o punto de restauración del proveedor. Para revertir la interfaz, cambiar el flag o promover el último despliegue compatible conservando tablas y perfiles; no ejecutar DROP ni resetear saldos. El runner permite repetir las migraciones sin reconstruir personajes. Una URL de conexión de Production nunca se usa para pruebas: `test:web` genera una base efímera o requiere explícitamente `TNL_TEST_DATABASE_URL` de ensayo.

Al cierre, comprobar el build de Vercel y entrar con el login existente: Home, creación, mejora, equipo, encuentro y retorno, recarga y logout/login. Las pruebas locales/CI no certifican el despliegue privado. En esta sesión el usuario creó Neon y confirmó el ingreso al wizard; no hay acceso directo a credenciales ni verificación autenticada independiente de la release final en producción.
