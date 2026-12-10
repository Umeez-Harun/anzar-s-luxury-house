# ECom API — endpoint reference

Source: `docs/api/swagger.json` (OpenAPI 3.0.4, "ECom" v1.0), downloaded 2026-12-10 from the backend's `/swagger/v1/swagger.json`.
All paths are relative to the server root. The app's `API_BASE_URL` already ends in `/api`, so the client uses the part after `/api`.
Every request sends `ngrok-skip-browser-warning: true`.

## How to read this

- **Auth.** The spec declares **no security schemes** and no per-endpoint security. The Auth column is inferred:
  "verified" means it was checked with an anonymous `curl` (protected endpoints answer `401` with `WWW-Authenticate: Bearer`);
  "assumed" means it is a guess from the endpoint's purpose.
- **Response schemas.** The spec declares **no response bodies** for any endpoint (every response is `200` with no content).
  The shapes under "Observed responses" were read from live anonymous `GET` calls; everything else is unknown until called.
- **Enums** are integers with no names in the spec.

## Request schemas (from the spec, field-for-field)

`?` = nullable/optional. All objects are closed (`additionalProperties: false`).

| Schema | Fields |
|---|---|
| `SignInRequest` | email `string(email)`, password `string` — both required |
| `UserAddRequest` | firstName, lastName, email `email`, role, password, confirmPassword — all required `string` |
| `PasswordChangeRequest` | oldPassword, newPassword — required |
| `PasswordResetRequest` | email, token — required; newPassword? |
| `ConfirmEmailRequest` | email, token — required |
| `TokenRequest` | token?, refreshToken? |
| `AddressAddRequest` | fullName (≤100), phoneNo (≤16, `^\+\d{9,15}$`), street (≤200), city (≤50), country (≤50) required; postalCode? (≤50) |
| `AddressUpdateRequest` | same fields as above, all optional/nullable |
| `CategoryAddRequest` | name, description — required, min length 1 |
| `CategoryUpdateRequest` | name?, description? |
| `CouponAddRequest` | discountType `DiscountType`, expiry `date`, minOrderAmount, discountValue, maxDiscountAmount (`double`, 0…2147483647) — all required. **No `code` field.** |
| `CouponUpdateRequest` | discountType? (**`string`**, not the enum), expiry? `date`, minOrderAmount?, discountValue?, maxDiscountAmount? |
| `CouponSearchRequest` | search?, isActive `bool`, isExpired `bool` |
| `ProductAddRequest` | name, description (min 1), unitPrice, wholeSalePrice (`double` ≥ 0.01), categoryID `uuid` — all required |
| `ProductUpdateRequest` | same, all optional |
| `ProductSearchRequest` | searchTerm?, priceDescending `bool` |
| `ProductOfferRequest` | salePrice (≥ 0.01), offerStart `date`, offerEnd `date` — required |
| `VariantAddRequest` | productID `uuid`, size (≤**3**), color (≤30), stock `int32` (0…10000) — required |
| `VariantUpdateRequest` | size? (≤**5**), color? (≤30) |
| `OrderAddRequest` | delivery `DeliveryMethod` required; coupon?, guestEmail?, addressID? `uuid`, address `AddressAddRequest` |
| `StoreAddRequest` | storeName (≤100), email (≤256), phoneNo (≤16), shippingWithinCity, shippingWithinCountry, shippingOutsideCountry `double` required; country?, city? |
| `ShippingChargesUpdateRequest` | shippingWithinCity?, shippingWithinCountry?, shippingOutsideCountry? |
| image upload (`multipart/form-data`) | productID `uuid`, image `binary`, isPrimary `bool` — all required |

Enums: `DeliveryMethod` 0,1,2 · `DiscountType` 0,1,2 · `OrderStatus` 0–7 · `RefundStatus` 0,1,2 (names not in the spec).

## Observed responses (live, anonymous)

