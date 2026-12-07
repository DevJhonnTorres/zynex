# Zynex P2P estilo Moni — diseño

Fecha: 2026-12-06 · Estado: borrador para aprobación

## Intención

Zynex hoy es un escrow de una sola orden entre dos partes ya acordadas, con un solo token (MockUSDT) en Base Sepolia. El objetivo es que funcione como [Moni](https://moni.com.co/): un mercado P2P abierto, sin custodia, donde cualquiera publica un anuncio para vender cripto por moneda local, cualquiera lo toma, el contrato guarda los fondos y libera cuando ambos confirman. Se suma un agregador de swaps, que en EVM lo da Uniswap.

Se replican las **funciones y el flujo**, no la marca, los textos ni el diseño de Moni.

## Objetivos

- Mercado abierto de anuncios: vender token X por moneda local, con precio, límites, método de pago y plazo.
- Escrow en contrato, sin que Zynex custodie fondos.
- Compras parciales y disputas con fondos bloqueados mientras se resuelve.
- Fee del 1% escrito en el contrato.
- Login por firma de wallet, sin usuario ni contraseña.
- Página `/swap` con Uniswap: cotizaciones, swap entre tokens y precio de referencia en los anuncios.
- Multi-token con lista de tokens permitidos.

## No objetivos (fase posterior)

Crosschain, acciones tokenizadas, pagos a China, app móvil, KYC, modo presencial con QR, Solana/Tron/Celo, chat entre usuarios.

## Anti-objetivos

- Que Zynex pueda mover fondos de usuarios (hoy un "agente" centralizado activa y expira las órdenes; eso se elimina).
- Aceptar cualquier token sin filtro, porque abre la puerta a tokens falsos.
- Publicar en mainnet con fondos reales sin auditoría.

## Restricciones

- Uniswap solo tiene liquidez real en mainnet. El P2P se prueba en Base Sepolia; el swap se desarrolla leyendo cotizaciones de mainnet (sin ejecutar) hasta la fase de mainnet.
- Stack existente: Next.js 16, React 19, wagmi 2, viem 2, RainbowKit, Tailwind 4. Contratos en Foundry (repo `zynex-contracts`). Iconos con Octicons, no emojis.
- `zynex/AGENTS.md` pide leer `node_modules/next/dist/docs/` antes de escribir código de Next.
- La API key de Alchemy hardcodeada en `components/exchange/OrderBook.tsx:18` debe pasar a variable de entorno antes de cualquier publicación.

## Enfoques considerados

- **A. Contrato nuevo primero, luego app, luego swap, luego mainnet. (Elegido.)** El diseño de anuncios con compras parciales exige otro contrato, y todo lo demás depende de él. Más lento al inicio, más sólido.
- B. Pantallas primero con datos simulados. Se ve rápido, pero la mitad se rehace cuando llega el contrato.
- C. Todo en paralelo. Rápido en tiempo, frágil si cambia la interfaz del contrato.

## Diseño

### Contrato `MarketP2P` (repo `zynex-contracts`)

Un solo contrato con anuncios y órdenes en storage, en lugar de un contrato por orden. Es más barato y permite compras parciales. Se despliega aparte de los contratos actuales, que quedan como están.

**Anuncio** (el vendedor deposita el token al crearlo):
`maker`, `token`, `total`, `restante`, `fiat` (código de moneda), `precio` (moneda local por unidad, escalado), `minimoCompra`, `metodoPago` (id), `ventanaPago`, `activo`, `fills`.

**Orden** (la crea un comprador sobre un anuncio):
`adId`, `comprador`, `monto`, `estado`, `limitePago`, `limiteConfirmacion`.

**Estados:** `ESPERANDO_PAGO → PAGADA → LIBERADA`, con salidas `EXPIRADA`, `DISPUTA → RESUELTA`.

**Reglas (copian las de Moni):**
- Compra mínima del 30% del total del anuncio; máximo 3 compras por anuncio; la tercera debe tomar todo el remanente.
- Ventana de pago elegida por el vendedor entre 10 minutos y 48 horas.
- Tras marcar "pagado", el vendedor tiene 4 horas para confirmar; si no, el comprador puede abrir disputa.
- Si vence la ventana de pago sin que el comprador marque "pagado", **cualquiera** puede cancelar la orden y el monto vuelve al remanente del anuncio. Esto reemplaza al agente centralizado actual.
- Fee: `feeBps = 100` (1%), tope duro de 1% en el contrato, descontado del monto que recibe el comprador, enviado al treasury.
- El vendedor puede cerrar el anuncio y recuperar lo que no esté en órdenes abiertas.
- Solo tokens de una lista permitida administrada por el admin. Se rechazan tokens con comisión en la transferencia (se compara el saldo antes y después del depósito). ETH nativo queda fuera; se usa WETH.
- `ReentrancyGuard`, `SafeERC20`, eventos para cada cambio de estado.

**Disputas:** se conserva el modelo actual de `DisputeModule` (voto 2 de 3: comprador, vendedor, árbitro), adaptado para trabajar con órdenes del nuevo contrato. Los fondos quedan bloqueados mientras la disputa está abierta.

### Backend mínimo (rutas de Next.js)

- **Login por firma (SIWE):** sesión firmada en cookie.
- **Datos de pago:** el vendedor guarda sus datos (por ejemplo Nequi) en una base de datos; solo el vendedor y el comprador de una orden abierta pueden leerlos, previa sesión.
- **Proxy de Uniswap:** la API key de Uniswap vive en el servidor.
- **RPC:** la API key de Alchemy pasa a variable de entorno.

### Pantallas (app `zynex`)

| Ruta | Contenido |
|---|---|
| `/comprar` | Lista de anuncios con filtros por token, precio y método de pago |
| `/vender` | Crear un anuncio: token, cantidad, precio, límites, método, plazo |
| `/mis-ads` | Mis anuncios: ver, pausar, cerrar |
| `/ordenes` y `/ordenes/[id]` | Estado de la orden con cuenta regresiva, "ya pagué", "liberar", "abrir disputa" |
| `/swap` | Cotización y swap vía Uniswap |

### Integración con Uniswap

- Uniswap API: `check_approval` → `quote` → `swap`, con Permit2; la wallet firma y envía.
- Cada anuncio muestra cuánto se aleja del precio de mercado del token.
- Botón de respaldo "cambiar en Uniswap" cuando no hay anuncio que calce.
- Lista de tokens permitidos validada también contra la liquidez de los pools.

### Redes

Configuración multi-red desde el inicio. Fase 1 y 2 en Base Sepolia; mainnet en la fase 4.

### Diseño visual (fase 2)

La app usa el sistema de diseño de zynexlabs.tech, tomado de `/Users/jhonn/proyects/zynexlabs` (tema **claro editorial**, sin modo oscuro; el rediseño oscuro de `docs/superpowers/specs/2026-06-11-redesign-dirac-design.md` no está implementado y no se usa):

- **Colores:** fondo `#ffffff`, superficies `#f7f7f7` y `#f0f0f0`, texto y acento `#0a0a0a`, apagado `#5a5a5a`, etiquetas `#6b6b6b`, tenue `#9a9a9a`, líneas `#e4e4e4`, azul `#1e3a8a`, verde "live" `#16a34a`. Hover del botón primario `#262626`.
- **Tipografía:** Space Grotesk (títulos, 300–700), Inter (cuerpo 16px, interlineado 1.6), Geist Mono (etiquetas y badges). H1 `clamp(56px,9vw,128px)`, tracking `-0.045em`; eyebrow 12px en mayúsculas con tracking `0.25em`; `<em>` en titulares en cursiva peso 400.
- **Forma:** contenedor `max-w-[1200px]`, secciones `px-5 py-20 md:px-12 md:py-28`, navbar de 72px, esquinas rectas (`rounded-none`), única sombra el hover de tarjeta (`0 12px 30px -12px rgba(0,0,0,0.15)` con `translateY(-2px)`).
- **Componentes a replicar:** Button (primary, secondary, box, ghost), Card, Badge mono con punto verde, SectionHeading con número, Navbar sticky con subrayado de 1px, Footer de 4 columnas, fondo de cuadrícula con máscara radial, animaciones `load-in`, marquee y `pulse-dot` (desactivadas con `prefers-reduced-motion`), framer-motion para aparición de secciones.
- **Ilustraciones:** se generan con el MCP de dibujos que indicó el dueño: **Icons8** (confirmado; `search_illustrations`, un solo estilo para toda la app, descarga en SVG/PNG). Se usan en estados vacíos, el hero y los pasos de "cómo funciona". Los iconos de interfaz son Octicons, sin emojis.

## Fases y criterios de aceptación

1. **Contrato.** Despliegue en Base Sepolia con tests en Foundry que cubran: crear/cerrar anuncio, compras parciales (30%, tope de 3, remanente), expiración permisionless, liberación con fee del 1%, disputa 2 de 3, rechazo de tokens no permitidos y de tokens con comisión.
2. **App.** Un usuario puede publicar un anuncio, otro puede tomarlo, pagar fuera de la cadena, y el vendedor liberar; también el camino de expiración y el de disputa. Login por firma funcionando. Sin API keys en el código cliente.
3. **Swap.** `/swap` obtiene cotizaciones reales de mainnet y los anuncios muestran la desviación frente al mercado.
4. **Mainnet.** Auditoría del contrato, límites de monto iniciales y despliegue en Base mainnet.

## Decisiones tomadas por mí (para que las revises)

- Solo anuncios de **venta** en la primera versión: el que deposita siempre es el vendedor, y "comprar" es tomar un anuncio. Los anuncios de compra requieren que el comprador deposite y se evalúan después.
- Un solo contrato para todos los anuncios en vez de uno por orden.
- El fee se descuenta del comprador, como funciona hoy, y está topado en 1% dentro del contrato.
- Disputas: se mantiene el voto 2 de 3 con un árbitro designado por el admin. Un árbitro único es un punto de confianza; queda para mejorar.
- Datos de pago fuera de la cadena, en base de datos accesible solo para las dos partes de la orden.
- COP como única moneda habilitada en la interfaz al inicio; el contrato guarda el código de moneda para sumar las demás.
- Precio de referencia en pesos: el token se valora en USD con Uniswap y se convierte a COP con una fuente de tipo de cambio por definir en la fase 3.

## Decisiones adicionales tras la revisión (mi criterio)

- **Disputas:** las puede abrir el comprador o el vendedor sobre una orden `PAGADA` (el vendedor, por ejemplo, si el comprador marca "pagado" sin haber pagado). La disputa afecta solo esa orden; el resto del anuncio sigue activo. Si pasan 7 días sin 2 votos, cualquiera puede ejecutar el desempate por defecto a favor del vendedor si el comprador nunca presentó pago, o devolver el monto al remanente del anuncio. El fee del 1% se cobra solo cuando el monto llega al comprador. `DisputeModule` se reescribe para identificar la orden por `(mercado, ordenId)` en lugar de por dirección de contrato.
- **Cancelaciones:** el comprador puede cancelar voluntariamente antes de marcar "pagado"; el vendedor no puede cancelar una orden abierta. Las órdenes canceladas o expiradas **no cuentan** para el tope de 3 compras, y el monto vuelve al remanente. Para que no se abuse bloqueando un anuncio con órdenes falsas, un comprador solo puede tener 1 orden abierta por anuncio.
- **Escala del precio:** `precio` en pesos con 6 decimales por unidad entera del token; los decimales del token se manejan en la interfaz.
- **Tokens en Base Sepolia:** MockUSDT existente, un segundo mock (WETH de prueba) y un mock con comisión en la transferencia solo para los tests.

## Respuestas del dueño del proyecto

- **Todo nuevo desde cero.** La app nueva reemplaza las pantallas actuales (`OrderBook`, `CreateOrder`, `OrderCard`, `MintUsdt` y la página única). Los contratos viejos quedan desplegados pero sin interfaz.
- **No hay API key de Uniswap.** Decisión mía: la fase 3 arranca leyendo cotizaciones directamente del contrato Quoter de Uniswap con viem sobre Base mainnet, que no necesita key. La Uniswap API (con Permit2 y ruteo) se suma cuando se consiga la key; el proxy del servidor ya está previsto para eso. Red de cotizaciones: Base mainnet.

## Queda para quien construya

Elección de la base de datos para los datos de pago, estilo visual (se mantiene el existente), cómo leer el historial de eventos sin escanear desde el bloque 0 (usar el bloque de despliegue como inicio o un indexador), estructura de carpetas y detalles de los tests.
