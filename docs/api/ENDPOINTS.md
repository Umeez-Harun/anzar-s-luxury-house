# ECom API — endpoint reference

Source: `docs/api/swagger.json` (OpenAPI 3.0.4, "ECom" v1.0), downloaded from the backend's
`/swagger/v1/swagger.json` after the backend fixes of 2026-12-10. TypeScript types for every request
and response are in `src/lib/api/types.ts`; one function per route is in `src/lib/api/endpoints.ts`.

## How the website calls the API

- **Base URL:** `API_BASE_URL` from `src/lib/config.ts` (env `VITE_API_BASE_URL`). It ends in `/api`,
  so the paths below are written without that prefix.
- **Every call** (`src/lib/api/client.ts`): `credentials: "include"`, `ngrok-skip-browser-warning: true`,
  `Accept: application/json`; JSON bodies send `Content-Type: application/json`.
- **POST, PUT, PATCH, DELETE** also send `X-Requested-With: fetch` (the API answers 403 without it).
- **Session:** HttpOnly cookies set by the API. `token`/`refreshToken` in `AuthResponse` bodies are ignored and
  never stored. After a reload the app calls `GET /Auth/me` (401 = signed out). On a 401 the client calls
  `POST /Auth/token-generate` with `{}` once and retries; if that fails the signed-in state is cleared and the
  user is sent to `/account` (or the `/admin` sign-in).
- **Guest ID:** the spec still shows `{guestID}` in cart, order and shipment paths; the backend reads the
  `guestID` cookie instead, so the app leaves it out of every URL (as shown below).
