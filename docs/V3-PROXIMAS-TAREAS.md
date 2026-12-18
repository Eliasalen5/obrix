# Obrix v3 — próximas tareas y funciones retiradas de la v2

Este documento registra lo que tenía la app vieja (fork "obrix integración v2")
y que **queda fuera del alcance de la integración con Obrix**, para retomarlo
después. Nada de esto se pierde: el código sigue en el historial de git
(commit `6337c6a`, "punto de partida limpio") y en las rutas indicadas abajo.

## Decisiones de la integración v2 (16/12/2026)

| Tema | Decisión |
|---|---|
| UI | Ant Design con tema naranja (`#ff6600`) y negro (`#171717`); se mantiene la navegación actual. |
| Alcance | Solo funciones de Obrix: carga de productos por local (manual y Excel), catálogo y revisión, buscador y comparador para clientes, y la Consola (chat de necesidades con recomendación). |
| IA | La Consola usa un LLM en dos etapas (necesidades y recomendación); las cuentas y la elección de productos son código. Proveedor: Google AI Studio (`gemini-3.1-flash-lite`) u OpenRouter, por variables de entorno. |
| Mobile | No hay app mobile. Se ajusta la vista móvil (responsive) en v3. |
| Planes y comisiones | Se quitan de v2. |
| Chat con imágenes | No se incluye. |
| Ubicación (18/12/2026) | Zonas fijas en lugar de coordenadas: sin mapa, sin distancias. El cliente guarda su zona en el perfil (se pide en el registro) y el local la suya; la Consola solo recomienda locales de la zona del cliente (coincidencia exacta). Lista en `src/lib/zonas.ts`: las de antes más Baradero y San Pedro; se suman a demanda. |
| Antes de recomendar (18/12/2026) | Con la lista cerrada, la Consola no recomienda sola: sin sesión pide crear cuenta o ingresar (el chat queda guardado en la pestaña y vuelve a `/cliente/proyecto`); con sesión pide confirmar, con la zona del perfil (se puede cambiar ahí y se guarda). |
| Chat y registro (18/12/2026) | El chat en curso se guarda en la pestaña y es el mismo en la portada y en `/cliente/proyecto`. Quien se registra con la lista cerrada vuelve a `/cliente/proyecto` y recibe la recomendación con la zona del registro, sin confirmar otra vez; quien ingresa con su cuenta confirma la zona. Al salir de la cuenta el chat deja de verse. |
| Vista de proyectos (18/12/2026) | Una sola página, "Proyectos" (`/cliente/proyecto`; un guardado se abre en `/cliente/proyecto/[id]`), con un panel izquierdo (cajón en celular) con el chat en curso, el historial por fecha, buscador y "Nuevo proyecto"; va sin pie de página. Un proyecto guardado se abre tal como quedó, solo lectura; el del chat en curso se puede seguir. El cliente puede borrar sus proyectos desde el historial, con confirmación; los pedidos ya hechos quedan. Un chat sin recomendación no se guarda en la base: al empezar otro se pregunta antes. El chat de la portada usa el mismo diseño, dentro de una tarjeta y sin panel. |
| Pedidos (18/12/2026) | Vuelven, sobre el modelo de Obrix. En la recomendación (chat o proyecto guardado) hay un solo botón: "Realizar pedido al local". Crea un pedido por local, todos o ninguno, con los precios de la base en ese momento; si cambiaron, lo avisa y se pide con el total nuevo. El pedido es una foto y repetirlo no lo duplica. El cliente lo ve en `/cliente/pedidos` y ahí edita su nota cuando quiere; el local lo ve en `/comercio/pedidos` con el nombre y el teléfono del cliente (o el email si no cargó teléfono). Sin estados, aceptación ni cancelación todavía. La Consola, el buscador, la ficha y el comparador solo muestran locales activos: uno pendiente o suspendido no recibe pedidos. |

## Funciones retiradas de v2 (qué había y dónde estaba)

