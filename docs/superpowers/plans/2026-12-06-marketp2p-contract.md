# MarketP2P (contrato) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Contrato `MarketP2P` (anuncios de venta, órdenes con compras parciales, fee 1%, disputas 2 de 3) desplegado en Base Sepolia, con tests en Foundry.

**Architecture:** Un solo contrato guarda anuncios y órdenes en storage. Un `DisputeModuleV2` nuevo registra disputas por `orderId` y, con 2 votos iguales, llama de vuelta a `MarketP2P.resolveDispute`. No hay agente centralizado: expirar una orden es permisionless.

**Tech Stack:** Solidity ^0.8.20, Foundry, OpenZeppelin (`AccessControl`, `ReentrancyGuard`, `SafeERC20`), repo `zynex-contracts`.

**Spec:** `/Users/jhonn/proyects/zynex/docs/superpowers/specs/2026-12-06-moni-style-p2p-design.md` (fase 1). Ejecutores leen spec y plan.

## Global Constraints

- `FEE_BPS = 100` (1%), constante; se descuenta del monto que recibe el comprador y va al `treasury`.
- Compra mínima = 30% del `total` del anuncio (`MIN_FILL_BPS = 3000`); máximo `MAX_FILLS = 3` compras; la tercera debe tomar todo el remanente.
- Ventana de pago del anuncio entre `10 minutes` y `48 hours`. Confirmación del vendedor: `CONFIRM_WINDOW = 4 hours`. Disputa sin resolver: `DISPUTE_TIMEOUT = 7 days`.
- Solo tokens en la lista permitida; se rechazan tokens con comisión en la transferencia (saldo antes/después). Sin ETH nativo.
- `precio` = pesos con 6 decimales por unidad entera del token. Código de moneda `bytes3` (`"COP"`).
- Solo anuncios de **venta**: el que deposita es el vendedor.
- Un comprador, máximo 1 orden abierta por anuncio. El maker no puede comprar su propio anuncio.
- Órdenes canceladas/expiradas no cuentan para `MAX_FILLS`; su monto vuelve al remanente.
- Sin agente: `expireOrder` lo llama cualquiera. Todo con `ReentrancyGuard`, `SafeERC20` y un evento por cambio de estado.
- Mensajes de revert y nombres en inglés en el código nuevo; commits en Conventional Commits.

## Review Focus

1. Remanente menor al 30% tras una compra parcial: debe poder comprarse completo, no quedar atrapado.
2. `release` llamado dos veces o por quien no es el maker: revierte, el fee no se cobra dos veces.
3. `markPaid` después de `payDeadline`: revierte (la orden solo puede expirar).
4. Anuncio cerrado con órdenes abiertas: al terminar esas órdenes el monto vuelve a la billetera del maker, no se pierde.
5. Montos diminutos (`amount * 100 / 10000 == 0`): el fee es 0 y no revierte; con tokens de 6 y de 18 decimales.

---

## File Structure (repo `zynex-contracts`)

- `src/MarketP2P.sol` — anuncios, órdenes, fee, hook de disputa.
- `src/DisputeModuleV2.sol` — registro y votos 2 de 3 por `orderId`.
- `src/mocks/MockWETH.sol`, `src/mocks/MockFeeToken.sol` — solo pruebas/testnet (18 decimales; el segundo cobra 1% en cada transferencia).
- `test/Base.t.sol` — `setUp` compartido; `test/MarketAds.t.sol`, `test/MarketOrders.t.sol`, `test/MarketSettle.t.sol`, `test/MarketDispute.t.sol`.
- `script/DeployMarket.s.sol`; `deployments/base-sepolia-market.json`.

Eventos de `MarketP2P` (todos con `indexed` en ids y direcciones): `AdCreated`, `AdClosed`, `OrderOpened`, `OrderPaid`, `OrderReleased`, `OrderCancelled`, `OrderExpired`, `DisputeOpened`, `DisputeResolved`.

### Task 1: Scaffold, mocks, lista de tokens y anuncios

