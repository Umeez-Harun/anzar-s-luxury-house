import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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
import { RenderInBoundary, SectionBoundary } from "@/components/ErrorScreen";
import jewelleryImage from "@/assets/category-jewellery.jpg";
import { isValidEmail } from "@/lib/accounts";
import { FieldError, FormError } from "@/components/ErrorText";
import { errorDetails } from "@/lib/api/client";
import { cartApi, couponApi, orderApi } from "@/lib/api/endpoints";
import {
  displayName,
  queryKeys,
  useAddresses,
  useCart,
  useCartLines,
  useCategories,
  useMe,
  useSettings,
  type CartLine,
} from "@/lib/api/queries";
import {
  DeliveryMethodValue,
  type AddressResponse,
  type CouponResponse,
  type DeliveryMethod,
} from "@/lib/api/types";
import {
  categoryName,
  couponDiscountEstimate,
  formatMoney as money,
  lineSubtotal,
  shortId,
  variantLabel,
} from "@/lib/catalog";
import {
  buildAddressAddRequest,
  buildOrderAddRequest,
  DELIVERY_COUNTRIES,
  deliveryShippingAmount,
  isValidPhone,
  type DeliveryDestination,
} from "@/lib/contracts";

const NO_SHIPPING = { shippingWithinCity: 0, shippingWithinCountry: 0, shippingOutsideCountry: 0 };

function destinationFor(address: AddressResponse): {
  destination: DeliveryDestination;
  country: string;
} {
  const country = address.country?.trim() ?? "";
  if (country.toLowerCase() === "kenya" || !country) {
    return {
      destination: address.city?.trim().toLowerCase() === "mombasa" ? "Mombasa" : "Other in Kenya",
      country: DELIVERY_COUNTRIES[0],
    };
  }
  return { destination: "Outside Kenya", country };
}