### Planes y comisiones
- `src/lib/planes.ts`: Inicial ($0, 6 % comisión, 50 productos), Comercio ($15.000/mes, 3,5 %), Profesional ($40.000/mes, 2 %).
- `src/lib/validators/plan.ts`, `src/lib/api/adminComercioClient.ts`.
- `src/app/(admin)/dashboard/comercios/` (asignar plan, ver suscripciones).
- Insignia de plan en `src/components/layout/comercio/CommerceShell.tsx`.

### Pedidos
- Cliente: crear pedido desde la cotización, `/cliente/pedidos` (listar y cancelar).
- Comercio: `/comercio/pedidos` (recibir y cambiar estado).
- `src/lib/api/pedidoClient.ts`, `src/lib/validators/pedido.ts`, tests `pedido-*`.
- Nota: el diseño de Obrix prevé pedido con precio congelado y aceptación explícita del comercio. Retomarlo en v3 sobre el modelo `obrix_`.

### Búsqueda por foto / visión
- `src/app/busqueda/foto/*`, `src/lib/vision/*`, `src/lib/api/visionClient.ts`, `src/lib/validators/vision.ts`.
- Botón de foto en `src/components/home/HeroAsistente.tsx`.
- Límites: JPG/PNG/WebP, máx. 4 MB, descripción de 10 a 500 caracteres.

### Alta y perfil de comercio
- `src/components/forms/SolicitudComercioForm.tsx` (771 líneas), `MapaConfirmacion.tsx` (Leaflet), `DireccionConAutocompletado.tsx` y `src/lib/services/geocoding.service.ts` (Google Places).
- `src/app/registro/comercio/`, `src/app/(admin)/solicitudes-comercio/`, `src/app/(comercio)/comercio/perfil/`.
- Variables: `GOOGLE_PLACES_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`.
- Decidido (18/12/2026): no se rescata. El local elige una zona de la lista; no hay mapa ni coordenadas.

### Panel y secciones "pronto" del comercio
- `ResumenComercio.tsx` (KPIs de pedidos) y enlaces sin página: clientes, sucursales, reportes, promociones, plan, estadísticas, asistente.

### Cercanía y ranking por distancia
- Cotización ordenada por precio y distancia (haversine) con geolocalización del navegador y selector de localidad en `NavBar.tsx`.
- Retirado también de la Consola (18/12/2026): coordenadas del local (`lat`/`lng`), barrios con coordenadas, distancia en km, opción "lo más cerca" y el criterio de distancia del asistente. Reemplazado por zonas (ver decisiones).

### API y plataforma
- API versionada `/api/v1` con alias legacy `/api/*` (`src/proxy.ts`, headers `Deprecation`/`Link`).
- Auth Bearer para mobile: `POST /api/v1/auth/token`, `src/lib/auth/signToken.ts`, `apiAuth.ts`.
- Revocación de sesiones por admin (`tokenVersion`, `/api/v1/admin/usuarios/[id]/revocar-sesiones`).
- Rate limit con Upstash Redis (`src/lib/rate-limit.ts`); en producción serverless sigue pendiente validarlo.

### App mobile (Expo)
- Carpeta `mobile/` (Expo SDK 58, expo-router): login, asistente, cotización, pedidos; usaba el alias `@shared/*` hacia `src/lib/*`.
- Reemplazo previsto: **vista móvil responsive de la web** (ver v3).

### Otros
- Catálogo maestro con propuestas del comercio y revisión admin, con detección de duplicados en 3 niveles (reemplazado por la taxonomía, normalización y cola de no reconocidos de Obrix).
- Grupos de índice que incluyen la marca ("Cemento Loma Negra 50 kg" ≠ "Cemento Avellaneda 50 kg"): decisión previa a revisar contra la taxonomía de Obrix.

## Próximas tareas v3

