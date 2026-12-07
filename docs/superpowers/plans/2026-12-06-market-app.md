# Zynex P2P App (fase 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar la app actual por un mercado P2P estilo Moni sobre el contrato `MarketP2P` (Base Sepolia), con el diseño de zynexlabs.tech.

**Architecture:** Next.js App Router; lectura de anuncios y órdenes desde eventos del contrato con viem + React Query; escritura con wagmi; lógica pura (formato, estados, acciones disponibles) en `lib/` con tests; páginas delgadas. Los datos de pago salen de la cadena y viven en una API con login por firma (Task 8).

**Tech Stack:** Next 16.2.6, React 19.2.4, wagmi 2.19.5, viem 2.51.3, RainbowKit 2.2.11, TanStack Query 5, Tailwind 4, Vitest.

**Spec:** `/Users/jhonn/proyects/zynex/docs/superpowers/specs/2026-12-06-moni-style-p2p-design.md` (secciones Pantallas, Diseño visual, Backend mínimo). Contrato: `/Users/jhonn/proyects/zynex-contracts` rama `feat/market-p2p` (ABIs en `abi/`).

## Global Constraints

- **Antes de escribir código de Next, leer la guía relevante en `node_modules/next/dist/docs/`** (`AGENTS.md`: esta versión tiene cambios que rompen APIs conocidas).
- Todo es nuevo: se borran `components/exchange/*`, `MintUsdt`, la página única actual y la API key de Alchemy hardcodeada.
- Red única Base Sepolia (chainId 84532). RPC por defecto `https://sepolia.base.org`, sobrescribible con `NEXT_PUBLIC_BASE_SEPOLIA_RPC`. Sin claves en el cliente.
- Direcciones por entorno: `NEXT_PUBLIC_MARKET_ADDRESS`, `NEXT_PUBLIC_DISPUTE_ADDRESS`, `NEXT_PUBLIC_MARKET_DEPLOY_BLOCK` (se llenan tras el despliegue que hace el dueño). Sin ellas la app muestra un aviso, no falla.
- ABIs copiadas de `zynex-contracts/abi/MarketP2P.json` y `DisputeModuleV2.json` a `lib/abi/`.
- Interfaz en español, solo COP. Precio = pesos con 6 decimales por unidad entera del token. Fee 1% (`FEE_BPS = 100`). Compra mínima 30%, máximo 3 compras, ventana de pago 10 min a 48 h, confirmación del vendedor 4 h, disputa vencida a los 7 días.
- Diseño de zynexlabs.tech (spec, "Diseño visual"): fondo `#ffffff`, texto `#0a0a0a`, líneas `#e4e4e4`, azul `#1e3a8a`, verde `#16a34a`; Space Grotesk, Inter, Geist Mono; esquinas rectas; contenedor `max-w-[1200px]`.
- Iconos de interfaz con Octicons, sin emojis. Ilustraciones solo de Icons8, un único estilo.
- Commits en Conventional Commits; rama `feat/market-app`.

## Review Focus

1. Sin direcciones configuradas: la app no se cae, muestra aviso de configuración.
2. Wallet en otra red: botones de escritura deshabilitados con aviso "Cambia a Base Sepolia".
3. Anuncio con `remaining == 0` o inactivo: no aparece en `/comprar` (el contrato no lo desactiva al venderse del todo).
4. Compra parcial: el formulario valida mínimo 30 %, que la tercera compra tome todo el remanente y que el monto no pase de `remaining`.
5. Cuenta regresiva vencida: se ofrece "Expirar orden" (cualquiera) y se oculta "Ya pagué".

---

### Task 1: Base del proyecto, configuración y lógica pura

**Files:**
- Delete: `components/exchange/*`, `app/page.tsx` contenido actual (se reescribe en Task 10), cualquier uso de la key de Alchemy
- Create: `lib/abi/MarketP2P.json`, `lib/abi/DisputeModuleV2.json`, `lib/config.ts`, `lib/market.ts`, `vitest.config.ts`, `lib/market.test.ts`
- Modify: `package.json` (vitest, `test` script), `lib/wagmi.ts`, `lib/contracts.ts` (reemplazar)