export function StoreHeader() {
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const { data: settings } = useSettings();
  const { data: categories } = useCategories();
  const cartQuery = useCart();
  const { lines, isLoading: bagLoading, error: bagError } = useCartLines(jewelleryImage);

  const [checkout, setCheckout] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promo, setPromo] = useState<CouponResponse | undefined>();
  const [promoMessage, setPromoMessage] = useState("");
  const [promoChecking, setPromoChecking] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [postal, setPostal] = useState("");
  const [country, setCountry] = useState<string>(DELIVERY_COUNTRIES[0]);
  const [phone, setPhone] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>(
    DeliveryMethodValue.Delivery,
  );
  const [destination, setDestination] = useState<DeliveryDestination>("Mombasa");
  const [savedAddressID, setSavedAddressID] = useState<string | null>(null);
  const [addressTouched, setAddressTouched] = useState(false);
  const [checkoutError, setCheckoutError] = useState<unknown>(null);
  const [confirmedEmail, setConfirmedEmail] = useState("");
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const activeCategory = pathname.startsWith("/collection/")
    ? decodeURIComponent(pathname.split("/")[2] ?? "")
    : "";
  const [orderComplete, setOrderComplete] = useState("");
  const [removedLine, setRemovedLine] = useState<CartLine | null>(null);
  const [bagOpen, setBagOpen] = useState(false);

  // Saved addresses are requested only for a signed-in client who has opened checkout.
  const signedIn = Boolean(me);
  const addresses = useAddresses(signedIn && bagOpen && checkout);

  const count = (cartQuery.data?.items ?? []).reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = lineSubtotal(lines);
  const shipping = lines.length
    ? deliveryShippingAmount(deliveryMethod, destination, settings ?? NO_SHIPPING)
    : 0;
  const promoSavings = promo ? couponDiscountEstimate(promo, subtotal, shipping) : 0;
  const total = Math.max(0, subtotal - promoSavings + shipping);
  const isDelivery = deliveryMethod === DeliveryMethodValue.Delivery;

  useEffect(() => {
    if (!me) return;
    if (me.email) setEmail((value) => value || (me.email ?? ""));
    if (me.name) setName((value) => value || (me.name ?? ""));
  }, [me]);

  // Prefill the delivery details from the first saved address, unless the client already typed.
  useEffect(() => {
    const first = addresses.data?.[0];
    if (!first || addressTouched || savedAddressID) return;
    applySavedAddress(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addresses.data]);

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

  function applySavedAddress(saved: AddressResponse) {
    const place = destinationFor(saved);
    setSavedAddressID(saved.id);
    setName(saved.fullName ?? "");
    setPhone(saved.phoneNo ?? "");
    setAddress(saved.street ?? "");
    setCity(saved.city ?? "");
    setPostal(saved.postalCode ?? "");
    setDestination(place.destination);
    setCountry(place.country);
  }

  /** Any change to the delivery details means a new address is sent instead of the saved one. */
  function editAddress<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      setAddressTouched(true);
      setSavedAddressID(null);
    };
  }

  const cartChange = useMutation({
    mutationFn: async ({ line, quantity }: { line: CartLine; quantity: number }) =>
      quantity <= 0 ? cartApi.removeItem(line.itemID) : cartApi.setQuantity(line.itemID, quantity),
    onSuccess: (cart) => queryClient.setQueryData(queryKeys.cart, cart),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.cart }),
  });

  const undoRemove = useMutation({
    mutationFn: (line: CartLine) => cartApi.add(line.variantID, line.quantity),
    onSuccess: (cart) => queryClient.setQueryData(queryKeys.cart, cart),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.cart }),
  });

  function quantityChange(line: CartLine, amount: number) {
    const nextQuantity = line.quantity + amount;
    if (line.variant && nextQuantity > line.variant.stock) {
      toast.error("There are not enough pieces in stock.");
      return;
    }
    cartChange.mutate({ line, quantity: nextQuantity });
  }

  async function applyPromo() {
    const code = promoCode.trim();
    if (!code) return;
    setPromoChecking(true);
    try {
      const matches = await queryClient.fetchQuery({
        queryKey: queryKeys.couponSearch(code.toLowerCase()),
        queryFn: () => couponApi.search({ search: code, isActive: true, isExpired: false }),
      });
      const matched = matches.find(
        (coupon) => coupon.isActive && coupon.code?.toLowerCase() === code.toLowerCase(),
      );
      if (!matched) {
        setPromo(undefined);
        setPromoMessage("That code isn't available. Check the code and try again.");
        return;
      }
      setPromo(matched);
      setPromoMessage(
        subtotal < matched.minOrderAmount
          ? `${matched.code} applies to orders of ${money(matched.minOrderAmount)} or more.`
          : `${matched.code} applied`,
      );
    } catch (error) {
      setPromo(undefined);
      const { message, hint } = errorDetails(
        error,
        "We couldn't check that code. Please try again.",
      );
      setPromoMessage([message, hint].filter(Boolean).join(" "));
    } finally {
      setPromoChecking(false);
    }
  }

  const placeOrderMutation = useMutation({
    mutationFn: orderApi.place,
    onSuccess: (order) => {
      queryClient.setQueryData(queryKeys.cart, null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      void queryClient.invalidateQueries({ queryKey: queryKeys.myOrders });
      setPromo(undefined);
      setPromoCode("");
      setPromoMessage("");
      if (order.paymentUrl) {
        toast.success("Order placed. Taking you to Paystack to pay.");
        window.location.assign(order.paymentUrl);
        return;
      }
      setConfirmedEmail(email.trim().toLowerCase());
      setOrderComplete(shortId(order.id));
    },
    onError: (error) => setCheckoutError(error),
    meta: { inlineError: true },
  });

  function placeOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lines.length || placeOrderMutation.isPending) return;
    setCheckoutError(null);
    if (!signedIn && !isValidEmail(email)) {
      setCheckoutError("Please enter a valid email address for your order confirmation.");
      return;
    }
    if (
      isDelivery &&
      !savedAddressID &&
      (!name.trim() ||
        !phone.trim() ||
        !address.trim() ||
        (destination !== "Mombasa" && !city.trim()) ||
        (destination === "Outside Kenya" && !country))
    ) {
      setCheckoutError("Please complete the delivery details.");
      return;
    }
    if (isDelivery && !savedAddressID && !isValidPhone(phone)) {
      setCheckoutError("Enter the phone number with its country code, for example +254700000000.");
      return;
    }
    const deliveryAddress =
      isDelivery && !savedAddressID
        ? buildAddressAddRequest({
            fullName: name,
            phoneNo: phone,
            street: address,
            city: destination === "Mombasa" ? "Mombasa" : city,
            postalCode: postal,
            country: destination === "Outside Kenya" ? country : "Kenya",
          })
        : null;
    placeOrderMutation.mutate(
      buildOrderAddRequest({
        coupon: promo?.code ?? null,
        guestEmail: signedIn ? null : email,
        delivery: deliveryMethod,
        addressID: savedAddressID,
        address: deliveryAddress,
      }),
    );
  }

  const firstName = displayName(me).split(" ")[0];

  return (
    <header className="store-header">
      <div className="store-header__top">
        <Link to="/" className="store-wordmark" aria-label="Anzar's home">
          ANZAR'S
        </Link>
        <div className="store-header__edition">OBJECTS OF QUIET DISTINCTION</div>
        <div className="store-header__actions">
          <Button asChild variant="ghost" size="sm" className="header-action">
            <Link to="/account" aria-label={me ? "Your account" : "Sign in or create an account"}>
              <UserRound />
              <span className="hidden sm:inline">{me ? firstName : "Sign in"}</span>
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
              {/* A crash in the bag stays in the bag; the header and page keep working. */}
              <SectionBoundary name="bag" fallback={BagCrashed}>
                <RenderInBoundary>
                  {() =>
                    orderComplete ? (
                      <div className="flex min-h-[70vh] flex-col items-center justify-center text-center">
                        <div className="mb-5 flex size-14 items-center justify-center rounded-full bg-secondary text-foreground">
                          <Check />
                        </div>
                        <p className="eyebrow">ORDER RECEIVED</p>
                        <SheetTitle className="mt-3 text-3xl">Thank you.</SheetTitle>
                        <SheetDescription className="mt-3 max-w-sm">
                          Your order <strong>{orderComplete}</strong> is in our hands
                          {confirmedEmail ? (
                            <>
                              {" "}
                              for <strong>{confirmedEmail}</strong>
                            </>
                          ) : null}
                          . {signedIn ? "You can follow it any time from your account." : ""}
                        </SheetDescription>
                        <Button className="mt-7" onClick={() => setOrderComplete("")}>
                          Continue exploring
                        </Button>
                      </div>
                    ) : (
                      <>
                        <SheetHeader>
                          <SheetTitle>
                            {checkout ? "Secure checkout" : `Your bag · ${count}`}
                          </SheetTitle>
                          <SheetDescription>
                            {checkout
                              ? "A few details, then your order is placed."
                              : "Considered pieces, chosen by you."}
                          </SheetDescription>
                        </SheetHeader>
                        {!checkout ? (
                          <>
                            <div className="mt-7 space-y-5">
                              {bagLoading ? (
                                <p className="py-16 text-center text-sm text-muted-foreground">
                                  Gathering your pieces…
                                </p>
                              ) : bagError ? (
                                <div className="py-16 text-center">
                                  <FormError
                                    error={bagError}
                                    fallback="We couldn't load your bag."
                                  />
                                  <Button
                                    variant="outline"
                                    className="mt-4"
                                    onClick={() => void cartQuery.refetch()}
                                  >
                                    Try again
                                  </Button>
                                </div>
                              ) : lines.length === 0 ? (
                                <div className="py-16 text-center">
                                  <ShoppingBag className="mx-auto size-8 text-muted-foreground" />
                                  <p className="mt-4 font-serif text-xl">Your bag is waiting.</p>
                                  <p className="mt-2 text-sm text-muted-foreground">
                                    Discover something considered.
                                  </p>
                                </div>
                              ) : (
                                lines.map((line) => {
                                  const label = line.product?.name ?? "Piece";
                                  return (
                                    <div className="bag-line" key={line.itemID}>
                                      <img src={line.image} alt="" />
                                      <div className="min-w-0 flex-1">
                                        <p className="font-medium">{label}</p>
                                        <p className="mt-1 text-sm text-muted-foreground">
                                          {line.variant ? `${variantLabel(line.variant)} · ` : ""}
                                          {money(line.unitPrice)}
                                        </p>
                                        <div className="mt-3 flex items-center gap-2">
                                          <Button
                                            variant="outline"
                                            size="icon"
                                            aria-label={`Decrease ${label}`}
                                            onClick={() => quantityChange(line, -1)}
                                            disabled={cartChange.isPending}
                                          >
                                            <Minus />
                                          </Button>
                                          <span className="w-7 text-center text-sm">
                                            {line.quantity}
                                          </span>
                                          <Button
                                            variant="outline"
                                            size="icon"
                                            aria-label={`Increase ${label}`}
                                            onClick={() => quantityChange(line, 1)}
                                            disabled={
                                              cartChange.isPending ||
                                              (line.variant
                                                ? line.quantity >= line.variant.stock
                                                : false)
                                            }
                                          >
                                            <Plus />
                                          </Button>
                                        </div>
                                      </div>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Remove ${label}`}
                                        disabled={cartChange.isPending}
                                        onClick={() => {
                                          setRemovedLine(line);
                                          cartChange.mutate({ line, quantity: 0 });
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
                                  disabled={undoRemove.isPending}
                                  onClick={() => {
                                    undoRemove.mutate(removedLine);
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
                            {lines.length > 0 && !bagLoading && (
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
                                    <Button
                                      variant="outline"
                                      onClick={() => void applyPromo()}
                                      disabled={promoChecking}
                                    >
                                      {promoChecking ? "Checking…" : "Apply"}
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
                                  promo={promoSavings}
                                  shipping={shipping}
                                  total={total}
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
                                required={!signedIn}
                                readOnly={signedIn}
                                autoComplete="email"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                placeholder="you@example.com"
                              />
                              <FieldError error={checkoutError} name="guestEmail" />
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
                                  className={`fulfillment-choice ${!isDelivery ? "is-selected" : ""}`}
                                  aria-pressed={!isDelivery}
                                  onClick={() => setDeliveryMethod(DeliveryMethodValue.PickUp)}
                                >
                                  <span className="fulfillment-choice__top">
                                    <MapPin aria-hidden="true" />
                                    {!isDelivery && <Check aria-hidden="true" />}
                                  </span>
                                  <span className="fulfillment-choice__title">
                                    In Store Pick-up
                                  </span>
                                  <span className="fulfillment-choice__detail">
                                    Collect in {settings?.city ?? "store"}
                                  </span>
                                  <span className="fulfillment-choice__meta">No delivery fee</span>
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  className={`fulfillment-choice ${isDelivery ? "is-selected" : ""}`}
                                  aria-pressed={isDelivery}
                                  onClick={() => setDeliveryMethod(DeliveryMethodValue.Delivery)}
                                >
                                  <span className="fulfillment-choice__top">
                                    <MapPin aria-hidden="true" />
                                    {isDelivery && <Check aria-hidden="true" />}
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
                              {!isDelivery ? (
                                <div className="pickup-location" aria-label="Pickup location">
                                  <span className="pickup-location__icon">
                                    <MapPin aria-hidden="true" />
                                  </span>
                                  <div>
                                    <p className="eyebrow">PICKUP LOCATION</p>
                                    <p className="pickup-location__place">
                                      {[settings?.city, settings?.country]
                                        .filter(Boolean)
                                        .join(", ") || "Our store"}
                                    </p>
                                    {settings?.phoneNo && (
                                      <a
                                        className="pickup-location__phone"
                                        href={`tel:${settings.phoneNo}`}
                                      >
                                        {settings.phoneNo}
                                      </a>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <>
                                  {signedIn && addresses.isLoading && (
                                    <p className="text-sm text-muted-foreground">
                                      Loading your saved addresses…
                                    </p>
                                  )}
                                  {signedIn && addresses.error && (
                                    <p className="text-sm text-muted-foreground">
                                      Your saved addresses couldn't be loaded; enter the details
                                      below.
                                    </p>
                                  )}
                                  {(addresses.data?.length ?? 0) > 1 && (
                                    <div>
                                      <Label>Saved addresses</Label>
                                      <div
                                        className="country-options"
                                        role="group"
                                        aria-label="Saved addresses"
                                      >
                                        {addresses.data?.map((saved) => (
                                          <Button
                                            key={saved.id}
                                            type="button"
                                            variant="outline"
                                            className={`country-choice ${savedAddressID === saved.id ? "is-selected" : ""}`}
                                            aria-pressed={savedAddressID === saved.id}
                                            onClick={() => applySavedAddress(saved)}
                                          >
                                            {[saved.street, saved.city].filter(Boolean).join(", ")}
                                          </Button>
                                        ))}
                                      </div>
                                    </div>
                                  )}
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
                                        onClick={() => editAddress(setDestination)("Mombasa")}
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
                                        onClick={() =>
                                          editAddress(setDestination)("Other in Kenya")
                                        }
                                      >
                                        <span className="destination-choice__title">
                                          Other in Kenya
                                        </span>
                                        <span className="destination-choice__detail">
                                          Domestic delivery
                                        </span>
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        className={`destination-choice ${destination === "Outside Kenya" ? "is-selected" : ""}`}
                                        aria-pressed={destination === "Outside Kenya"}
                                        onClick={() => editAddress(setDestination)("Outside Kenya")}
                                      >
                                        <span className="destination-choice__title">
                                          Outside Kenya
                                        </span>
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
                                            onClick={() => editAddress(setCountry)(deliveryCountry)}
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
                                      maxLength={100}
                                      autoComplete="name"
                                      value={name}
                                      onChange={(event) => editAddress(setName)(event.target.value)}
                                    />
                                    <FieldError error={checkoutError} name="fullName" />
                                  </div>
                                  <div>
                                    <Label htmlFor="checkout-phone">Phone number</Label>
                                    <Input
                                      id="checkout-phone"
                                      type="tel"
                                      required
                                      autoComplete="tel"
                                      placeholder="+254700000000"
                                      value={phone}
                                      onChange={(event) =>
                                        editAddress(setPhone)(event.target.value)
                                      }
                                    />
                                    <FieldError error={checkoutError} name="phoneNo" />
                                  </div>
                                  <div>
                                    <Label htmlFor="checkout-address">Street address</Label>
                                    <Input
                                      id="checkout-address"
                                      required
                                      maxLength={200}
                                      autoComplete="street-address"
                                      value={address}
                                      onChange={(event) =>
                                        editAddress(setAddress)(event.target.value)
                                      }
                                    />
                                    <FieldError error={checkoutError} name="street" />
                                  </div>
                                  {destination !== "Mombasa" && (
                                    <div>
                                      <Label htmlFor="checkout-city">City</Label>
                                      <Input
                                        id="checkout-city"
                                        required
                                        maxLength={50}
                                        autoComplete="address-level2"
                                        value={city}
                                        onChange={(event) =>
                                          editAddress(setCity)(event.target.value)
                                        }
                                      />
                                      <FieldError error={checkoutError} name="city" />
                                    </div>
                                  )}
                                  <div>
                                    <Label htmlFor="checkout-postal">
                                      Postal code{" "}
                                      <span className="text-muted-foreground">(optional)</span>
                                    </Label>
                                    <Input
                                      id="checkout-postal"
                                      maxLength={50}
                                      autoComplete="postal-code"
                                      value={postal}
                                      onChange={(event) =>
                                        editAddress(setPostal)(event.target.value)
                                      }
                                    />
                                    <FieldError error={checkoutError} name="postalCode" />
                                  </div>
                                </>
                              )}
                            </section>
                            <section>
                              <p className="eyebrow mb-3">03 — PAYMENT</p>
                              <div className="rounded border border-border bg-muted/40 p-4">
                                <p className="font-medium">Paystack</p>
                                <p className="mt-1 text-sm text-muted-foreground">
                                  Payment is completed on Paystack. Card details are not collected
                                  here.
                                </p>
                              </div>
                            </section>
                            <FormError
                              error={checkoutError}
                              fields={[
                                "guestEmail",
                                "fullName",
                                "phoneNo",
                                "street",
                                "city",
                                "postalCode",
                              ]}
                            />
                            <PriceSummary
                              subtotal={subtotal}
                              promo={promoSavings}
                              shipping={shipping}
                              total={total}
                            />
                            <Button
                              type="submit"
                              className="w-full"
                              disabled={placeOrderMutation.isPending || !lines.length}
                            >
                              {placeOrderMutation.isPending
                                ? "Placing your order…"
                                : `Place order · ${money(total)}`}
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
                    )
                  }
                </RenderInBoundary>
              </SectionBoundary>
            </SheetContent>
          </Sheet>
        </div>
      </div>
      {activeCategory && (
        <nav className="store-nav" aria-label="Collections">
          <Link to="/" className="store-nav__link">
            All collections
          </Link>
          {(categories ?? []).map((category) => (
            <Link
              key={category.id}
              to="/collection/$category"
              params={{ category: category.id }}
              className={
                category.id === activeCategory ? "store-nav__link is-active" : "store-nav__link"
              }
              aria-current={category.id === activeCategory ? "page" : undefined}
            >
              {categoryName(category)}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

/** Bag totals are an estimate; the API computes the amount charged when the order is placed. */
function BagCrashed({ reset }: { error: unknown; reset: () => void }) {
  return (
    <div
      className="flex min-h-[60vh] flex-col items-center justify-center text-center"
      role="alert"
    >
      <p className="eyebrow">YOUR BAG</p>
      <SheetTitle className="mt-3 text-3xl">The bag didn't load.</SheetTitle>
      <SheetDescription className="mt-3 max-w-xs">
        Your pieces are still saved. Please try again.
      </SheetDescription>
      <Button className="mt-6" variant="outline" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}

function PriceSummary({
  subtotal,
  promo,
  shipping,
  total,
}: {
  subtotal: number;
  promo: number;
  shipping: number;
  total: number;
}) {
  return (
    <div className="mt-6 space-y-2 border-t border-border pt-4 text-sm">
      <SummaryLine label="Subtotal" value={money(subtotal)} />
      {promo > 0 && <SummaryLine label="Offer" value={`−${money(promo)}`} />}
      {shipping > 0 && <SummaryLine label="Shipping" value={money(shipping)} />}
      <SummaryLine label="Estimated total" value={money(total)} strong />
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
  const { data: settings } = useSettings();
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
        <a href={`mailto:${settings?.email ?? "atelier@anzars.example"}`}>Contact</a>
      </div>
      <span>© {new Date().getFullYear()} Anzar's</span>
    </footer>
  );
}