1. **Vista móvil**: ajustar todas las pantallas a móvil (navbar, tablas de carga, comparador, Consola).
2. **Pedidos**: hechos en su versión básica (ver decisiones). Falta definir estados, aceptación del comercio, cancelación, vencimiento del precio (48 h) y avisos por email. Falta también actualizar las preguntas de ayuda, los términos y la privacidad, hoy genéricos.
3. **Planes y comisiones**: reponer si se mantiene el modelo comercial.
4. ~~**Alta de comercio con mapa**~~: descartado (18/12/2026). El alta (`/registro/comercio`) pide la zona del local de la lista fija y el comercio la cambia en "Datos del local".
5. **Búsqueda por foto** (entrada por imagen) y chat con imágenes en la Consola.
6. **Correcciones de seguridad (etapa v3)**: `npm audit` marca 9 vulnerabilidades, todas de `exceljs` (la usa solo el navegador, en la importación de listas de Excel). Resolver actualizando o reemplazando la librería, y volver a correr `npm audit` al cerrar.
7. **Proveedor de IA de la Consola**: pasar del plan gratuito a uno pago o a Claude; evaluar costo, latencia y calidad. Los modelos gratuitos de OpenRouter estaban saturados y Gemma 4 por Google tarda ~50 s por turno. Revisar también el texto de la recomendación que arma el modelo (a veces repite el total) y la privacidad de los prompts en planes gratuitos.
8. Del diseño de Obrix: actualización masiva de precios, aviso de precio viejo (más de 15 días), sustitutos, preguntas aclaratorias de la IA, lista por etapas.
9. Rate limit compartido (Upstash) validado en producción.
10. Revisar recetas y rendimientos con un maestro mayor de obra.
11. **Zonas**: preguntas abiertas.
    - ¿El cliente necesita poder ver locales de una zona vecina cuando en la suya falta algo? Hoy lo que no hay en su zona queda "no incluido".
    - Los usuarios ya registrados (y los locales cargados antes) no tienen zona: la eligen en la tarjeta de confirmar o en "Datos del local". ¿Hace falta avisarles o pedirla al ingresar?
    - "Otra zona" sigue en la lista: un local en "Otra zona" se recomienda a clientes en "Otra zona". ¿Se quita?
    - Texto de cookies (`/cookies`): menciona la clave `ubicacion`; ahora la barra guarda `obrix:zona` y la Consola guarda el chat en curso en la pestaña (`obrix:chat`, `obrix:chat:continuar`) (revisar junto con los legales).

## Registro de la limpieza (rama `feat/integracion-obrix-limpieza`)

Primer paso de la integración: la app vieja queda como caparazón (diseño, navegación y legales) y se retiró la funcionalidad fuera de alcance.

**Borrado** (recuperable desde `main`): carpeta `mobile/`; páginas de pedidos (cliente y comercio), planes de admin (`dashboard/comercios`), búsqueda por foto, registro de comercio, altas de comercio, perfil y resumen del comercio; formularios con mapa y autocompletado; clientes y validadores de pedidos, planes, visión, ofertas públicas, búsqueda IA y comercio; `planes.ts`, `geocoding.service.ts`, `signToken.ts`, la ruta `POST /api/v1/auth/token`, el limiter de visión, el alias `/api/*` de `src/proxy.ts`, la dependencia `leaflet` y sus tests.

**Visible pero inerte** (se ve igual, no navega ni ejecuta; texto "Próximamente"): "Mis pedidos", "Pedidos recibidos" y "Altas de comercio" en el menú de cuenta; "Sumar mi comercio" (menú y móvil), "Solicitar alta" en el login, "Quiero sumar mi negocio" y los enlaces "Publicar mi comercio" y "Planes" del footer; entradas Pedidos, Perfil comercial y menú de cuenta en `CommerceShell`; pestaña "Imagen" del hero; botón "Hacer pedido" del comparador. Se usa `src/components/ui/EnlaceInactivo.tsx` o `disabled`.

**Se mantiene**: textos legales (aún mencionan pedidos y precios congelados: revisar al definir v3), login y registro de cliente, guards por rol, rate limit, Prisma con `Usuario`, y las pantallas en alcance que se reemplazarán con Obrix (`OfertasManager`, `CatalogoManager`, `SolicitudesManager`, `ProyectoWizard`, `HeroAsistente`).

**Pendiente de limpieza posterior**: `README.md`, `PROMPT.md` y `AGENTS.md` siguen describiendo el sistema anterior; `src/lib/auth/callback.ts` conserva mensajes para rutas retiradas; `/ofertas` y `/comercios` (enlazadas en la barra) todavía no existen.