**Files:**
- Create: `src/MarketP2P.sol`, `src/mocks/MockWETH.sol`, `src/mocks/MockFeeToken.sol`, `test/Base.t.sol`, `test/MarketAds.t.sol`
- Run first: clonar `https://github.com/DevJhonnTorres/zynex-contracts` en `/Users/jhonn/proyects/zynex-contracts`, `git checkout -b feat/market-p2p`, `forge --version` (si falta Foundry, parar y avisar), `forge build`.

**Interfaces:**
- Produces:
  - `enum OrderState { NONE, WAITING_PAYMENT, PAID, RELEASED, CANCELLED, EXPIRED, DISPUTED, RESOLVED }`
  - `struct Ad { address maker; address token; bool active; bytes3 fiat; uint32 paymentWindow; uint8 fills; bytes32 paymentMethod; uint256 total; uint256 minFill; uint256 remaining; uint256 price; }`
  - `struct Order { uint256 adId; address buyer; uint256 amount; OrderState state; uint64 payDeadline; uint64 confirmDeadline; uint64 disputeStart; }`
  - `constructor(address admin, address treasury, address disputeModule)`
  - `setTokenAllowed(address token, bool allowed)`, `setTreasury(address)`, `setDisputeModule(address)` — solo `DEFAULT_ADMIN_ROLE`.
  - `createAd(address token, uint256 total, bytes3 fiat, uint256 price, bytes32 paymentMethod, uint32 paymentWindow) returns (uint256 adId)`; ids desde 1.
  - `closeAd(uint256 adId)`; `getAd(uint256) view returns (Ad memory)`; `getOrder(uint256) view returns (Order memory)`.
- `Base.t.sol` expone: `admin, treasury, arbiter, maker, buyer, buyer2`, `usdt` (MockUSDT, 6 dec), `weth` (MockWETH, 18 dec), `market`, `dispute` (placeholder hasta Task 4: `address(0xD15)`), y `_createAd(uint256 total)` que crea un anuncio USDT (COP, precio `4000e6`, ventana 1 hora) como `maker`.

- [ ] **Step 1: Write failing tests in `test/MarketAds.t.sol`:** `test_createAd_locksTokensAndStoresAd` (saldo del market == total; `minFill == total*3000/10000`; `remaining == total`; `active`), `test_createAd_revertsIfTokenNotAllowed`, `test_createAd_revertsOnFeeOnTransferToken` (MockFeeToken permitido pero revierte con "fee-on-transfer token"), `test_createAd_revertsOnWindowBelow10MinOrAbove48h` (9 min y 48h+1s), `test_closeAd_returnsRemainingToMakerAndDeactivates`, `test_closeAd_onlyMaker`, `test_onlyAdminCanAllowToken`.
- [ ] **Step 2: Run** `forge test --match-path test/MarketAds.t.sol` → FAIL (compilación: contrato no existe).
- [ ] **Step 3: Implement** el contrato, los mocks y `Base.t.sol` con las firmas anteriores. `closeAd` envía `remaining` al maker y deja `remaining = 0`; las órdenes abiertas siguen reservadas.
- [ ] **Step 4: Run** `forge test --match-path test/MarketAds.t.sol` → todos PASS.
- [ ] **Step 5: Commit** `feat(market): add MarketP2P scaffold, token allowlist and ads`.

### Task 2: Abrir, cancelar y expirar órdenes

**Files:** Modify `src/MarketP2P.sol`; Test `test/MarketOrders.t.sol`.

**Interfaces:**
- Consumes: `Ad`, `Order`, `OrderState`, `createAd`, `_createAd` (Task 1).
- Produces: `openOrder(uint256 adId, uint256 amount) returns (uint256 orderId)` (ids desde 1), `cancelOrder(uint256 orderId)` (solo comprador, `WAITING_PAYMENT`), `expireOrder(uint256 orderId)` (cualquiera, `WAITING_PAYMENT` y `block.timestamp > payDeadline`). Helper interno `_returnToAd(Ad storage ad, uint256 amount)`: si `ad.active` suma a `remaining`; si no, transfiere al maker.

