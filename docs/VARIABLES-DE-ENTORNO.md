# Variables de entorno

Qué variables usa Obrix, para qué sirven y dónde se cargan.

> **Este archivo no lleva valores secretos.** El repositorio es público: las claves reales van solo en `.env`
> (ignorado por git) y en Vercel → Project → Settings → Environment Variables.

"En Vercel" indica si la variable estaba cargada en producción al 22/12/2026.

## Necesarias

| Variable | Secreta | En Vercel | Para qué sirve |
| --- | --- | --- | --- |
| `DATABASE_URL` | Sí | Sí | Conexión TCP a PostgreSQL (Prisma Postgres). |
| `NEXTAUTH_SECRET` | Sí | Sí | Firma las sesiones y los tokens. Uno distinto por entorno. |
| `NEXTAUTH_URL` | No | Sí | URL del sitio. Local: `http://localhost:3000`. Producción: `https://obrix-five.vercel.app`. |
| `ANTHROPIC_API_KEY` | Sí | Sí | IA de la Consola con Claude (modelo fijo en el código: `MODELO_CLAUDE`, en `src/lib/obrix/servidor/ia.ts`). Si está, es la que se usa. Alcanza con una de las tres claves de IA. |
| `GOOGLE_API_KEY` | Sí | Sí | IA de la Consola con Google AI Studio. |
| `OPENROUTER_API_KEY` | Sí | Sí | IA de la Consola con OpenRouter. |

## Opcionales

| Variable | Secreta | En Vercel | Si falta |
| --- | --- | --- | --- |
| `GOOGLE_MODEL` | No | Sí | `gemini-3.1-flash-lite` |
| `OPENROUTER_MODEL` | No | Sí | `google/gemma-4-31b-it:free` |
| `OBRIX_IA_PROVIDER` | No | No | Se usa la primera con clave: Claude, Google, OpenRouter; si falla, sigue la próxima. Con `anthropic`, `google` u `openrouter` se fuerza una, sin respaldo. |
| `OBRIX_IA_TIMEOUT_MS` | No | No | 90000 (90 segundos por respuesta). |
| `OBRIX_IA_LIMIT_PER_MIN` | No | No | 8 pedidos a la IA por minuto y por IP. |
| `OBRIX_READ_LIMIT_PER_MIN` | No | No | 120 lecturas públicas por minuto y por IP. |
| `RATE_LIMIT_PER_MIN` | No | Sí | 10 |
| `LOGIN_RATE_LIMIT_PER_MIN` | No | Sí | 8 |
| `REGISTRO_RATE_LIMIT_PER_MIN` | No | Sí | 5 |
| `RATE_LIMIT_STORE` | No | No | Upstash si están sus credenciales; si no, memoria. |
| `UPSTASH_REDIS_REST_URL` | No | No | Los límites se cuentan en memoria, por instancia. |
| `UPSTASH_REDIS_REST_TOKEN` | Sí | No | Igual que la anterior. |
| `SEED_DEMO_PASSWORD` | Sí | Sí | Contraseña de las cuentas demo. Solo la usa `npm run db:seed`. |
| `OBRIX_TIEMPOS` | No | No | Con `1` muestra cuánto tarda cada escritura. Solo para medir. |

## Presentes pero sin uso en el código web actual

- `GOOGLE_PLACES_API_KEY` y `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`: figuran en `.env.example`.
- `IA_DEMO`, `PRISMA_DATABASE_URL` y `POSTGRES_URL`: figuran en Vercel. Las dos últimas las crea la integración de Prisma.

## Cómo cargarlas

- **Local:** `cp .env.example .env` y completar los valores.
- **Vercel:** agregarlas en Settings → Environment Variables y volver a desplegar; un deploy existente no toma los cambios.
