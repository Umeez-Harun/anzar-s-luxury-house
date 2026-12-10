import { useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ArrowUpRight, PackageCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { StoreFooter, StoreHeader } from "@/components/StoreHeader";
import { useStore } from "@/components/StoreProvider";
import { effectivePrice, type Product } from "@/lib/store";

export const Route = createFileRoute("/collection/$category")({
  head: ({ params }) => ({
    meta: [
      { title: `Anzar's Collection — ${params.category}` },
      {
        name: "description",
        content: `Discover thoughtfully made pieces in the ${params.category} collection at Anzar's.`,
      },
      { property: "og:title", content: `Anzar's Collection — ${params.category}` },
      {
        property: "og:description",
        content: `Explore considered pieces from the Anzar's ${params.category} collection.`,
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CollectionPage,
});

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function CollectionPage() {
  const { category } = Route.useParams();
  const { data, setCart } = useStore();
  const [selected, setSelected] = useState<Product | null>(null);
  const collection = data.categories.find((item) => item.id === category);
  if (!collection) throw notFound();
  const products = data.products.filter(
    (product) => product.categoryId === category && !product.archived,
  );

  function add(product: Product, buyNow = false) {
    if (product.stock < 1) return;
    setCart((previous) => {
      const current = previous.find((line) => line.productId === product.id);
      if (current && current.quantity >= product.stock) {
        toast.error("There are not enough pieces in stock.");
        return previous;
      }
      toast.success(
        buyNow ? `${product.name} is ready in your bag.` : `${product.name} added to your bag.`,
      );
      return current
        ? previous.map((line) =>
            line.productId === product.id ? { ...line, quantity: line.quantity + 1 } : line,
          )
        : [...previous, { productId: product.id, quantity: 1 }];
    });
    if (buyNow)
      window.dispatchEvent(new CustomEvent("anzars:open-bag", { detail: { checkout: true } }));
  }

  return (
    <div className="store-shell">
      <StoreHeader />
      <main className="collection-main">
        <div className="collection-crumb">
          <Link to="/" className="back-link">
            <ArrowLeft /> All collections
          </Link>
          <span>/</span>
          <span>{collection.name}</span>
        </div>
        <section className="collection-intro">
          <p className="eyebrow">
            THE ANZAR'S COLLECTION · 0
            {data.categories.findIndex((item) => item.id === category) + 1}
          </p>
          <h1>{collection.name}</h1>
          <p>
            Pieces selected for their form, feeling, and lasting place in a considered wardrobe.
          </p>
          <span>
            {products.length} {products.length === 1 ? "PIECE" : "PIECES"}
          </span>
        </section>
        {products.length ? (
          <div className="product-grid">
            {products.map((product, index) => {
              const sale = effectivePrice(product) < product.price;
              return (
                <article className="product-card" key={product.id}>
                  <button
                    className="product-card__image"
                    onClick={() => setSelected(product)}
                    aria-label={`View ${product.name}`}
                  >
                    <img
                      src={product.image}
                      alt={product.name}
                      width={1024}
                      height={1024}
                      loading="lazy"
                    />
                    <span className="product-card__detail">
                      DISCOVER <ArrowUpRight />
                    </span>
                    {sale && <span className="product-card__sale">PRIVATE OFFER</span>}
                  </button>
                  <div className="product-card__info">
                    <div className="product-card__title-row">
                      <div>
                        <button className="product-card__name" onClick={() => setSelected(product)}>
                          {product.name}
                        </button>
                        <p>
                          {product.stock > 0
                            ? `In stock · ${product.stock} available`
                            : "Currently unavailable"}
                        </p>
                      </div>
                      <span className="product-card__number">0{index + 1}</span>
                    </div>
                    <div className="product-card__price">
                      <span>{money(effectivePrice(product), data.settings.currency)}</span>
                      {sale && <del>{money(product.price, data.settings.currency)}</del>}
                    </div>
                    {product.volumeDiscount && (
                      <p className="volume-note">
                        Orders of 10 or more pieces receive an automatic tier discount at checkout.
                      </p>
                    )}
                    <div className="product-card__actions">
                      <Button
                        variant="outline"
                        className="flex-1"
                        onClick={() => add(product)}
                        disabled={!product.stock}
                      >
                        Add to Bag
                      </Button>
                      <Button
                        className="flex-1"
                        onClick={() => add(product, true)}
                        disabled={!product.stock}
                      >
                        Buy Now
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-collection">
            <PackageCheck />
            <p>New pieces are on their way.</p>
            <Link to="/">
              Explore all collections <ArrowRight />
            </Link>
          </div>
        )}
        <div className="collection-return">
          <Link to="/">
            Discover another collection <ArrowRight />
          </Link>
        </div>
      </main>
      <StoreFooter />
      <Sheet
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-12 top-4 z-10"
            aria-label="Close product details"
            onClick={() => setSelected(null)}
          >
            <X />
          </Button>
          {selected && (
            <>
              <img
                className="product-detail__image"
                src={selected.image}
                alt={selected.name}
                width={1024}
                height={1024}
              />
              <SheetHeader className="mt-6">
                <p className="eyebrow">{collection.name}</p>
                <SheetTitle className="font-serif text-3xl">{selected.name}</SheetTitle>
                <SheetDescription>{selected.description}</SheetDescription>
              </SheetHeader>
              <div className="product-card__price mt-5">
                <span>{money(effectivePrice(selected), data.settings.currency)}</span>
                {effectivePrice(selected) < selected.price && (
                  <del>{money(selected.price, data.settings.currency)}</del>
                )}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {selected.stock > 0
                  ? `In stock · ${selected.stock} available`
                  : "Currently unavailable"}
              </p>
              {selected.volumeDiscount && (
                <p className="volume-note mt-4">
                  Orders of 10 or more pieces receive an automatic tier discount at checkout.
                </p>
              )}
              <div className="mt-7 grid grid-cols-2 gap-3">
                <Button variant="outline" onClick={() => add(selected)} disabled={!selected.stock}>
                  Add to Bag
                </Button>
                <Button onClick={() => add(selected, true)} disabled={!selected.stock}>
                  Buy Now
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