Reglas: `amount >= minFill` salvo que `amount == remaining`; con `ad.fills == 2` exige `amount == remaining`; `buyer != maker`; un comprador no puede tener otra orden abierta (no terminal) en el mismo anuncio; `openOrder` baja `remaining` y sube `fills`; cancelar/expirar baja `fills` y devuelve el monto.

- [ ] **Step 1: Write failing tests:** `test_openOrder_reservesAmountAndSetsDeadline`; `test_openOrder_revertsBelowMinFillUnlessRemainder`; `test_thirdFillMustTakeAllRemaining` (compras de 40%, 30% y luego intentar 20% de lo restante → revierte, tomar el 30% restante → pasa); `test_remainderBelow30PercentCanBeBought` (Review Focus 1); `test_openOrder_revertsForMakerAndForSecondOpenOrderSameBuyer`; `test_openOrder_revertsOnClosedAd`; `test_cancelOrder_returnsAmountAndFreesFillSlot`; `test_expireOrder_permissionlessAfterDeadline_revertsBefore`; `test_cancelledAndExpiredOrdersDoNotCountTowardMaxFills`.
- [ ] **Step 2: Run** `forge test --match-path test/MarketOrders.t.sol` → FAIL.
- [ ] **Step 3: Implement** las tres funciones y `_returnToAd` con las reglas anteriores.
- [ ] **Step 4: Run** el archivo de tests y `forge test` completo → PASS.
- [ ] **Step 5: Commit** `feat(market): add order opening, cancellation and permissionless expiry`.

### Task 3: Marcar pagado y liberar con fee del 1%

**Files:** Modify `src/MarketP2P.sol`; Test `test/MarketSettle.t.sol`.

**Interfaces:**
- Consumes: `openOrder`, `Order` (Task 2).
- Produces: `markPaid(uint256 orderId)` (comprador; `WAITING_PAYMENT`, `block.timestamp <= payDeadline`; fija `confirmDeadline = now + CONFIRM_WINDOW`; → `PAID`), `release(uint256 orderId)` (solo maker; `PAID` → `RELEASED`; `fee = amount * FEE_BPS / 10000`; comprador recibe `amount - fee`, `treasury` recibe `fee`).

- [ ] **Step 1: Write failing tests:** `test_release_paysBuyerNetAndTreasuryOnePercent` (ej. 1000 USDT: comprador 990, treasury 10); `test_release_revertsForNonMakerAndSecondCall` (Review Focus 2); `test_markPaid_revertsAfterPayDeadline` (Review Focus 3); `test_markPaid_onlyBuyer`; `test_release_dustAmountHasZeroFeeAndDoesNotRevert` (6 decimales y 18 decimales con WETH mock; Review Focus 5); `test_fullFlow_closedAdOpenOrderReturnsToMakerOnRelease` — cerrar anuncio con una orden abierta, liberar, verificar que el comprador cobra y que no queda saldo atrapado (Review Focus 4).
- [ ] **Step 2: Run** `forge test --match-path test/MarketSettle.t.sol` → FAIL.
- [ ] **Step 3: Implement** ambas funciones.
- [ ] **Step 4: Run** `forge test` completo → PASS.
- [ ] **Step 5: Commit** `feat(market): add markPaid and release with 1% fee`.

### Task 4: DisputeModuleV2 y disputas

**Files:** Create `src/DisputeModuleV2.sol`; Modify `src/MarketP2P.sol`, `test/Base.t.sol` (usar el módulo real); Test `test/MarketDispute.t.sol`.