**Interfaces:**
- Produces en `lib/config.ts`: `CHAIN = baseSepolia`, `RPC_URL: string`, `MARKET_ADDRESS`, `DISPUTE_ADDRESS`, `DEPLOY_BLOCK: bigint` (leídas del entorno), `isConfigured(): boolean`.
- Produces en `lib/market.ts`:
  - `type OrderStateName = 'NONE'|'WAITING_PAYMENT'|'PAID'|'RELEASED'|'CANCELLED'|'EXPIRED'|'DISPUTED'|'RESOLVED'` y `orderStateName(n: number): OrderStateName`
  - `calcFee(amount: bigint): { fee: bigint; net: bigint }` (`fee = amount*100n/10000n`)
  - `formatCop(priceE6: bigint, amount: bigint, tokenDecimals: number): string` (total en COP con separador de miles)
  - `minFill(total: bigint): bigint` (`total*3000n/10000n`)
  - `validateFill(ad: {remaining: bigint; minFill: bigint; fills: number}, amount: bigint): string | null` (mensaje de error en español o null)
  - `availableActions(order, ad, account, nowSec): ('markPaid'|'cancel'|'expire'|'release'|'openDispute'|'vote')[]`

- [ ] **Step 1: Write failing tests in `lib/market.test.ts`:** `calcFee(1000e6) -> {fee: 10e6, net: 990e6}`; `calcFee(99n) -> fee 0n`; `minFill(1000e6) == 300e6`; `validateFill`: monto 0 → error; menor al mínimo con `remaining > minFill` → error; monto igual al mínimo → null; monto menor al mínimo pero igual a `remaining` → null; con `fills == 2` y monto distinto de `remaining` → error; monto mayor a `remaining` → error; `availableActions`: comprador en WAITING_PAYMENT antes del límite → `markPaid`, `cancel`; después del límite → `expire` y no `markPaid` (Review Focus 5); vendedor en PAID → `release`, `openDispute`; comprador en PAID antes de `confirmDeadline` → vacío; después → `openDispute`.
- [ ] **Step 2: Run** `npx vitest run lib/market.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3: Implement** `lib/config.ts` y `lib/market.ts` con las firmas anteriores; copiar las ABIs; apuntar `lib/wagmi.ts` al RPC público (`http(RPC_URL)`, sin key, `ssr: true`); borrar los archivos viejos listados.
- [ ] **Step 4: Run** `npx vitest run` → PASS y `npx next build` → sin errores.
- [ ] **Step 5: Commit** `feat(app): replace old exchange with market config and pure logic`.

### Task 2: Sistema de diseño y shell

**Files:**
- Create: `components/ui/Button.tsx`, `Card.tsx`, `Badge.tsx`, `SectionHeading.tsx`, `Navbar.tsx` (reemplaza), `Footer.tsx` (reemplaza), `lib/format.ts`
- Modify: `app/globals.css` (tokens, cuadrícula, `load-in`, `pulse-dot`, reduced motion), `app/layout.tsx` (fuentes, shell, metadata en español)

**Interfaces:**
- Produces: `Button({variant: 'primary'|'secondary'|'box'|'ghost', size?: 'md'|'lg', ...})`, `Card({highlight?: boolean})`, `Badge({tone?: 'live'|'neutral'})`, `SectionHeading({eyebrow: string; number?: string; title: ReactNode})`; Navbar con enlaces `/comprar`, `/vender`, `/mis-ads`, `/ordenes` y el `ConnectButton` de RainbowKit.

- [ ] **Step 1: Write failing test** `components/ui/ui.test.tsx` (Vitest + Testing Library): `Button` primary renderiza fondo ink; `Badge tone="live"` renderiza el punto verde; `SectionHeading` muestra el número y el eyebrow.
- [ ] **Step 2: Run** el test → FAIL.
- [ ] **Step 3: Implement** los componentes con los tokens del spec (valores exactos del Global Constraints y de "Diseño visual").
- [ ] **Step 4: Run** `npx vitest run` y `npx next build` → PASS.
- [ ] **Step 5: Commit** `feat(app): add zynexlabs design system and layout shell`.

### Task 3: Capa de lectura de la cadena

**Files:** Create `lib/reads.ts`, `lib/reads.test.ts`, `hooks/useAds.ts`, `hooks/useOrders.ts`.

**Interfaces:**
- Consumes: `lib/config.ts`, `lib/market.ts`, ABI.
- Produces: `fetchAds(client): Promise<AdView[]>` (anuncios con `remaining > 0` y `active`, leyendo `AdCreated` desde `DEPLOY_BLOCK` en tramos de 10 000 bloques y consultando `getAd` por id), `fetchOrdersFor(client, account): Promise<OrderView[]>` (órdenes donde la cuenta es comprador o maker del anuncio), `fetchOrder(client, id)`. Hooks `useAds()`, `useMyAds(account)`, `useOrders(account)`, `useOrder(id)` con React Query y refresco cada 15 s.

- [ ] **Step 1: Write failing tests** con un cliente falso: `fetchAds` descarta anuncios con `remaining == 0` y los inactivos (Review Focus 3); recorre el rango en tramos de 10 000 bloques; devuelve lista vacía sin direcciones configuradas (Review Focus 1).
- [ ] **Step 2: Run** `npx vitest run lib/reads.test.ts` → FAIL.
- [ ] **Step 3: Implement** `lib/reads.ts` y los hooks.
- [ ] **Step 4: Run** `npx vitest run` → PASS.
- [ ] **Step 5: Commit** `feat(app): add on-chain read layer for ads and orders`.

### Task 4: `/comprar` y apertura de orden

**Files:** Create `app/comprar/page.tsx`, `components/market/AdCard.tsx`, `components/market/OpenOrderForm.tsx`, `hooks/useMarketWrite.ts`.

**Interfaces:**
- Produces: `useMarketWrite()` con `openOrder(adId, amount)`, `createAd(...)`, `closeAd(id)`, `markPaid(id)`, `release(id)`, `cancelOrder(id)`, `expireOrder(id)`, `openDispute(id)` y `approve(token, amount)`; cada una verifica la red (Review Focus 2) y espera el recibo.

- [ ] **Step 1: Write failing test** `components/market/OpenOrderForm.test.tsx`: monto bajo el mínimo muestra el error de `validateFill`; tercera compra con monto distinto del remanente muestra error; monto válido habilita el botón; red equivocada deshabilita el botón con el aviso (Review Focus 2, 4).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** la lista con filtros (token, rango de precio), `AdCard` con precio en COP y desviación (vacía hasta la fase 3), formulario y `useMarketWrite`.
- [ ] **Step 4: Run** `npx vitest run` y `npx next build` → PASS.
- [ ] **Step 5: Commit** `feat(app): add buy page and order opening`.

### Task 5: `/vender` y `/mis-ads`

**Files:** Create `app/vender/page.tsx`, `app/mis-ads/page.tsx`, `components/market/CreateAdForm.tsx`.

- [ ] **Step 1: Write failing test:** `CreateAdForm` exige token permitido, cantidad > 0, precio > 0, ventana entre 10 min y 48 h; muestra el paso "Aprobar" antes de "Publicar" cuando el allowance es menor que la cantidad.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** el formulario (approve + `createAd`), la lista de mis anuncios con "Cerrar anuncio" (`closeAd`) y el aviso de que lo reservado por órdenes abiertas no se libera hasta que terminen.
- [ ] **Step 4: Run** `npx vitest run` y `npx next build` → PASS.
- [ ] **Step 5: Commit** `feat(app): add sell and my-ads pages`.

### Task 6: `/ordenes` y detalle de orden

**Files:** Create `app/ordenes/page.tsx`, `app/ordenes/[id]/page.tsx`, `components/market/OrderActions.tsx`, `components/market/Countdown.tsx`.

- [ ] **Step 1: Write failing test** `OrderActions.test.tsx`: renderiza solo los botones que devuelve `availableActions`; con la cuenta regresiva vencida muestra "Expirar orden" y no "Ya pagué" (Review Focus 5); el vendedor en PAID ve "Liberar" y "Abrir disputa".
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** lista y detalle con estado, monto neto y fee, cuenta regresiva y acciones (`markPaid`, `release`, `cancelOrder`, `expireOrder`, `openDispute`).
- [ ] **Step 4: Run** `npx vitest run` y `npx next build` → PASS.
- [ ] **Step 5: Commit** `feat(app): add orders list and order detail flow`.

### Task 7: Disputas

**Files:** Create `app/disputas/page.tsx`, `components/market/VotePanel.tsx`.

- [ ] **Step 1: Write failing test:** `VotePanel` muestra votos actuales, deja votar por comprador o vendedor solo a las partes y a una cuenta con rol de árbitro (lectura `hasRole`), y oculta el panel si la cuenta ya votó (`hasVoted`).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** el panel y la lista de órdenes en disputa, con el botón "Resolver por plazo vencido" (`resolveStaleDispute`) habilitado a los 7 días.
- [ ] **Step 4: Run** `npx vitest run` y `npx next build` → PASS.
- [ ] **Step 5: Commit** `feat(app): add disputes view and voting`.

### Task 8: Login por firma y datos de pago

**Files:** Create `app/api/auth/nonce/route.ts`, `app/api/auth/verify/route.ts`, `app/api/payment-details/route.ts`, `lib/session.ts`, `lib/db.ts`, tests de las rutas.

**Interfaces:**
- Produces: SIWE (nonce, verificación con viem `verifyMessage`, cookie de sesión firmada); `GET/PUT /api/payment-details` donde el vendedor guarda `{metodo, titular, numero}` y `GET /api/payment-details?orderId=` solo responde al comprador o al maker de una orden abierta (verificado contra la cadena). Almacenamiento en Supabase; sin variables de entorno usa un almacén en memoria solo para desarrollo.

- [ ] **Step 1: Write failing tests:** nonce no reutilizable; firma inválida → 401; sin sesión → 401; una cuenta ajena a la orden → 403; maker y comprador → 200 (cadena simulada).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** las rutas y `lib/db.ts` con interfaz `PaymentStore { get; put }` (Supabase y memoria).
- [ ] **Step 4: Run** `npx vitest run` y `npx next build` → PASS.
- [ ] **Step 5: Commit** `feat(app): add wallet-signature login and payment details API`.

### Task 9: Ilustraciones Icons8 y landing

**Files:** Create `public/illustrations/*.svg`, `app/page.tsx` (landing), `components/home/*`.

- [ ] **Step 1:** Con el MCP de Icons8 (`list_illustrations_styles`, luego `search_illustrations`), elegir UN estilo y descargar en SVG las ilustraciones de: hero, "publica", "negocia", "recibe", estado vacío de anuncios y de órdenes; guardar en `public/illustrations/`.
- [ ] **Step 2: Write failing test:** la landing renderiza el hero, los 3 pasos de "cómo funciona" y los enlaces a `/comprar` y `/vender`.
- [ ] **Step 3: Implement** la landing con las secciones numeradas del diseño y los estados vacíos de `/comprar` y `/ordenes` con su ilustración.
- [ ] **Step 4: Run** `npx vitest run` y `npx next build` → PASS.
- [ ] **Step 5: Commit** `feat(app): add landing and Icons8 illustrations`.

---

Después de la fase 2: plan de la fase 3 (`/swap` con Uniswap) y de la fase 4 (mainnet).
