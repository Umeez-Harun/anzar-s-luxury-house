import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowRight,
  ShoppingBag,
  Check,
  MapPin,
  Minus,
  Plus,
  Trash2,
  Undo2,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  effectivePrice,
  lineSubtotal,
  promoDiscountTotal,
  validPromo,
  volumeDiscountTotal,
  type Order,
  type Promo,
} from "@/lib/store";
import { useStore } from "@/components/StoreProvider";
import { currentAccount, isValidEmail, type Account } from "@/lib/accounts";
import {
  buildAddressAddRequest,
  buildOrderAddRequest,
  DELIVERY_COUNTRIES,
  deliveryShippingAmount,
  type DeliveryDestination,
  type DeliveryMethod,
} from "@/lib/contracts";

const money = (amount: number, currency = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(
    amount,
  );

export function StoreHeader() {
  const { data, cart, setCart, setData } = useStore();
  const navigate = useNavigate();
  const [checkout, setCheckout] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promo, setPromo] = useState<Promo | undefined>();
  const [promoMessage, setPromoMessage] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [postal, setPostal] = useState("");
  const [country, setCountry] = useState("Uganda");
  const [phone, setPhone] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>("delivery");
  const [destination, setDestination] = useState<DeliveryDestination>("Mombasa");
  const [checkoutError, setCheckoutError] = useState("");
  const [confirmedEmail, setConfirmedEmail] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const activeCategory = pathname.startsWith("/collection/")
    ? decodeURIComponent(pathname.split("/")[2] ?? "")
    : "";
  const [orderComplete, setOrderComplete] = useState("");
  const [removedLine, setRemovedLine] = useState<{ productId: string; quantity: number } | null>(
    null,
  );
  const [bagOpen, setBagOpen] = useState(false);

  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = lineSubtotal(cart, data.products);
  const volumeSavings = volumeDiscountTotal(cart, data.products);
  const promoSavings = promoDiscountTotal(subtotal - volumeSavings, promo);
  const shipping = cart.length
    ? deliveryShippingAmount(deliveryMethod, destination, data.settings)
    : 0;
  const tax = Math.max(0, (subtotal - volumeSavings - promoSavings) * 0.08);
  const total = subtotal - volumeSavings - promoSavings + shipping + tax;

  useEffect(() => {
    const sync = () => {
      const signedIn = currentAccount();
      setAccount(signedIn);
      if (signedIn) {
        setEmail((value) => value || signedIn.email);
        setName((value) => value || signedIn.name);
      }
    };
    sync();
    window.addEventListener("anzars:session", sync);
    return () => window.removeEventListener("anzars:session", sync);
  }, []);

  useEffect(() => {
    const openBag = (event: Event) => {
      const detail = (event as CustomEvent<{ checkout?: boolean }>).detail;
      setCheckout(Boolean(detail?.checkout));
      setOrderComplete("");
      setBagOpen(true);
    };
    window.addEventListener("anzars:open-bag", openBag);
    return () => window.removeEventListener("anzars:open-bag", openBag);
  }, []);

  function quantityChange(productId: string, amount: number) {
    const product = data.products.find((item) => item.id === productId);
    setCart((previous) => {
      const current = previous.find((line) => line.productId === productId);
      const nextQuantity = (current?.quantity ?? 0) + amount;
      if (product && nextQuantity > product.stock) {
        toast.error("There are not enough pieces in stock.");
        return previous;
      }
      return nextQuantity <= 0
        ? previous.filter((line) => line.productId !== productId)
        : current
          ? previous.map((line) =>
              line.productId === productId ? { ...line, quantity: nextQuantity } : line,
            )
          : [...previous, { productId, quantity: nextQuantity }];
    });
  }

  function applyPromo() {
    const matched = validPromo(promoCode, data.promos);
    if (!matched) {
      setPromo(undefined);
      setPromoMessage("That code isn't available. Check the code and try again.");
      return;
    }
    setPromo(matched);
    setPromoMessage(`${matched.code} applied`);
  }

  function placeOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cart.length) return;
    setCheckoutError("");
    if (!isValidEmail(email)) {
      setCheckoutError("Please enter a valid email address for your order confirmation.");
      return;
    }
    if (
      deliveryMethod === "delivery" &&
      (!name.trim() ||
        !phone.trim() ||
        !address.trim() ||
        (destination !== "Mombasa" && !city.trim()) ||
        (destination === "Outside Kenya" && !country))
    ) {
      setCheckoutError("Please complete the delivery details.");
      return;
    }
    const addressAddRequest =
      deliveryMethod === "delivery"
        ? buildAddressAddRequest({
            fullname: name,
            phoneno: phone,
            street: address,
            city: destination === "Mombasa" ? "Mombasa" : city,
            postalCode: postal,
            country: destination === "Outside Kenya" ? country : "Kenya",
          })
        : null;
    const request = buildOrderAddRequest({
      coupon: promo?.code ?? null,
      guestEmail: account ? null : email.trim().toLowerCase(),
      DeliveryMethod: deliveryMethod,
      addressID: null,
      addressAddRequest,
    });
    const order: Order = {
      id: `AZ-${Date.now().toString().slice(-7)}`,
      createdAt: new Date().toISOString(),
      status: "Pending",
      email: email.trim().toLowerCase(),
      name: addressAddRequest?.fullname ?? account?.name ?? "In-store pickup",
      ...(account ? { accountId: account.id } : {}),
      address: addressAddRequest
        ? `${addressAddRequest.street}, ${addressAddRequest.city}, ${addressAddRequest.country}`
        : "In Store Pick-up",
      items: cart.flatMap((line) => {
        const product = data.products.find((item) => item.id === line.productId);
        return product
          ? [
              {
                productId: product.id,
                name: product.name,
                quantity: line.quantity,
                unitPrice: effectivePrice(product),
              },
            ]
          : [];
      }),
      subtotal,
      volumeDiscount: volumeSavings,
      promoDiscount: promoSavings,
      shipping,
      tax,
      total,
      ...(request.coupon ? { promoCode: request.coupon } : {}),
      payment: "Paystack · pending",
    };
    setData((previous) => ({
      ...previous,
      orders: [order, ...previous.orders],
      promos: promo
        ? previous.promos.map((item) =>
            item.id === promo.id ? { ...item, used: item.used + 1 } : item,
          )
        : previous.promos,
      products: previous.products.map((product) => {
        const line = cart.find((item) => item.productId === product.id);
        return line ? { ...product, stock: Math.max(0, product.stock - line.quantity) } : product;
      }),
    }));
    try {
      window.localStorage.setItem(
        "anzars-customer-details",
        JSON.stringify({
          email,
          name,
          phone,
          address,
          city,
          postal,
          country,
          deliveryMethod,
          destination,
        }),
      );
    } catch {
      /* customer details stay in the current session */
    }
    setCart([]);
    setPromo(undefined);
    setConfirmedEmail(order.email);
    setOrderComplete(order.id);
    toast.success("Your order details have been saved.");
  }

  return (
    <header className="store-header">
      <div className="store-header__top">
        <Link to="/" className="store-wordmark" aria-label="Anzar's home">
          ANZAR'S
        </Link>
        <div className="store-header__edition">OBJECTS OF QUIET DISTINCTION</div>
        <div className="store-header__actions">
          <Button asChild variant="ghost" size="sm" className="header-action">
            <Link
              to="/account"
              aria-label={account ? "Your account" : "Sign in or create an account"}
            >
              <UserRound />
              <span className="hidden sm:inline">
                {account ? account.name.split(" ")[0] : "Sign in"}
              </span>
            </Link>
          </Button>
          <Sheet
            open={bagOpen}
            onOpenChange={(open) => {
              setBagOpen(open);
              if (open) {
                setCheckout(false);
                setOrderComplete("");
              }
            }}
          >
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="header-action bag-trigger"
                aria-label={`Open bag, ${count} items`}
              >
                <ShoppingBag />
                <span className="hidden sm:inline">Bag</span>
                <span className="bag-count">{count}</span>
              </Button>
            </SheetTrigger>
            <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
              {orderComplete ? (
                <div className="flex min-h-[70vh] flex-col items-center justify-center text-center">
                  <div className="mb-5 flex size-14 items-center justify-center rounded-full bg-secondary text-foreground">
                    <Check />
                  </div>
                  <p className="eyebrow">ORDER RECEIVED</p>
                  <SheetTitle className="mt-3 text-3xl">Thank you.</SheetTitle>
                  <SheetDescription className="mt-3 max-w-sm">
                    Your order <strong>{orderComplete}</strong> is in our hands. A confirmation has
                    been sent to <strong>{confirmedEmail}</strong>. You can follow it any time from
                    your account.
                  </SheetDescription>
                  <Button className="mt-7" onClick={() => setOrderComplete("")}>
                    Continue exploring
                  </Button>
                </div>
              ) : (
                <>
                  <SheetHeader>
                    <SheetTitle>{checkout ? "Secure checkout" : `Your bag · ${count}`}</SheetTitle>
                    <SheetDescription>
                      {checkout
                        ? "A few details, then your order is placed."
                        : "Considered pieces, chosen by you."}
                    </SheetDescription>
                  </SheetHeader>
                  {!checkout ? (
                    <>
                      <div className="mt-7 space-y-5">
                        {cart.length === 0 ? (
                          <div className="py-16 text-center">
                            <ShoppingBag className="mx-auto size-8 text-muted-foreground" />
                            <p className="mt-4 font-serif text-xl">Your bag is waiting.</p>
                            <p className="mt-2 text-sm text-muted-foreground">
                              Discover something considered.
                            </p>
                          </div>
                        ) : (
                          cart.map((line) => {
                            const product = data.products.find(
                              (item) => item.id === line.productId,
                            );
                            if (!product) return null;
                            return (
                              <div className="bag-line" key={line.productId}>
                                <img src={product.image} alt="" />
                                <div className="min-w-0 flex-1">
                                  <p className="font-medium">{product.name}</p>
                                  <p className="mt-1 text-sm text-muted-foreground">
                                    {money(effectivePrice(product), data.settings.currency)}
                                  </p>
                                  <div className="mt-3 flex items-center gap-2">
                                    <Button
                                      variant="outline"
                                      size="icon"
                                      aria-label={`Decrease ${product.name}`}
                                      onClick={() => quantityChange(product.id, -1)}
                                    >
                                      <Minus />
                                    </Button>
                                    <span className="w-7 text-center text-sm">{line.quantity}</span>
                                    <Button
                                      variant="outline"
                                      size="icon"
                                      aria-label={`Increase ${product.name}`}
                                      onClick={() => quantityChange(product.id, 1)}
                                      disabled={line.quantity >= product.stock}
                                    >
                                      <Plus />
                                    </Button>
                                  </div>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Remove ${product.name}`}
                                  onClick={() => {
                                    setRemovedLine(line);
                                    setCart((previous) =>
                                      previous.filter((item) => item.productId !== line.productId),
                                    );
                                  }}
                                >
                                  <Trash2 />
                                </Button>
                              </div>
                            );
                          })
                        )}
                      </div>
                      {removedLine && (
                        <div className="mt-5 flex items-center justify-between border-y border-border py-3 text-sm">
                          <span>Piece removed from your bag.</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              const product = data.products.find(
                                (item) => item.id === removedLine.productId,
                              );
                              if (product && product.stock >= removedLine.quantity)
                                setCart((previous) => [...previous, removedLine]);
                              setRemovedLine(null);
                            }}
                          >
                            <Undo2 /> Undo
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Dismiss undo"
                            onClick={() => setRemovedLine(null)}
                          >
                            <X />
                          </Button>
                        </div>
                      )}
                      {cart.length > 0 && (
                        <>
                          <div className="mt-7 border-t border-border pt-5">
                            <Label htmlFor="promo-code">A private offer</Label>
                            <div className="mt-2 flex gap-2">
                              <Input
                                id="promo-code"
                                placeholder="Enter code"
                                value={promoCode}
                                onChange={(event) => setPromoCode(event.target.value)}
                              />
                              <Button variant="outline" onClick={applyPromo}>
                                Apply
                              </Button>
                            </div>
                            {promoMessage && (
                              <p
                                className={`mt-2 text-sm ${promo ? "text-foreground" : "text-destructive"}`}
                              >
                                {promoMessage}
                              </p>
                            )}
                          </div>
                          <PriceSummary
                            subtotal={subtotal}
                            volume={volumeSavings}
                            promo={promoSavings}
                            shipping={shipping}
                            tax={tax}
                            total={total}
                            currency={data.settings.currency}
                          />
                          <Button className="mt-5 w-full" onClick={() => setCheckout(true)}>
                            Continue to checkout <ArrowRight />
                          </Button>
                        </>
                      )}
                    </>
                  ) : (
                    <form className="mt-7 space-y-5" onSubmit={placeOrder}>
                      <section>
                        <p className="eyebrow mb-3">01 — CONTACT</p>
                        <Label htmlFor="checkout-email">Email address</Label>
                        <Input
                          id="checkout-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          placeholder="you@example.com"
                        />
                      </section>
                      <section className="space-y-3">
                        <p className="eyebrow mb-3">02 — FULFILLMENT</p>
                        <div
                          className="fulfillment-options"
                          role="group"
                          aria-label="Delivery method"
                        >
                          <Button
                            type="button"
                            variant="outline"
                            className={`fulfillment-choice ${deliveryMethod === "In Store Pick-up" ? "is-selected" : ""}`}
                            aria-pressed={deliveryMethod === "In Store Pick-up"}
                            onClick={() => setDeliveryMethod("In Store Pick-up")}
                          >
                            <span className="fulfillment-choice__top">
                              <MapPin aria-hidden="true" />
                              {deliveryMethod === "In Store Pick-up" && (
                                <Check aria-hidden="true" />
                              )}
                            </span>
                            <span className="fulfillment-choice__title">In Store Pick-up</span>
                            <span className="fulfillment-choice__detail">
                              Collect in {data.settings.city}
                            </span>
                            <span className="fulfillment-choice__meta">No delivery fee</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            className={`fulfillment-choice ${deliveryMethod === "delivery" ? "is-selected" : ""}`}
                            aria-pressed={deliveryMethod === "delivery"}
                            onClick={() => setDeliveryMethod("delivery")}
                          >
                            <span className="fulfillment-choice__top">
                              <MapPin aria-hidden="true" />
                              {deliveryMethod === "delivery" && <Check aria-hidden="true" />}
                            </span>
                            <span className="fulfillment-choice__title">Delivery</span>
                            <span className="fulfillment-choice__detail">
                              Choose where to send your order
                            </span>
                            <span className="fulfillment-choice__meta">
                              Address collected below
                            </span>
                          </Button>
                        </div>
                        {deliveryMethod === "In Store Pick-up" ? (
                          <div className="pickup-location" aria-label="Pickup location">
                            <span className="pickup-location__icon">
                              <MapPin aria-hidden="true" />
                            </span>
                            <div>
                              <p className="eyebrow">PICKUP LOCATION</p>
                              <p className="pickup-location__place">
                                {data.settings.city}, {data.settings.country}
                              </p>
                              {data.settings.phoneNo && (
                                <a
                                  className="pickup-location__phone"
                                  href={`tel:${data.settings.phoneNo}`}
                                >
                                  {data.settings.phoneNo}
                                </a>
                              )}
                            </div>
                          </div>
                        ) : (
                          <>
                            <div>
                              <Label>Delivery destination</Label>
                              <div
                                className="destination-options"
                                role="group"
                                aria-label="Delivery destination"
                              >
                                <Button
                                  type="button"
                                  variant="outline"
                                  className={`destination-choice ${destination === "Mombasa" ? "is-selected" : ""}`}
                                  aria-pressed={destination === "Mombasa"}
                                  onClick={() => setDestination("Mombasa")}
                                >
                                  <span className="destination-choice__title">Mombasa</span>
                                  <span className="destination-choice__detail">
                                    Within the city
                                  </span>
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  className={`destination-choice ${destination === "Other in Kenya" ? "is-selected" : ""}`}
                                  aria-pressed={destination === "Other in Kenya"}
                                  onClick={() => setDestination("Other in Kenya")}
                                >
                                  <span className="destination-choice__title">Other in Kenya</span>
                                  <span className="destination-choice__detail">
                                    Domestic delivery
                                  </span>
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  className={`destination-choice ${destination === "Outside Kenya" ? "is-selected" : ""}`}
                                  aria-pressed={destination === "Outside Kenya"}
                                  onClick={() => setDestination("Outside Kenya")}
                                >
                                  <span className="destination-choice__title">Outside Kenya</span>
                                  <span className="destination-choice__detail">
                                    Regional delivery
                                  </span>
                                </Button>
                              </div>
                            </div>
                            {destination === "Outside Kenya" && (
                              <div>
                                <Label>Country</Label>
                                <div
                                  className="country-options"
                                  role="group"
                                  aria-label="Delivery country"
                                >
                                  {DELIVERY_COUNTRIES.map((deliveryCountry) => (
                                    <Button
                                      key={deliveryCountry}
                                      type="button"
                                      variant="outline"
                                      className={`country-choice ${country === deliveryCountry ? "is-selected" : ""}`}
                                      aria-pressed={country === deliveryCountry}
                                      onClick={() => setCountry(deliveryCountry)}
                                    >
                                      {deliveryCountry}
                                    </Button>
                                  ))}
                                </div>
                              </div>
                            )}
                            <div>
                              <Label htmlFor="checkout-name">Recipient full name</Label>
                              <Input
                                id="checkout-name"
                                required
                                autoComplete="name"
                                value={name}
                                onChange={(event) => setName(event.target.value)}
                              />
                            </div>
                            <div>
                              <Label htmlFor="checkout-phone">Phone number</Label>
                              <Input
                                id="checkout-phone"
                                type="tel"
                                required
                                autoComplete="tel"
                                value={phone}
                                onChange={(event) => setPhone(event.target.value)}
                              />
                            </div>
                            <div>
                              <Label htmlFor="checkout-address">Street address</Label>
                              <Input
                                id="checkout-address"
                                required
                                autoComplete="street-address"
                                value={address}
                                onChange={(event) => setAddress(event.target.value)}
                              />
                            </div>
                            {destination !== "Mombasa" && (
                              <div>
                                <Label htmlFor="checkout-city">City</Label>
                                <Input
                                  id="checkout-city"
                                  required
                                  autoComplete="address-level2"
                                  value={city}
                                  onChange={(event) => setCity(event.target.value)}
                                />
                              </div>
                            )}
                            <div>
                              <Label htmlFor="checkout-postal">
                                Postal code{" "}
                                <span className="text-muted-foreground">(optional)</span>
                              </Label>
                              <Input
                                id="checkout-postal"
                                autoComplete="postal-code"
                                value={postal}
                                onChange={(event) => setPostal(event.target.value)}
                              />
                            </div>
                          </>
                        )}
                      </section>
                      <section>
                        <p className="eyebrow mb-3">03 — PAYMENT</p>
                        <div className="rounded border border-border bg-muted/40 p-4">
                          <p className="font-medium">Paystack</p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            Payment is completed on Paystack. Card details are not collected here.
                          </p>
                        </div>
                      </section>
                      {checkoutError && (
                        <p className="text-sm text-destructive" role="alert">
                          {checkoutError}
                        </p>
                      )}
                      <PriceSummary
                        subtotal={subtotal}
                        volume={volumeSavings}
                        promo={promoSavings}
                        shipping={shipping}
                        tax={tax}
                        total={total}
                        currency={data.settings.currency}
                      />
                      <Button type="submit" className="w-full">
                        Place order · {money(total, data.settings.currency)}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="w-full"
                        onClick={() => setCheckout(false)}
                      >
                        Return to bag
                      </Button>
                    </form>
                  )}
                </>
              )}
            </SheetContent>
          </Sheet>
        </div>
      </div>
      {activeCategory && (
        <nav className="store-nav" aria-label="Collections">
          <Link to="/" className="store-nav__link">
            All collections
          </Link>
          {data.categories.map((category) => (
            <Link
              key={category.id}
              to="/collection/$category"
              params={{ category: category.id }}
              className={
                category.id === activeCategory ? "store-nav__link is-active" : "store-nav__link"
              }
              aria-current={category.id === activeCategory ? "page" : undefined}
            >
              {category.name}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

function PriceSummary({
  subtotal,
  volume,
  promo,
  shipping,
  tax,
  total,
  currency,
}: {
  subtotal: number;
  volume: number;
  promo: number;
  shipping: number;
  tax: number;
  total: number;
  currency: string;
}) {
  return (
    <div className="mt-6 space-y-2 border-t border-border pt-4 text-sm">
      <SummaryLine label="Subtotal" value={money(subtotal, currency)} />
      {volume > 0 && <SummaryLine label="Volume saving" value={`−${money(volume, currency)}`} />}
      {promo > 0 && <SummaryLine label="Offer" value={`−${money(promo, currency)}`} />}
      {shipping > 0 && <SummaryLine label="Shipping" value={money(shipping, currency)} />}
      <SummaryLine label="Estimated tax" value={money(tax, currency)} />
      <SummaryLine label="Total" value={money(total, currency)} strong />
    </div>
  );
}

function SummaryLine({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex justify-between gap-3 ${strong ? "border-t border-border pt-3 text-base font-medium" : "text-muted-foreground"}`}
    >
      <span>{label}</span>
      <span className="text-foreground">{value}</span>
    </div>
  );
}

export function StoreFooter() {
  const navigate = useNavigate();
  return (
    <footer className="store-footer">
      <Link to="/" className="footer-wordmark">
        ANZAR'S
      </Link>
      <p>Objects of quiet distinction.</p>
      <div className="store-footer__links">
        <Link to="/">Our story</Link>
        <button
          onClick={() => {
            void navigate({ to: "/admin" });
          }}
        >
          Atelier access
        </button>
        <a href="mailto:atelier@anzars.example">Contact</a>
      </div>
      <span>© {new Date().getFullYear()} Anzar's</span>
    </footer>
  );
}