**Interfaces:**
- Consumes: `Order`, `release` fee logic (Task 3).
- Produces en `DisputeModuleV2` (`AccessControl`, `ARBITER_ROLE`): `constructor(address admin, address arbiter)`, `setMarket(address market)` (solo admin, una sola vez), `register(uint256 orderId, address buyer, address seller)` (solo `market`), `vote(uint256 orderId, address winner)` (comprador, vendedor o árbitro; un voto por cuenta; con 2 votos iguales llama `IMarket(market).resolveDispute(orderId, winner)`), `getDispute(uint256) view returns (address buyer, address seller, uint8 buyerVotes, uint8 sellerVotes, bool resolved)`.
- Produces en `MarketP2P`: `openDispute(uint256 orderId)` (estado `PAID`; el maker en cualquier momento, el comprador solo si `block.timestamp > confirmDeadline`; → `DISPUTED`, guarda `disputeStart`, llama `register`), `resolveDispute(uint256 orderId, address winner)` (solo el módulo; comprador ganador → mismo pago con fee que `release` y `RESOLVED`; maker ganador → `_returnToAd`, sin fee, `fills--`, `RESOLVED`), `resolveStaleDispute(uint256 orderId)` (cualquiera, `DISPUTED` y `now >= disputeStart + DISPUTE_TIMEOUT`; mismo efecto que maker ganador).

- [ ] **Step 1: Write failing tests:** `test_openDispute_makerAnytimeWhilePaid`; `test_openDispute_buyerOnlyAfterConfirmDeadline`; `test_openDispute_revertsUnlessPaid`; `test_twoVotesForBuyer_releasesWithFee`; `test_twoVotesForMaker_returnsToAdWithoutFee_andFreesFillSlot`; `test_vote_revertsForOutsiderAndDoubleVote`; `test_dispute_isolatedToOneOrder_adStaysActive`; `test_resolveStaleDispute_revertsBefore7Days_returnsToMakerAfter`; `test_resolveDispute_onlyDisputeModule`; `test_setMarket_onlyOnce`.
- [ ] **Step 2: Run** `forge test --match-path test/MarketDispute.t.sol` → FAIL.
- [ ] **Step 3: Implement** el módulo y las tres funciones; extraer en `MarketP2P` un `_payBuyer(Order storage, Ad storage)` compartido por `release` y la resolución a favor del comprador.
- [ ] **Step 4: Run** `forge test` completo → PASS.
- [ ] **Step 5: Commit** `feat(market): add DisputeModuleV2 and dispute flow`.

### Task 5: Despliegue en Base Sepolia y ABI para la app

**Files:** Create `script/DeployMarket.s.sol`, `deployments/base-sepolia-market.json`, `abi/MarketP2P.json`, `abi/DisputeModuleV2.json`; Test: simulación local del script.

**Interfaces:**
- Produces: script `DeployMarket` que despliega `DisputeModuleV2`, `MarketP2P`, llama `setMarket`, permite MockUSDT y MockWETH, y escribe las direcciones; archivos `abi/*.json` (extraídos de `out/` con `forge inspect <Contrato> abi --json`) que la fase 2 consume.

- [ ] **Step 1: Write** el script y `test_deployScript_wiresModuleAndAllowsTokens` en un test que corre el script contra anvil/fork local y verifica `market.disputeModule()`, `dispute.market()` y tokens permitidos.
- [ ] **Step 2: Run** `forge test` → PASS; `forge script script/DeployMarket.s.sol` sin `--broadcast` → simulación sin errores.
- [ ] **Step 3: Pedir al dueño** que ejecute el despliegue real con su clave (`! forge script script/DeployMarket.s.sol --rpc-url base_sepolia --broadcast --private-key $KEY`); no usar claves en el repo. Guardar las direcciones en `deployments/base-sepolia-market.json`.
- [ ] **Step 4: Verify:** `cast call <market> "FEE_BPS()(uint256)" --rpc-url <base-sepolia>` devuelve `100`.
- [ ] **Step 5: Commit** `feat(market): add deploy script, deployment record and ABIs`.

---

Fases 2 (app), 3 (swap con Uniswap) y 4 (mainnet) tendrán cada una su plan una vez exista `abi/MarketP2P.json`.