- **Errors:** `{ title, status, detail }` (a 400's `detail` is the service message), or an array of
  `{ code, description }` for identity errors. 429 = rate limited. Not-found currently comes back as 400.
- **Paging:** list endpoints take `page` starting at 1 and return `[]` past the end; the app reads until empty.
- **Calls only run in the browser** (React Query in components), never in SSR loaders or server functions.

## Enums

Responses send the NAME; request bodies send the NUMBER (delivery, discountType); query filters accept either.

| Enum | Values |
|---|---|
| OrderStatus | 0 Pending, 1 Processing, 2 Shipped, 3 Delivered, 4 Cancelled, 5 Returned, 6 Expired, 7 Failed |
| PaymentStatus | 0 Pending, 1 Processing, 2 Paid, 3 Failed, 4 Refunded |
| RefundStatus | 0 Requested, 1 Authorized, 2 Refunded |
| ShipmentStatus | 0 Pending, 1 Processing, 2 Shipped, 3 Delivered, 4 Returned, 5 Cancelled, 6 Failed |
| DeliveryMethod | 0 NotSet (refused), 1 PickUp, 2 Delivery |
| DiscountType | 0 Percentage, 1 Fixed, 2 FreeShipping |
| Country | 0 Kenya, 1 Tanzania, 2 Uganda, 3 Ethiopia |
| Roles | Customer, Admin |

## Endpoints

Auth is read from the documented responses: 403 → Admin, 401 → signed in, otherwise public.
"—" in the last column means the app does not call it (no screen needs it yet).

| Method | Path (after `/api`) | Auth | Parameters | Request body | Responses | Used by (app screen) |
|---|---|---|---|---|---|---|
| POST | `/addresses` | signed in | — | `AddressAddRequest` | 201 `AddressResponse`, 400 `ProblemDetails`, 401 `ProblemDetails` | — (no address book UI) |
| GET | `/addresses` | signed in | — | — | 200 `AddressResponse`[], 401 `ProblemDetails` | Checkout prefill — signed-in clients only |
| GET | `/addresses/{addressID}` | signed in | path `addressID`: `string(uuid)` | — | 200 `AddressResponse`, 401 `ProblemDetails`, 404 `ProblemDetails` | — |
| PUT | `/addresses/{addressID}` | signed in | path `addressID`: `string(uuid)` | `AddressUpdateRequest` | 200 `AddressResponse`, 400 `ProblemDetails`, 401 `ProblemDetails` | — |
| DELETE | `/addresses/{addressID}` | signed in | path `addressID`: `string(uuid)` | — | 204, 400 `ProblemDetails`, 401 `ProblemDetails` | — |
| POST | `/Auth/sign-up` | public | — | `UserAddRequest` | 204, 400 `ProblemDetails` | /account → Create account (role "Customer") |
| POST | `/Auth/sign-in` | public | — | `SignInRequest` | 200 `AuthResponse`, 400 `ProblemDetails` | /account → Sign in; /admin → Owner sign in |
| POST | `/Auth/sign-out` | public | — | — | 200 | /account → Sign out; /admin → Lock atelier |
| GET | `/Auth/me` | signed in | — | — | 200 `MeResponse`, 401 `ProblemDetails` | Every page after a reload (header name, /account, /admin gate) |
| POST | `/Auth/role/create/{role}` | Admin | path `role`: `string` | — | 200, 400 `IdentityError`[], 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| POST | `/Auth/password-forgot` | public | — | `string` | 200, 400 `ProblemDetails` | — |
| POST | `/Auth/password-reset` | public | — | `PasswordResetRequest` | 200, 400 `IdentityError`[] | — |
| POST | `/Auth/password-change` | signed in | — | `PasswordChangeRequest` | 200, 400 `IdentityError`[], 401 `ProblemDetails` | — |
| POST | `/Auth/token-generate` | signed in | — | `TokenRequest` | 200 `AuthResponse`, 401 `ProblemDetails` | API client: once after a 401, body {} |
| POST | `/Auth/account-deactivate/{userID}` | Admin | path `userID`: `string(uuid)` | — | 200 `IdentityResult`, 400 `IdentityError`[], 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| POST | `/Auth/account-reactivate/{userID}` | Admin | path `userID`: `string(uuid)` | — | 200 `IdentityResult`, 400 `IdentityError`[], 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| POST | `/Auth/email-confirm-request` | public | — | `string` | 200, 400 `ProblemDetails` | — |
| POST | `/Auth/email-confirm` | public | — | `ConfirmEmailRequest` | 200, 400 `IdentityError`[] | — |
| POST | `/cart/{variantID}` | guest cookie or signed in | path `variantID`: `string(uuid)`<br>query `quantity`: `integer(int32)`? | — | 200 `CartResponse`, 400 `ProblemDetails` | Collection → Add to Bag / Buy Now; Bag → Undo |
| DELETE | `/cart/items/{itemID}` | guest cookie or signed in | path `itemID`: `string(uuid)` | — | 200 `CartResponse`, 400 `ProblemDetails`, 404 `ProblemDetails` | Bag → remove line, − to zero |
| GET | `/cart` | guest cookie or signed in | — | — | 200 `CartResponse`, 400 `ProblemDetails`, 404 `ProblemDetails` | Header bag count, Bag sheet |
| DELETE | `/cart` | guest cookie or signed in | — | — | 200 `CartResponse`, 400 `ProblemDetails`, 404 `ProblemDetails` | — |
| PATCH | `/cart/{itemID}` | guest cookie or signed in | path `itemID`: `string(uuid)`<br>query `quantity`: `integer(int32)`? | — | 200 `CartResponse`, 400 `ProblemDetails`, 404 `ProblemDetails` | Bag → + / − |
| POST | `/Categories` | Admin | — | `CategoryAddRequest` | 201 `CategoryResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Collections → Add |
| GET | `/Categories` | public | — | — | 200 `CategoryResponse`[] | Home grid, header nav, collection page, admin |
| GET | `/Categories/deleted` | Admin | — | — | 200 `CategoryResponse`[], 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| GET | `/Categories/{categoryID}` | public | path `categoryID`: `string(uuid)` | — | 200 `CategoryResponse`, 404 `ProblemDetails` | — |
| PUT | `/Categories/{categoryID}` | Admin | path `categoryID`: `string(uuid)` | `CategoryUpdateRequest` | 200 `CategoryResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| DELETE | `/Categories/{categoryID}` | Admin | path `categoryID`: `string(uuid)` | — | 204, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Collections → Remove |
| PATCH | `/Categories/{categoryID}/restore` | Admin | path `categoryID`: `string(uuid)` | — | 200 `CategoryResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| POST | `/coupons` | Admin | — | `CouponAddRequest` | 201 `CouponResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Offers & codes → Create |
| GET | `/coupons` | public | query `page`: `integer(int32)`? | — | 200 `CouponResponse`[] | /admin → Offers & codes list |
| GET | `/coupons/deleted` | Admin | query `page`: `integer(int32)`? | — | 200 `CouponResponse`[], 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| GET | `/coupons/search` | public | query `search`: `string`?<br>query `isActive`: `boolean`?<br>query `isExpired`: `boolean`?<br>query `page`: `integer(int32)`? | — | 200 `CouponResponse`[] | Bag → A private offer → Apply |
| GET | `/coupons/{couponID}` | public | path `couponID`: `string(uuid)` | — | 200 `CouponResponse`, 404 `ProblemDetails` | — |
| PUT | `/coupons/{couponID}` | Admin | path `couponID`: `string(uuid)` | `CouponUpdateRequest` | 200 `CouponResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| DELETE | `/coupons/{couponID}` | Admin | path `couponID`: `string(uuid)` | — | 204, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| PATCH | `/coupons/{couponID}/deactivate` | Admin | path `couponID`: `string(uuid)` | — | 200 `CouponResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Offers → Pause |
| PATCH | `/coupons/{couponID}/reactivate` | Admin | path `couponID`: `string(uuid)` | — | 200 `CouponResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Offers → Activate |
| PATCH | `/coupons/{couponID}/restore` | Admin | path `couponID`: `string(uuid)` | — | 200 `CouponResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| POST | `/images` | Admin | — | multipart: productID, image (file), isPrimary | 200 `ImageResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Product flow → 3 · Images |
| DELETE | `/images/{imageID}` | Admin | path `imageID`: `string(uuid)` | — | 204, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Product flow → 3 · Images → Remove |
| POST | `/orders` | guest cookie or signed in | — | `OrderAddRequest` | 200 `OrderResponse`, 400 `ProblemDetails` | Checkout → Place order (then redirect to paymentUrl) |
| GET | `/orders/{orderID}` | Admin | path `orderID`: `string(uuid)` | — | 200 `OrderResponse`, 401 `ProblemDetails`, 403 `ProblemDetails`, 404 `ProblemDetails` | — |
| GET | `/orders/mine/{orderID}` | guest cookie or signed in | path `orderID`: `string(uuid)` | — | 200 `OrderResponse`, 400 `ProblemDetails`, 404 `ProblemDetails` | — |
| GET | `/orders/myorders` | guest cookie or signed in | query `page`: `integer(int32)`?<br>query `status`: `OrderStatus`? | — | 200 `OrderResponse`[], 400 `ProblemDetails` | /account → Your orders |
| GET | `/orders` | Admin | query `page`: `integer(int32)`?<br>query `status`: `OrderStatus`? | — | 200 `OrderResponse`[], 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Overview, Orders, Customers, nav badge |
| POST | `/orders/cancel/{orderID}` | guest cookie or signed in | path `orderID`: `string(uuid)` | — | 200 `OrderResponse`, 400 `ProblemDetails`, 404 `ProblemDetails` | — |
| PATCH | `/orders/status/{orderID}` | Admin | path `orderID`: `string(uuid)` | — | 200 `OrderResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Orders → Mark shipped / delivered |
| PATCH | `/orders/failed/{orderID}` | Admin | path `orderID`: `string(uuid)` | — | 200 `OrderResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Orders → Mark failed |
| GET | `/orders/email/{email}` | Admin | path `email`: `string`<br>query `page`: `integer(int32)`? | — | 200 `OrderResponse`[], 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| GET | `/payments` | Admin | query `page`: `integer(int32)`? | — | 200 `PaymentResponse`[], 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| GET | `/payments/refunds` | Admin | query `page`: `integer(int32)`?<br>query `status`: `RefundStatus`? | — | 200 `PaymentResponse`[], 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Refunds (one call per RefundStatus) |
| GET | `/payments/{paymentID}` | Admin | path `paymentID`: `string(uuid)` | — | 200 `PaymentResponse`, 401 `ProblemDetails`, 403 `ProblemDetails`, 404 `ProblemDetails` | — |
| POST | `/payments/refund/{paymentID}` | Admin | path `paymentID`: `string(uuid)` | — | 200 `PaymentResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Refunds → Authorize refund |
| GET | `/payments/order/{orderID}` | Admin | path `orderID`: `string(uuid)` | — | 200 `PaymentResponse`[], 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| GET | `/payments/payment/verify/{paymentID}` | public | path `paymentID`: `string` | — | 200 `PaystackVerifyResponse`, 400 `ProblemDetails` | — |
| POST | `/payments/payment/verify` | webhook | — | — | 200 `PaymentResponse`, 400 `ProblemDetails`, 401 `ProblemDetails` | — (Paystack webhook) |
| POST | `/payments/refund/verify` | webhook | — | — | 200 `PaymentResponse`, 400 `ProblemDetails`, 401 `ProblemDetails` | — (Paystack webhook) |
| POST | `/products` | Admin | — | `ProductAddRequest` | 201 `ProductResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Product flow → 1 · Details (new) |
| GET | `/products/category/{categoryID}` | public | query `page`: `integer(int32)`?<br>path `categoryID`: `string(uuid)`<br>query `SearchTerm`: `string`?<br>query `PriceDescending`: `boolean`? | — | 200 `ProductResponse`[], 400 `ProblemDetails` | Collection page, home counts, admin products |
| GET | `/products/deleted` | Admin | query `page`: `integer(int32)`? | — | 200 `ProductResponse`[], 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Products (archived rows) |
| GET | `/products/{productID}` | public | path `productID`: `string(uuid)` | — | 200 `ProductResponse`, 404 `ProblemDetails` | /admin → Product flow; Bag line details |
| PUT | `/products/{productID}` | Admin | path `productID`: `string(uuid)` | `ProductUpdateRequest` | 200 `ProductResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Product flow → 1 · Details (edit) |
| DELETE | `/products/{productID}` | Admin | path `productID`: `string(uuid)` | — | 204, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Product flow → Archive this product |
| PATCH | `/products/{productID}/restore` | Admin | path `productID`: `string(uuid)` | — | 200 `ProductResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Products → Restore |
| PUT | `/products/{productID}/offer/setup` | Admin | path `productID`: `string(uuid)` | `ProductOfferRequest` | 200 `ProductResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Product flow → Sale price + offer dates |
| PATCH | `/products/{productID}/offer/remove` | Admin | path `productID`: `string(uuid)` | — | 200 `ProductResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Product flow → clear sale price |
| POST | `/settings` | Admin | — | `StoreAddRequest` | 200 `StoreResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Store settings (only before the store exists) |
| GET | `/settings` | public | — | — | 200 `StoreResponse`, 400 `ProblemDetails` | Checkout (pickup, shipping tiers), footer contact, /admin → Store settings |
| PUT | `/settings` | Admin | — | `ShippingChargesUpdateRequest` | 200 `StoreResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Store settings (shipping charges) |
| GET | `/shipments/{shipmentID}` | Admin | path `shipmentID`: `string(uuid)` | — | 200 `ShipmentResponse`, 401 `ProblemDetails`, 403 `ProblemDetails`, 404 `ProblemDetails` | — |
| PATCH | `/shipments/{shipmentID}` | Admin | path `shipmentID`: `string(uuid)` | — | 200 `ShipmentResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | — |
| GET | `/shipments/tracking/{trackingNo}` | public | path `trackingNo`: `string` | — | 200 `ShipmentResponse`, 404 `ProblemDetails` | — |
| GET | `/shipments/order/{orderID}` | guest cookie or signed in | path `orderID`: `string(uuid)` | — | 200 `ShipmentResponse`, 400 `ProblemDetails`, 404 `ProblemDetails` | — |
| POST | `/variants` | Admin | — | `VariantAddRequest` | 201 `VariantResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Product flow → 2 · Variants → Add |
| GET | `/variants/{variantID}` | public | path `variantID`: `string(uuid)` | — | 200 `VariantResponse`, 404 `ProblemDetails` | Bag line (variant → product) |
| PUT | `/variants/{variantID}` | Admin | path `variantID`: `string(uuid)` | `VariantUpdateRequest` | 200 `VariantResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Product flow → 2 · Variants → Edit |
| DELETE | `/variants/{variantID}` | Admin | path `variantID`: `string(uuid)` | — | 204, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Product flow → 2 · Variants → Remove |
| PATCH | `/variants/{variantID}` | Admin | path `variantID`: `string(uuid)` | — | 200 `VariantResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | — (purpose not documented) |
| POST | `/variants/{variantID}/restock` | Admin | path `variantID`: `string(uuid)`<br>query `quantity`: `integer(int32)`? | — | 200 `VariantResponse`, 400 `ProblemDetails`, 401 `ProblemDetails`, 403 `ProblemDetails` | /admin → Product flow → 2 · Variants → Restock |
