# Despliegue privado

## Local

Con Node 24 y npm, ejecutar `npm ci` y `npm run dev`. El servidor local escucha en `127.0.0.1:3000`. Sin configuración de sesión, el modo de desarrollo habilita el tablero y el editor local. La API compartida requiere sesión y base de datos.

Para probar el flujo privado con un PostgreSQL propio, copiar los nombres de variables de `.env.example` a `apps/web/.env.local` y aplicar las migraciones con `npm run migrate`. Configurar `APP_ORIGIN` con el origen exacto del navegador, por ejemplo `http://127.0.0.1:3000`.

## Vercel

1. Crear o enlazar el proyecto privado en Vercel al repositorio. Elegir Next.js, Node.js 24, `apps/web` como directorio raíz e incluir los archivos compartidos fuera del directorio raíz. Configurar el comando de build en `next build --webpack`. [Configuración de monorepos en Vercel](https://vercel.com/docs/monorepos).
2. Configurar `DATABASE_URL`, `SESSION_SECRET`, `SHARED_PASSWORD_HASH` y `APP_ORIGIN` por ambiente. Usar una base o rama de PostgreSQL separada para preview. `SESSION_SECRET` debe tener al menos 32 bytes. Generar el hash con `node scripts/hash-password.ts`, pasando la contraseña por entrada estándar desde un gestor de secretos.
3. Aplicar las migraciones en la base elegida antes de promover el despliegue.
4. Abrir dos sesiones con alias distintos. Verificar lectura compartida, escritura con revisión esperada y persistencia de un lote. Confirmar que las rutas privadas denieguen lecturas y escrituras sin sesión.
5. Para revertir código, promover el último despliegue compatible con las migraciones aplicadas. Conservar las revisiones y los checkpoints de producción.

`npm run test:web` prueba el build de producción local con una base efímera. En CI utiliza PostgreSQL 17 y lanza dos ediciones concurrentes. La prueba local efímera verifica el conflicto con dos sesiones mediante escrituras secuenciales.

## Perfil Playtest: error al cargar en producción

El login requiere las variables de sesión, pero el perfil privado también requiere PostgreSQL. Poder iniciar sesión no confirma que la base esté configurada. El build actual no aplica migraciones automáticamente.

1. Comprobar que `DATABASE_URL` existe para el ambiente del despliegue. Si no hay base, conectar una integración PostgreSQL desde el Marketplace de Vercel al proyecto y a Production. La integración puede inyectar las variables de conexión; verificar el nombre exacto `DATABASE_URL`. No compartir su valor en chats ni capturas.
2. Aplicar las migraciones con `npm run migrate`, desde la raíz del repositorio y con la conexión del ambiente correspondiente configurada localmente en `apps/web/.env.local`. Para una base existente que solo carece del perfil Playtest, también se puede ejecutar `db/migrations/005_playtest_profiles.sql` en su editor SQL. La migración es aditiva e idempotente y no elimina datos.
3. Si se agregó o cambió una variable en Vercel, hacer un nuevo despliegue para que el servidor la reciba. Reintentar la carga del perfil.

La API devuelve `STORAGE_NOT_CONFIGURED` si falta la variable, `STORAGE_SCHEMA_MISSING` si PostgreSQL informa tablas inexistentes y `STORAGE_UNAVAILABLE` para los demás fallos. Los logs registran únicamente un código de diagnóstico seguro, sin URLs, contraseñas, SQL ni contenido de perfiles. Una lectura fallida ya no afirma que hubo un intento de guardado; una escritura sin confirmación conserva las instrucciones de recuperación idempotente.

Referencia: [Postgres en Vercel](https://vercel.com/docs/postgres), [integraciones de almacenamiento](https://vercel.com/docs/marketplace-storage).
