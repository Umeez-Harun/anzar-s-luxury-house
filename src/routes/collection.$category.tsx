import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ArrowUpRight, PackageCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { StoreFooter, StoreHeader } from "@/components/StoreHeader";
import { NotFoundContent } from "@/components/ErrorScreen";
import { FormError } from "@/components/ErrorText";
import { queryKeys, useAddToCart, useCategories, useCategoryProducts } from "@/lib/api/queries";
import type { CartResponse, ProductResponse, VariantResponse } from "@/lib/api/types";
import {
  categoryImage,
  categoryName,
  effectivePrice,
  formatMoney as money,
  inStockVariants,
  isOnOffer,
  productImage,
  totalStock,
  variantLabel,
} from "@/lib/catalog";

export const Route = createFileRoute("/collection/$category")({
  head: () => ({
    meta: [
      { title: "Anzar's Collection" },
      {
        name: "description",
        content: "Discover thoughtfully made pieces in this collection at Anzar's.",
      },
      { property: "og:title", content: "Anzar's Collection" },
      {
        property: "og:description",
        content: "Explore considered pieces from an Anzar's collection.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CollectionPage,
});

function CollectionPage() {
  const { category } = Route.useParams();
  const queryClient = useQueryClient();
  const categoriesQuery = useCategories();
  const productsQuery = useCategoryProducts(category);
  const addToCart = useAddToCart();
  const [selected, setSelected] = useState<ProductResponse | null>(null);
  const [selectedVariantID, setSelectedVariantID] = useState<string | null>(null);

  const categories = categoriesQuery.data ?? [];
  const collectionIndex = categories.findIndex((item) => item.id === category);
  const collection = collectionIndex >= 0 ? categories[collectionIndex] : undefined;
  const fallbackImage = categoryImage(
    collection ?? { imageUrl: null },
    Math.max(0, collectionIndex),
  );
  const products = productsQuery.data ?? [];

  function open(product: ProductResponse) {
    const available = inStockVariants(product);
    setSelectedVariantID(available.length === 1 ? (available[0]?.id ?? null) : null);
    setSelected(product);
  }

  function add(product: ProductResponse, variant: VariantResponse | undefined, buyNow = false) {
    if (!variant) {
      // Several sizes or colours: the client chooses one in the detail sheet first.
      open(product);
      if (inStockVariants(product).length > 1) toast("Choose a size and colour first.");
      return;
    }
    const cart = queryClient.getQueryData<CartResponse | null>(queryKeys.cart);
    const inBag = cart?.items?.find((item) => item.productVariantID === variant.id)?.quantity ?? 0;
    if (inBag + 1 > variant.stock) {
      toast.error("There are not enough pieces in stock.");
      return;
    }
    addToCart.mutate(
      { product, variant, quantity: 1 },
      {
        onSuccess: () => {
          toast.success(
            buyNow ? `${product.name} is ready in your bag.` : `${product.name} added to your bag.`,
          );
          if (buyNow)
            window.dispatchEvent(
              new CustomEvent("anzars:open-bag", { detail: { checkout: true } }),
            );
        },
      },
    );
  }

  /** The variant used by the card buttons: only when there is exactly one to choose. */
  function onlyVariant(product: ProductResponse) {
    const available = inStockVariants(product);
    return available.length === 1 ? available[0] : undefined;
  }

  const selectedVariant = selected?.variants?.find((variant) => variant.id === selectedVariantID);
  const loading = categoriesQuery.isLoading || productsQuery.isLoading;
  const error = categoriesQuery.error ?? productsQuery.error;
  // The collection list loaded and this id isn't in it: an unknown URL, not a failed load.
  const missing = categoriesQuery.isSuccess && !collection;

  return (
    <div className="store-shell">
      <StoreHeader />
      <main className="collection-main">
        <div className="collection-crumb">
          <Link to="/" className="back-link">
            <ArrowLeft /> All collections
          </Link>
          <span>/</span>
          <span>{collection ? categoryName(collection) : "…"}</span>
        </div>
        {loading ? (
          <section className="collection-intro">
            <p className="eyebrow">THE ANZAR'S COLLECTION</p>
            <p>Opening the collection…</p>
          </section>
        ) : missing ? (
          <NotFoundContent
            title="This collection isn't here."
            text="It may have been retired, or the link may be incomplete. The other collections are waiting."
          />
        ) : error ? (
          <div className="empty-collection">
            <PackageCheck />
            <FormError error={error} fallback="This collection couldn't be loaded." />
            <Button
              variant="outline"
              onClick={() => {
                void categoriesQuery.refetch();
                void productsQuery.refetch();
              }}
            >
              Try again
            </Button>
          </div>
        ) : !collection ? null : (
          <>
            <section className="collection-intro">
              <p className="eyebrow">THE ANZAR'S COLLECTION · 0{collectionIndex + 1}</p>
              <h1>{categoryName(collection)}</h1>
              <p>
                {collection.description?.trim() ||
                  "Pieces selected for their form, feeling, and lasting place in a considered wardrobe."}
              </p>
              <span>
                {products.length} {products.length === 1 ? "PIECE" : "PIECES"}
              </span>
            </section>
            {products.length ? (
              <div className="product-grid">
                {products.map((product, index) => {
                  const sale = isOnOffer(product);
                  const stock = totalStock(product);
                  const name = product.name ?? "Piece";
                  return (
                    <article className="product-card" key={product.id}>
                      <button
                        className="product-card__image"
                        onClick={() => open(product)}
                        aria-label={`View ${name}`}
                      >
                        <img
                          src={productImage(product, fallbackImage)}
                          alt={name}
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
                            <button className="product-card__name" onClick={() => open(product)}>
                              {name}
                            </button>
                            <p>
                              {stock > 0
                                ? `In stock · ${stock} available`
                                : "Currently unavailable"}
                            </p>
                          </div>
                          <span className="product-card__number">0{index + 1}</span>
                        </div>
                        <div className="product-card__price">
                          <span>{money(effectivePrice(product))}</span>
                          {sale && <del>{money(product.unitPrice)}</del>}
                        </div>
                        <div className="product-card__actions">
                          <Button
                            variant="outline"
                            className="flex-1"
                            onClick={() => add(product, onlyVariant(product))}
                            disabled={!stock || addToCart.isPending}
                          >
                            Add to Bag
                          </Button>
                          <Button
                            className="flex-1"
                            onClick={() => add(product, onlyVariant(product), true)}
                            disabled={!stock || addToCart.isPending}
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
          </>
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
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelected(null);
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
                src={productImage(selected, fallbackImage)}
                alt={selected.name ?? ""}
                width={1024}
                height={1024}
              />
              <SheetHeader className="mt-6">
                <p className="eyebrow">{categoryName(collection)}</p>
                <SheetTitle className="font-serif text-3xl">{selected.name}</SheetTitle>
                <SheetDescription>{selected.description}</SheetDescription>
              </SheetHeader>
              <div className="product-card__price mt-5">
                <span>{money(effectivePrice(selected))}</span>
                {isOnOffer(selected) && <del>{money(selected.unitPrice)}</del>}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {selectedVariant
                  ? selectedVariant.stock > 0
                    ? `In stock · ${selectedVariant.stock} available`
                    : "Currently unavailable"
                  : totalStock(selected) > 0
                    ? `In stock · ${totalStock(selected)} available`
                    : "Currently unavailable"}
              </p>
              {(selected.variants?.length ?? 0) > 0 && (
                <div className="mt-5">
                  <Label>Size and colour</Label>
                  <div className="country-options" role="group" aria-label="Size and colour">
                    {selected.variants?.map((variant) => (
                      <Button
                        key={variant.id}
                        type="button"
                        variant="outline"
                        className={`country-choice ${selectedVariantID === variant.id ? "is-selected" : ""}`}
                        aria-pressed={selectedVariantID === variant.id}
                        disabled={variant.stock < 1}
                        onClick={() => setSelectedVariantID(variant.id)}
                      >
                        {variantLabel(variant)}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-7 grid grid-cols-2 gap-3">
                <Button
                  variant="outline"
                  onClick={() => add(selected, selectedVariant)}
                  disabled={!selectedVariant || selectedVariant.stock < 1 || addToCart.isPending}
                >
                  Add to Bag
                </Button>
                <Button
                  onClick={() => {
                    add(selected, selectedVariant, true);
                    setSelected(null);
                  }}
                  disabled={!selectedVariant || selectedVariant.stock < 1 || addToCart.isPending}
                >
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