- `GET /api/Categories` → `[{ id, name, description, imageUrl, createdAt, updatedAt, deletedAt, createdBy, updatedBy, deletedBy, isDeleted }]`
- `GET /api/settings` → `{ id, storeName, email, phoneNo, country, city, shippingWithinCity, shippingWithinCountry, shippingOutsideCountry, updatedAt, updatedBy, user }`
- `GET /api/products/category/{id}?page=1` with body `{}` → `[{ id, name, description, unitPrice, wholeSalePrice, salePrice, offerStart, offerEnd, categoryID, variants: [], images: [] }]` (item shapes of `variants`/`images` not seen: both empty)
- `GET /api/products/category/{id}` **without** a body → `415 Unsupported Media Type`
- `GET /api/cart/{unknown id}` → `404` `application/problem+json` `{ type, title, status, traceId }`
- `GET /api/orders`, `GET /api/payments/refunds` anonymous → `401`, empty body, `WWW-Authenticate: Bearer`
- Responses carry **no `Access-Control-Allow-*` headers**, and `OPTIONS` preflight returns `405 Method Not Allowed`.

## Endpoints

| Method | Path | Auth | Parameters | Request body | Responses (spec) | Used by (app screen) |
|---|---|---|---|---|---|---|
| POST | `/api/addresses` | signed-in user | — | `AddressAddRequest` (application/json) | 200 (no schema) | Checkout (signed-in: save a new address) — no dedicated address UI yet |
| GET | `/api/addresses` | signed-in user | — | — | 200 (no schema) | Checkout prefill (signed-in only, requirement 9) |
| GET | `/api/addresses/{addressID}` | signed-in user | path `addressID`: `string(uuid)` | — | 200 (no schema) | — (no UI) |
| PUT | `/api/addresses/{addressID}` | signed-in user | path `addressID`: `string(uuid)` | `AddressUpdateRequest` (application/json) | 200 (no schema) | — (no UI) |
| DELETE | `/api/addresses/{addressID}` | signed-in user | path `addressID`: `string(uuid)` | — | 200 (no schema) | — (no UI) |
| POST | `/api/Auth/sign-up` | none (public) | — | `UserAddRequest` (application/json) | 200 (no schema) | /account → Create account |
| POST | `/api/Auth/sign-in` | none (public) | — | `SignInRequest` (application/json) | 200 (no schema) | /account → Sign in; /admin owner sign-in (replaces local passcode) |
| GET | `/api/Auth/sign-out` | signed-in user | — | — | 200 (no schema) | /account → Sign out; /admin → Lock |
| POST | `/api/Auth/role/create/{role}` | admin (assumed — spec declares no security) | path `role`: `string` | — | 200 (no schema) | — (backend setup, no UI) |
| POST | `/api/Auth/password-forgot` | none (public) | — | `string` (application/json) | 200 (no schema) | — (no UI) |
| POST | `/api/Auth/password-reset` | none (public) | — | `PasswordResetRequest` (application/json) | 200 (no schema) | — (no UI) |
| POST | `/api/Auth/password-change` | signed-in user | — | `PasswordChangeRequest` (application/json) | 200 (no schema) | — (no UI) |
| POST | `/api/Auth/token-generate` | admin (assumed — spec declares no security) | — | `TokenRequest` (application/json) | 200 (no schema) | Unclear — token refresh? (see open questions) |
| POST | `/api/Auth/account-deactivate/{userID}` | admin (assumed — spec declares no security) | path `userID`: `string(uuid)` | — | 200 (no schema) | — (no UI; Customers tab has no user IDs) |
| POST | `/api/Auth/account-reactivate/{userID}` | admin (assumed — spec declares no security) | path `userID`: `string(uuid)` | — | 200 (no schema) | — (no UI) |
| POST | `/api/Auth/email-confirm-request` | none (public) | — | `string` (application/json) | 200 (no schema) | — (no UI) |
| POST | `/api/Auth/email-confirm` | none (public) | — | `ConfirmEmailRequest` (application/json) | 200 (no schema) | — (no UI) |
| POST | `/api/cart/{variantID}/{guestID}` | guest (guestID) or signed-in user | path `variantID`: `string(uuid)`<br>path `guestID`: `string(uuid)`<br>query `quantity`: `integer(int32)` (optional) | — | 200 (no schema) | Collection page → Add to bag / Buy now |
| DELETE | `/api/cart/items/{itemID}/{guestID}` | guest (guestID) or signed-in user | path `itemID`: `string(uuid)`<br>path `guestID`: `string(uuid)` | — | 200 (no schema) | Bag sheet → Remove line |
| GET | `/api/cart/{guestID}` | guest (guestID) or signed-in user | path `guestID`: `string(uuid)` | — | 200 (no schema) | Bag sheet (header count, lines, totals) |
| DELETE | `/api/cart/{guestID}` | guest (guestID) or signed-in user | path `guestID`: `string(uuid)` | — | 200 (no schema) | Bag sheet (clear) — not exposed in UI today |
| PATCH | `/api/cart/{itemID}/{guestID}` | guest (guestID) or signed-in user | path `itemID`: `string(uuid)`<br>path `guestID`: `string(uuid)`<br>query `quantity`: `integer(int32)` (optional) | — | 200 (no schema) | Bag sheet → +/- quantity |
| POST | `/api/Categories` | admin (assumed — spec declares no security) | — | `CategoryAddRequest` (application/json) | 200 (no schema) | /admin → Collections → Add |
| GET | `/api/Categories` | none (public, verified for Categories/settings) | — | — | 200 (no schema) | Home grid, header collection nav, collection page title, admin pickers |
| GET | `/api/Categories/deleted` | admin (assumed — spec declares no security) | — | — | 200 (no schema) | — (no UI) |
| GET | `/api/Categories/{categoryID}` | none (public, verified for Categories/settings) | path `categoryID`: `string(uuid)` | — | 200 (no schema) | Collection page (optional; list already has it) |
| PUT | `/api/Categories/{categoryID}` | admin (assumed — spec declares no security) | path `categoryID`: `string(uuid)` | `CategoryUpdateRequest` (application/json) | 200 (no schema) | — (Collections tab has no edit UI) |
| DELETE | `/api/Categories/{categoryID}` | admin (assumed — spec declares no security) | path `categoryID`: `string(uuid)` | — | 200 (no schema) | — (Collections tab has no delete UI) |
| PATCH | `/api/Categories/{categoryID}/restore` | admin (assumed — spec declares no security) | path `categoryID`: `string(uuid)` | — | 200 (no schema) | — (no UI) |
| POST | `/api/coupons` | admin (assumed — spec declares no security) | — | `CouponAddRequest` (application/json) | 200 (no schema) | /admin → Offers & codes → Create |
| GET | `/api/coupons` | admin (assumed — spec declares no security) | query `page`: `integer(int32)` (optional) | — | 200 (no schema) | /admin → Offers & codes list |
| GET | `/api/coupons/deleted` | admin (assumed — spec declares no security) | query `page`: `integer(int32)` (optional) | — | 200 (no schema) | — (no UI) |
| GET | `/api/coupons/search` | admin (assumed — spec declares no security) | query `page`: `integer(int32)` (optional) | `CouponSearchRequest` (application/json) ⚠ body on GET | 200 (no schema) | Bag → apply promo code? (GET with JSON body — not callable from a browser) |
| GET | `/api/coupons/{couponID}` | admin (assumed — spec declares no security) | path `couponID`: `string(uuid)` | — | 200 (no schema) | — (no UI) |
| PUT | `/api/coupons/{couponID}` | admin (assumed — spec declares no security) | path `couponID`: `string(uuid)` | `CouponUpdateRequest` (application/json) | 200 (no schema) | — (no UI) |
| DELETE | `/api/coupons/{couponID}` | admin (assumed — spec declares no security) | path `couponID`: `string(uuid)` | — | 200 (no schema) | — (no UI) |
| PATCH | `/api/coupons/{couponID}/deactivate` | admin (assumed — spec declares no security) | path `couponID`: `string(uuid)` | — | 200 (no schema) | /admin → Offers → active toggle |
| PATCH | `/api/coupons/{couponID}/reactivate` | admin (assumed — spec declares no security) | path `couponID`: `string(uuid)` | — | 200 (no schema) | /admin → Offers → active toggle |
| PATCH | `/api/coupons/{couponID}/restore` | admin (assumed — spec declares no security) | path `couponID`: `string(uuid)` | — | 200 (no schema) | — (no UI) |
| POST | `/api/images` | admin (assumed — spec declares no security) | — | `multipart/form-data`: productID `uuid`, image `binary`, isPrimary `boolean` (all required) | 200 (no schema) | /admin → Product flow → Images step |
| DELETE | `/api/images/{imageID}` | admin (assumed — spec declares no security) | path `imageID`: `string(uuid)` | — | 200 (no schema) | /admin → Product flow → Images step (remove) |
| POST | `/api/orders/{guestID}` | guest (guestID) or signed-in user | path `guestID`: `string(uuid)` | `OrderAddRequest` (application/json) | 200 (no schema) | Bag → Checkout → Place order |
| GET | `/api/orders/{orderID}` | admin (assumed — spec declares no security) | path `orderID`: `string(uuid)` | — | 200 (no schema) | — (no order detail UI) |
| GET | `/api/orders/{orderID}/{guestID}` | guest (guestID) or signed-in user | path `orderID`: `string(uuid)`<br>path `guestID`: `string(uuid)` | — | 200 (no schema) | — (no order detail UI) |
| GET | `/api/orders/myorders/{guestID}` | guest (guestID) or signed-in user | path `guestID`: `string(uuid)`<br>query `page`: `integer(int32)` (optional)<br>query `status`: `OrderStatus` (optional) | — | 200 (no schema) | /account → Your orders |
| GET | `/api/orders` | admin (verified: 401 Bearer when anonymous) | query `page`: `integer(int32)` (optional)<br>query `status`: `OrderStatus` (optional) | — | 200 (no schema) | /admin → Orders, Overview metrics, Customers (derived) |
| POST | `/api/orders/cancel/{orderID}/{guestID}` | guest (guestID) or signed-in user | path `orderID`: `string(uuid)`<br>path `guestID`: `string(uuid)` | — | 200 (no schema) | — (no cancel UI) |
| PATCH | `/api/orders/status/orderID` | admin (assumed — spec declares no security) | query `orderID`: `string(uuid)` (optional) | — | 200 (no schema) | /admin → Orders → Update status (no body: target status unclear) |
| PATCH | `/api/orders/failed/orderID` | admin (assumed — spec declares no security) | query `orderID`: `string(uuid)` (optional) | — | 200 (no schema) | /admin → Orders (mark failed?) — unclear |
| GET | `/email/{email}` | admin (assumed — spec declares no security) | query `email`: `string` (optional)<br>query `page`: `integer(int32)` (optional)<br>path `email`: `string` | — | 200 (no schema) | Unclear (no /api prefix; orders by email — admin Customers?) |
| GET | `/api/payments` | admin (assumed — spec declares no security) | query `page`: `integer(int32)` (optional) | — | 200 (no schema) | — (no payments UI) |
| GET | `/api/payments/refunds` | admin (verified: 401 Bearer when anonymous) | query `page`: `integer(int32)` (optional)<br>query `status`: `RefundStatus` (optional) | — | 200 (no schema) | /admin → Refunds (new page, requirement 3) |
| GET | `/api/payments/{paymentID}` | admin (assumed — spec declares no security) | path `paymentID`: `string(uuid)` | — | 200 (no schema) | /admin → Refunds (detail, optional) |
| GET | `/api/payments/refund/{paymentID}` | admin (assumed — spec declares no security) | path `paymentID`: `string(uuid)` | — | 200 (no schema) | /admin → Refunds → Authorize? (GET; semantics unclear) |
| GET | `/api/payments/order/{orderID}` | admin (assumed — spec declares no security) | path `orderID`: `string(uuid)` | — | 200 (no schema) | /admin → Orders → Payment column (optional) |
| GET | `/api/payments/payment/verify/{paymentID}` | admin (assumed — spec declares no security) | path `paymentID`: `string` | — | 200 (no schema) | Payment return page? (no UI; Paystack redirect flow unclear) |
| POST | `/api/payments/payment/verify` | webhook (not the browser) | — | — | 200 (no schema) | — (Paystack webhook, server-to-server) |
| POST | `/api/payments/refund/verify` | webhook (not the browser) | — | — | 200 (no schema) | — (Paystack webhook, server-to-server) |
| POST | `/api/products` | admin (assumed — spec declares no security) | — | `ProductAddRequest` (application/json) | 200 (no schema) | /admin → Product flow → Details step (create) |
| GET | `/api/products/category/{categoryID}` | none (public, verified for Categories/settings) | query `page`: `integer(int32)` (optional)<br>path `categoryID`: `string(uuid)` | `ProductSearchRequest` (application/json) ⚠ body on GET | 200 (no schema) | Collection page, Home counts, admin Products list (GET with JSON body — see blockers) |
| GET | `/api/products/deleted` | admin (assumed — spec declares no security) | query `page`: `integer(int32)` (optional) | — | 200 (no schema) | /admin → Products (archived rows) |
| GET | `/api/products/{productID}` | none (public, verified for Categories/settings) | path `productID`: `string(uuid)` | — | 200 (no schema) | /admin → Product flow (edit), collection detail sheet |
| PUT | `/api/products/{productID}` | admin (assumed — spec declares no security) | path `productID`: `string(uuid)` | `ProductUpdateRequest` (application/json) | 200 (no schema) | /admin → Product flow → Details step (edit) |
| DELETE | `/api/products/{productID}` | admin (assumed — spec declares no security) | path `productID`: `string(uuid)` | — | 200 (no schema) | /admin → Products → Archive |
| PATCH | `/api/products/{productID}/restore` | admin (assumed — spec declares no security) | path `productID`: `string(uuid)` | — | 200 (no schema) | /admin → Products → Restore |
| PUT | `/api/products/{productID}/offer/setup` | admin (assumed — spec declares no security) | path `productID`: `string(uuid)` | `ProductOfferRequest` (application/json) | 200 (no schema) | /admin → Product flow → Sale price |
| PATCH | `/api/products/{productID}/offer/remove` | admin (assumed — spec declares no security) | path `productID`: `string(uuid)` | — | 200 (no schema) | /admin → Product flow → clear sale price |
| POST | `/api/settings` | admin (assumed — spec declares no security) | — | `StoreAddRequest` (application/json) | 200 (no schema) | /admin → Store settings (first save, if none exists) |
| GET | `/api/settings` | none (public, verified for Categories/settings) | — | — | 200 (no schema) | Header/checkout (pickup city, shipping tiers), /admin → Store settings |
| PUT | `/api/settings` | admin (assumed — spec declares no security) | — | `ShippingChargesUpdateRequest` (application/json) | 200 (no schema) | /admin → Store settings (shipping charges only) |
| GET | `/api/shipments/{shipmentID}` | admin (assumed — spec declares no security) | path `shipmentID`: `string(uuid)` | — | 200 (no schema) | — (no UI) |
| PATCH | `/api/shipments/{shipmentID}` | admin (assumed — spec declares no security) | path `shipmentID`: `string(uuid)` | — | 200 (no schema) | — (no UI) |
| GET | `/api/shipments/tracking/{trackingNo}` | admin (assumed — spec declares no security) | path `trackingNo`: `string` | — | 200 (no schema) | — (no UI) |
| GET | `/api/shipments/{orderID}/{guestID}` | guest (guestID) or signed-in user | path `orderID`: `string(uuid)`<br>path `guestID`: `string(uuid)` | — | 200 (no schema) | — (no UI) |
| POST | `/api/variants` | admin (assumed — spec declares no security) | — | `VariantAddRequest` (application/json) | 200 (no schema) | /admin → Product flow → Variants step |
| GET | `/api/variants/{variantID}` | admin (assumed — spec declares no security) | path `variantID`: `string(uuid)` | — | 200 (no schema) | — (variants come with the product) |
| PUT | `/api/variants/{variantID}` | admin (assumed — spec declares no security) | path `variantID`: `string(uuid)` | `VariantUpdateRequest` (application/json) | 200 (no schema) | /admin → Product flow → Variants step (edit) |
| DELETE | `/api/variants/{variantID}` | admin (assumed — spec declares no security) | path `variantID`: `string(uuid)` | — | 200 (no schema) | /admin → Product flow → Variants step (remove) |
| PATCH | `/api/variants/{variantID}` | admin (assumed — spec declares no security) | path `variantID`: `string(uuid)` | — | 200 (no schema) | Unclear (no body — restore?) |
| POST | `/api/variants/{variantID}/restock` | admin (assumed — spec declares no security) | path `variantID`: `string(uuid)`<br>query `quantity`: `integer(int32)` (optional) | — | 200 (no schema) | /admin → Product flow → Variants step (restock) |
