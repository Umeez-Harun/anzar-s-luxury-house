import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { ArrowRight, ShoppingBag, Check, Minus, Plus, Trash2, Undo2, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { effectivePrice, lineSubtotal, promoDiscountTotal, validPromo, volumeDiscountTotal, type Order, type Promo } from "@/lib/store";
import { useStore } from "@/components/StoreProvider";
import { cardNumberValid, currentAccount, isValidEmail, PAYMENT_METHODS, type Account, type PaymentMethod } from "@/lib/accounts";

const money = (amount: number, currency = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);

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
  const [country, setCountry] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("Credit / Debit Card");
  const [cardName, setCardName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvc, setCardCvc] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [confirmedEmail, setConfirmedEmail] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const activeCategory = pathname.startsWith("/collection/") ? decodeURIComponent(pathname.split("/")[2] ?? "") : "";
  const [orderComplete, setOrderComplete] = useState("");
  const [removedLine, setRemovedLine] = useState<{ productId: string; quantity: number } | null>(null);
  const [bagOpen, setBagOpen] = useState(false);

  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = lineSubtotal(cart, data.products);
  const volumeSavings = volumeDiscountTotal(cart, data.products);
  const promoSavings = promoDiscountTotal(subtotal - volumeSavings, promo);
  const shipping = cart.length ? data.settings.shippingFee : 0;
  const tax = Math.max(0, (subtotal - volumeSavings - promoSavings) * 0.08);
  const total = subtotal - volumeSavings - promoSavings + shipping + tax;

  useEffect(() => {
    const sync = () => {
      const signedIn = currentAccount();
      setAccount(signedIn);
      if (signedIn) { setEmail((value) => value || signedIn.email); setName((value) => value || signedIn.name); }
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
          ? previous.map((line) => line.productId === productId ? { ...line, quantity: nextQuantity } : line)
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
    if (!isValidEmail(email)) { setCheckoutError("Please enter a valid email — your confirmation is sent there."); return; }
    if (payment === "Credit / Debit Card") {
      if (!cardName.trim() || !cardNumberValid(cardNumber) || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim()) || !/^\d{3,4}$/.test(cardCvc.trim())) { setCheckoutError("Please check your card details."); return; }
    }
    const order: Order = {
      id: `AZ-${Date.now().toString().slice(-7)}`,
      createdAt: new Date().toISOString(),
      status: "Pending",
      email: email.trim().toLowerCase(),
      name,
      ...(account ? { accountId: account.id } : {}),
      address: `${address}, ${city}, ${postal}, ${country}`,
      items: cart.flatMap((line) => {
        const product = data.products.find((item) => item.id === line.productId);
        return product ? [{ productId: product.id, name: product.name, quantity: line.quantity, unitPrice: effectivePrice(product) }] : [];
      }),
      subtotal,
      volumeDiscount: volumeSavings,
      promoDiscount: promoSavings,
      shipping,
      tax,
      total,
      ...(promo ? { promoCode: promo.code } : {}),
      payment: payment === "Credit / Debit Card" ? `Card ···· ${cardNumber.replace(/\s+/g, "").slice(-4)}` : payment,
    };
    setData((previous) => ({
      ...previous,
      orders: [order, ...previous.orders],
      promos: promo ? previous.promos.map((item) => item.id === promo.id ? { ...item, used: item.used + 1 } : item) : previous.promos,
      products: previous.products.map((product) => {
        const line = cart.find((item) => item.productId === product.id);
        return line ? { ...product, stock: Math.max(0, product.stock - line.quantity) } : product;
      }),
    }));
    try {
      window.localStorage.setItem("anzars-customer-details", JSON.stringify({ email, name, address, city, postal, country }));
    } catch { /* customer details stay in the current session */ }
    setCart([]);
    setPromo(undefined);
    setCardNumber(""); setCardCvc(""); setCardExpiry("");
    setConfirmedEmail(order.email);
    setOrderComplete(order.id);
    toast.success("Your order has been placed.");
  }

  return (
    <header className="store-header">
      <div className="store-header__top">
        <Link to="/" className="store-wordmark" aria-label="Anzar's home">ANZAR'S</Link>
        <div className="store-header__edition">OBJECTS OF QUIET DISTINCTION</div>
        <div className="store-header__actions">
          <Button asChild variant="ghost" size="sm" className="header-action"><Link to="/account" aria-label={account ? "Your account" : "Sign in or create an account"}><UserRound /><span className="hidden sm:inline">{account ? account.name.split(" ")[0] : "Sign in"}</span></Link></Button>
          <Sheet open={bagOpen} onOpenChange={(open) => { setBagOpen(open); if (open) { setCheckout(false); setOrderComplete(""); } }}>
            <SheetTrigger asChild><Button variant="ghost" size="sm" className="header-action bag-trigger" aria-label={`Open bag, ${count} items`}><ShoppingBag /><span className="hidden sm:inline">Bag</span><span className="bag-count">{count}</span></Button></SheetTrigger>
            <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
              {orderComplete ? <div className="flex min-h-[70vh] flex-col items-center justify-center text-center"><div className="mb-5 flex size-14 items-center justify-center rounded-full bg-secondary text-foreground"><Check /></div><p className="eyebrow">ORDER RECEIVED</p><SheetTitle className="mt-3 text-3xl">Thank you.</SheetTitle><SheetDescription className="mt-3 max-w-sm">Your order <strong>{orderComplete}</strong> is in our hands. A confirmation has been sent to <strong>{confirmedEmail}</strong>. You can follow it any time from your account.</SheetDescription><Button className="mt-7" onClick={() => setOrderComplete("")}>Continue exploring</Button></div> : <>
                <SheetHeader><SheetTitle>{checkout ? "Secure checkout" : `Your bag · ${count}`}</SheetTitle><SheetDescription>{checkout ? "A few details, then your order is placed." : "Considered pieces, chosen by you."}</SheetDescription></SheetHeader>
                {!checkout ? <>
                  <div className="mt-7 space-y-5">{cart.length === 0 ? <div className="py-16 text-center"><ShoppingBag className="mx-auto size-8 text-muted-foreground" /><p className="mt-4 font-serif text-xl">Your bag is waiting.</p><p className="mt-2 text-sm text-muted-foreground">Discover something considered.</p></div> : cart.map((line) => {
                    const product = data.products.find((item) => item.id === line.productId);
                    if (!product) return null;
                    return <div className="bag-line" key={line.productId}><img src={product.image} alt="" /><div className="min-w-0 flex-1"><p className="font-medium">{product.name}</p><p className="mt-1 text-sm text-muted-foreground">{money(effectivePrice(product), data.settings.currency)}</p><div className="mt-3 flex items-center gap-2"><Button variant="outline" size="icon" aria-label={`Decrease ${product.name}`} onClick={() => quantityChange(product.id, -1)}><Minus /></Button><span className="w-7 text-center text-sm">{line.quantity}</span><Button variant="outline" size="icon" aria-label={`Increase ${product.name}`} onClick={() => quantityChange(product.id, 1)} disabled={line.quantity >= product.stock}><Plus /></Button></div></div><Button variant="ghost" size="icon" aria-label={`Remove ${product.name}`} onClick={() => { setRemovedLine(line); setCart((previous) => previous.filter((item) => item.productId !== line.productId)); }}><Trash2 /></Button></div>;
                  })}</div>
                  {removedLine && <div className="mt-5 flex items-center justify-between border-y border-border py-3 text-sm"><span>Piece removed from your bag.</span><Button variant="ghost" size="sm" onClick={() => { const product = data.products.find((item) => item.id === removedLine.productId); if (product && product.stock >= removedLine.quantity) setCart((previous) => [...previous, removedLine]); setRemovedLine(null); }}><Undo2 /> Undo</Button><Button variant="ghost" size="icon" aria-label="Dismiss undo" onClick={() => setRemovedLine(null)}><X /></Button></div>}
                  {cart.length > 0 && <><div className="mt-7 border-t border-border pt-5"><Label htmlFor="promo-code">A private offer</Label><div className="mt-2 flex gap-2"><Input id="promo-code" placeholder="Enter code" value={promoCode} onChange={(event) => setPromoCode(event.target.value)} /><Button variant="outline" onClick={applyPromo}>Apply</Button></div>{promoMessage && <p className={`mt-2 text-sm ${promo ? "text-foreground" : "text-destructive"}`}>{promoMessage}</p>}</div><PriceSummary subtotal={subtotal} volume={volumeSavings} promo={promoSavings} shipping={shipping} tax={tax} total={total} currency={data.settings.currency} /><Button className="mt-5 w-full" onClick={() => setCheckout(true)}>Continue to checkout <ArrowRight /></Button></>}
                </> : <form className="mt-7 space-y-5" onSubmit={placeOrder}>
                  <section><p className="eyebrow mb-3">01 — CONTACT</p><Label htmlFor="checkout-email">Email address</Label><Input id="checkout-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></section>
                  <section className="space-y-3"><p className="eyebrow mb-3">02 — DELIVERY</p><div><Label htmlFor="checkout-name">Full name</Label><Input id="checkout-name" required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></div><div><Label htmlFor="checkout-address">Street address</Label><Input id="checkout-address" required autoComplete="street-address" value={address} onChange={(event) => setAddress(event.target.value)} /></div><div className="grid grid-cols-2 gap-3"><div><Label htmlFor="checkout-city">City</Label><Input id="checkout-city" required autoComplete="address-level2" value={city} onChange={(event) => setCity(event.target.value)} /></div><div><Label htmlFor="checkout-postal">Postal code</Label><Input id="checkout-postal" required autoComplete="postal-code" value={postal} onChange={(event) => setPostal(event.target.value)} /></div></div><div><Label htmlFor="checkout-country">Country</Label><Input id="checkout-country" required autoComplete="country-name" value={country} onChange={(event) => setCountry(event.target.value)} /></div></section>
                  <section><p className="eyebrow mb-3">03 — PAYMENT</p><div className="payment-options" role="radiogroup" aria-label="Payment method">{PAYMENT_METHODS.map((method) => <button key={method} type="button" role="radio" aria-checked={payment === method} className={payment === method ? "payment-option is-active" : "payment-option"} onClick={() => setPayment(method)}><span className="payment-option__dot" /><span>{method}</span></button>)}</div>
                    {payment === "Credit / Debit Card" && <div className="mt-4 space-y-3"><div><Label htmlFor="card-name">Name on card</Label><Input id="card-name" autoComplete="cc-name" value={cardName} onChange={(event) => setCardName(event.target.value)} /></div><div><Label htmlFor="card-number">Card number</Label><Input id="card-number" inputMode="numeric" autoComplete="cc-number" placeholder="1234 5678 9012 3456" value={cardNumber} onChange={(event) => setCardNumber(event.target.value.replace(/[^\d ]/g, "").slice(0, 23))} /></div><div className="grid grid-cols-2 gap-3"><div><Label htmlFor="card-expiry">Expiry (MM/YY)</Label><Input id="card-expiry" autoComplete="cc-exp" placeholder="08/29" value={cardExpiry} onChange={(event) => setCardExpiry(event.target.value.slice(0, 5))} /></div><div><Label htmlFor="card-cvc">Security code</Label><Input id="card-cvc" inputMode="numeric" autoComplete="cc-csc" value={cardCvc} onChange={(event) => setCardCvc(event.target.value.replace(/\D/g, "").slice(0, 4))} /></div></div></div>}
                    {(payment === "Stripe" || payment === "PayPal") && <p className="mt-3 text-sm text-muted-foreground">You'll confirm payment with {payment} after placing your order.</p>}
                    {payment === "Wire / Invoice" && <p className="mt-3 text-sm text-muted-foreground">Bank details are sent with your confirmation email.</p>}
                    <p className="mt-2 text-xs text-muted-foreground">Payment is simulated in this preview — no money is taken.</p></section>
                  {checkoutError && <p className="text-sm text-destructive" role="alert">{checkoutError}</p>}
                  <PriceSummary subtotal={subtotal} volume={volumeSavings} promo={promoSavings} shipping={shipping} tax={tax} total={total} currency={data.settings.currency} />
                  <Button type="submit" className="w-full">Place order · {money(total, data.settings.currency)}</Button><Button type="button" variant="ghost" className="w-full" onClick={() => setCheckout(false)}>Return to bag</Button>
                </form>}
              </>}
            </SheetContent>
          </Sheet>
        </div>
      </div>
      {activeCategory && <nav className="store-nav" aria-label="Collections"><Link to="/" className="store-nav__link">All collections</Link>{data.categories.map((category) => <Link key={category.id} to="/collection/$category" params={{ category: category.id }} className={category.id === activeCategory ? "store-nav__link is-active" : "store-nav__link"} aria-current={category.id === activeCategory ? "page" : undefined}>{category.name}</Link>)}</nav>}
    </header>
  );
}

function PriceSummary({ subtotal, volume, promo, shipping, tax, total, currency }: { subtotal: number; volume: number; promo: number; shipping: number; tax: number; total: number; currency: string }) {
  return <div className="mt-6 space-y-2 border-t border-border pt-4 text-sm"><SummaryLine label="Subtotal" value={money(subtotal, currency)} />{volume > 0 && <SummaryLine label="Volume saving" value={`−${money(volume, currency)}`} />}{promo > 0 && <SummaryLine label="Offer" value={`−${money(promo, currency)}`} />}{shipping > 0 && <SummaryLine label="Shipping" value={money(shipping, currency)} />}<SummaryLine label="Estimated tax" value={money(tax, currency)} /><SummaryLine label="Total" value={money(total, currency)} strong /></div>;
}

function SummaryLine({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div className={`flex justify-between gap-3 ${strong ? "border-t border-border pt-3 text-base font-medium" : "text-muted-foreground"}`}><span>{label}</span><span className="text-foreground">{value}</span></div>;
}

export function StoreFooter() {
  const navigate = useNavigate();
  return <footer className="store-footer"><Link to="/" className="footer-wordmark">ANZAR'S</Link><p>Objects of quiet distinction.</p><div className="store-footer__links"><Link to="/">Our story</Link><button onClick={() => { void navigate({ to: "/admin" }); }}>Atelier access</button><a href="mailto:atelier@anzars.example">Contact</a></div><span>© {new Date().getFullYear()} Anzar's</span></footer>;
}