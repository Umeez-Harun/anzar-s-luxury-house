import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmAction, Field, LoadState } from "@/components/admin/shared";
import { FormError } from "@/components/ErrorText";
import { toastError } from "@/lib/notify";
import { imageApi, productApi, variantApi } from "@/lib/api/endpoints";
import { invalidateCatalogue, primeProductCache, queryKeys, useProduct } from "@/lib/api/queries";
import type { CategoryResponse, ProductResponse, VariantResponse } from "@/lib/api/types";
import { categoryName } from "@/lib/catalog";
import { resolveApiAssetUrl } from "@/lib/config";
import {
  buildImageAddRequest,
  buildProductAddRequest,
  buildProductOfferRequest,
  buildVariantAddRequest,
  buildVariantUpdateRequest,
} from "@/lib/contracts";

type Step = "details" | "variants" | "images";

function isoDay(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

/**
 * One flow for a product: details → variants → images. Creating keeps the id the API returns, so
 * the variant and image steps never ask which product they belong to. Editing opens the same flow.
 */
export function ProductFlow({
  productID: initialID,
  archived = false,
  categories,
  fallbackImage,
  onClose,
}: {
  productID: string | null;
  archived?: boolean;
  categories: CategoryResponse[];
  fallbackImage: string;
  onClose: () => void;
}) {
  const [productID, setProductID] = useState<string | null>(initialID);
  const [step, setStep] = useState<Step>("details");
  const productQuery = useProduct(productID);
  const product = productQuery.data;
  const editing = Boolean(initialID);

  return (
    <div className="admin-form">
      <div className="admin-form__heading">
        <div>
          <p className="eyebrow">{editing ? "EDIT PIECE" : "NEW PIECE"}</p>
          <h3>{product?.name ?? (editing ? "Update product" : "Add a product")}</h3>
        </div>
        <Button type="button" variant="ghost" onClick={onClose}>
          {productID ? "Done" : "Cancel"}
        </Button>
      </div>
      <Tabs value={step} onValueChange={(value) => setStep(value as Step)}>
        <TabsList>
          <TabsTrigger value="details">1 · Details</TabsTrigger>
          <TabsTrigger value="variants" disabled={!productID}>
            2 · Variants{product ? ` (${product.variants?.length ?? 0})` : ""}
          </TabsTrigger>
          <TabsTrigger value="images" disabled={!productID}>
            3 · Images{product ? ` (${product.images?.length ?? 0})` : ""}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="details">
          {productID && !product ? (
            <LoadState
              loading={productQuery.isLoading}
              error={productQuery.error}
              onRetry={() => void productQuery.refetch()}
              loadingText="Loading the piece…"
            />
          ) : (
            <DetailsStep
              key={product?.id ?? "new"}
              product={product}
              archived={archived}
              categories={categories}
              onCreated={(created) => {
                setProductID(created.id);
                setStep("variants");
              }}
              onArchived={onClose}
            />
          )}
        </TabsContent>
        <TabsContent value="variants">
          {product ? (
            <VariantsStep product={product} onNext={() => setStep("images")} />
          ) : (
            <LoadState
              loading={productQuery.isLoading}
              error={productQuery.error}
              onRetry={() => void productQuery.refetch()}
            />
          )}
        </TabsContent>
        <TabsContent value="images">
          {product ? (
            <ImagesStep product={product} fallbackImage={fallbackImage} onDone={onClose} />
          ) : (
            <LoadState
              loading={productQuery.isLoading}
              error={productQuery.error}
              onRetry={() => void productQuery.refetch()}
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function DetailsStep({
  product,
  archived,
  categories,
  onCreated,
  onArchived,
}: {
  product: ProductResponse | undefined;
  archived: boolean;
  categories: CategoryResponse[];
  onCreated: (product: ProductResponse) => void;
  onArchived: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(product?.name ?? "");
  const [categoryID, setCategoryID] = useState(product?.categoryID ?? categories[0]?.id ?? "");
  const [unitPrice, setUnitPrice] = useState(product ? String(product.unitPrice) : "");
  const [wholeSalePrice, setWholeSalePrice] = useState(
    product ? String(product.wholeSalePrice) : "",
  );
  const [salePrice, setSalePrice] = useState(
    product?.salePrice !== null && product?.salePrice !== undefined
      ? String(product.salePrice)
      : "",
  );
  const [offerStart, setOfferStart] = useState(product?.offerStart?.slice(0, 10) ?? isoDay());
  const [offerEnd, setOfferEnd] = useState(product?.offerEnd?.slice(0, 10) ?? isoDay(30));
  const [description, setDescription] = useState(product?.description ?? "");
  const [archive, setArchive] = useState(archived);
  const [error, setError] = useState<unknown>(null);

  const save = useMutation({
    mutationFn: async () => {
      const request = buildProductAddRequest({
        name,
        description,
        unitPrice: Number(unitPrice),
        wholeSalePrice: Number(wholeSalePrice),
        categoryID,
      });
      let saved = product
        ? await productApi.update(product.id, request)
        : await productApi.add(request);
      const sale = salePrice.trim() ? Number(salePrice) : null;
      const offerChanged =
        sale !== null &&
        (sale !== product?.salePrice ||
          offerStart !== product?.offerStart?.slice(0, 10) ||
          offerEnd !== product?.offerEnd?.slice(0, 10));
      if (offerChanged && sale !== null) {
        saved = await productApi.setOffer(
          saved.id,
          buildProductOfferRequest(sale, offerStart, offerEnd),
        );
      } else if (sale === null && product?.salePrice !== null && product?.salePrice !== undefined) {
        saved = await productApi.removeOffer(saved.id);
      }
      if (product && archive !== archived) {
        if (archive) await productApi.remove(product.id);
        else await productApi.restore(product.id);
      }
      return saved;
    },
    onSuccess: (saved) => {
      primeProductCache(queryClient, saved);
      invalidateCatalogue(queryClient, saved.id);
      if (!product) {
        toast.success(`${saved.name} created. Add its variants next.`);
        onCreated(saved);
      } else if (archive !== archived) {
        toast.success(archive ? `${saved.name} archived.` : `${saved.name} restored.`);
        onArchived();
      } else {
        toast.success(`${saved.name} saved.`);
      }
    },
    onError: (saveError) => setError(saveError),
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!name.trim() || !description.trim()) {
      setError("Enter a name and a description.");
      return;
    }
    if (!categoryID) {
      setError("Create a collection first, then add pieces to it.");
      return;
    }
    if (!(Number(unitPrice) >= 0.01) || !(Number(wholeSalePrice) >= 0.01)) {
      setError("Prices must be at least 0.01.");
      return;
    }
    if (salePrice.trim()) {
      if (!(Number(salePrice) >= 0.01)) {
        setError("The sale price must be at least 0.01.");
        return;
      }
      if (!offerStart || !offerEnd || offerEnd < offerStart) {
        setError("Choose an offer start and an end date on or after it.");
        return;
      }
    }
    save.mutate();
  }

  return (
    <form onSubmit={submit}>
      <div className="admin-form__grid">
        <Field label="Product name" error={error} name="name">
          <Input required value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Collection" error={error} name="categoryID">
          <select
            required
            value={categoryID}
            onChange={(event) => setCategoryID(event.target.value)}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {categoryName(category)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Regular price" error={error} name="unitPrice">
          <Input
            required
            min="0.01"
            step="0.01"
            type="number"
            value={unitPrice}
            onChange={(event) => setUnitPrice(event.target.value)}
          />
        </Field>
        <Field label="Wholesale price" error={error} name="wholeSalePrice">
          <Input
            required
            min="0.01"
            step="0.01"
            type="number"
            value={wholeSalePrice}
            onChange={(event) => setWholeSalePrice(event.target.value)}
          />
        </Field>
        <Field label="Sale price (optional)" error={error} name="salePrice">
          <Input
            min="0.01"
            step="0.01"
            type="number"
            value={salePrice}
            onChange={(event) => setSalePrice(event.target.value)}
          />
        </Field>
        <Field label="Description" error={error} name="description">
          <Input
            required
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        {salePrice.trim() && (
          <>
            <Field label="Offer starts" error={error} name="offerStart">
              <Input
                required
                type="date"
                value={offerStart}
                onChange={(event) => setOfferStart(event.target.value)}
              />
            </Field>
            <Field label="Offer ends" error={error} name="offerEnd">
              <Input
                required
                type="date"
                value={offerEnd}
                onChange={(event) => setOfferEnd(event.target.value)}
              />
            </Field>
          </>
        )}
      </div>
      {product && (
        <label className="admin-check">
          <input
            type="checkbox"
            checked={archive}
            onChange={(event) => setArchive(event.target.checked)}
          />
          <span>Archive this product</span>
        </label>
      )}
      <FormError
        error={error}
        fields={[
          "name",
          "categoryID",
          "unitPrice",
          "wholeSalePrice",
          "salePrice",
          "description",
          "offerStart",
          "offerEnd",
        ]}
      />
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? "Saving…" : product ? "Save product" : "Create and add variants"}{" "}
        {product ? <Check /> : <ChevronRight />}
      </Button>
    </form>
  );
}

function VariantsStep({ product, onNext }: { product: ProductResponse; onNext: () => void }) {
  const queryClient = useQueryClient();
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [stock, setStock] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const variants = product.variants ?? [];

  const refresh = () => invalidateCatalogue(queryClient, product.id);

  const addVariant = useMutation({
    mutationFn: () => variantApi.add(buildVariantAddRequest(product.id, size, color, stock)),
    onSuccess: (variant) => {
      queryClient.setQueryData<ProductResponse>(queryKeys.product(product.id), (previous) =>
        previous ? { ...previous, variants: [...(previous.variants ?? []), variant] } : previous,
      );
      refresh();
      setSize("");
      setColor("");
      setStock(0);
      toast.success(`Variant ${size.trim()} · ${color.trim()} added.`);
    },
    onError: (addError) => setError(addError),
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!size.trim() || !color.trim()) {
      setError("Enter a size and a colour.");
      return;
    }
    addVariant.mutate();
  }

  return (
    <div>
      <div className="admin-table-wrap mt-4">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Size</th>
              <th>Colour</th>
              <th>Stock</th>
              <th>Restock</th>
              <th>Manage</th>
            </tr>
          </thead>
          <tbody>
            {variants.map((variant) => (
              <VariantRow key={variant.id} variant={variant} onChanged={refresh} />
            ))}
          </tbody>
        </table>
        {variants.length === 0 && (
          <p className="admin-empty">No variants yet. Add the first size and colour below.</p>
        )}
      </div>
      <form onSubmit={submit}>
        <p className="eyebrow mt-6">ADD VARIANT</p>
        <div className="admin-form__grid">
          <Field label="Size" error={error} name="size">
            <Input
              required
              maxLength={3}
              placeholder="M"
              value={size}
              onChange={(event) => setSize(event.target.value)}
            />
          </Field>
          <Field label="Color" error={error} name="color">
            <Input
              required
              maxLength={30}
              placeholder="Black"
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
          </Field>
          <Field label="Stock quantity" error={error} name="stock">
            <Input
              required
              type="number"
              min="0"
              max="10000"
              step="1"
              value={stock}
              onChange={(event) =>
                setStock(Math.min(10000, Math.max(0, Math.trunc(Number(event.target.value)))))
              }
            />
          </Field>
        </div>
        <FormError error={error} fields={["size", "color", "stock", "productID"]} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={addVariant.isPending}>
            <Plus /> {addVariant.isPending ? "Adding…" : "Add variant"}
          </Button>
          <Button type="button" variant="outline" onClick={onNext}>
            Continue to images <ChevronRight />
          </Button>
        </div>
        <p className="admin-help">
          Variants are added to {product.name}. Sizes take up to 3 characters.
        </p>
      </form>
    </div>
  );
}

function VariantRow({ variant, onChanged }: { variant: VariantResponse; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [size, setSize] = useState(variant.size ?? "");
  const [color, setColor] = useState(variant.color ?? "");
  const [restock, setRestock] = useState(0);

  const update = useMutation({
    mutationFn: () => variantApi.update(variant.id, buildVariantUpdateRequest(size, color)),
    onSuccess: () => {
      setEditing(false);
      onChanged();
      toast.success("Variant updated.");
    },
    onError: (error) => toastError(error),
  });

  const addStock = useMutation({
    mutationFn: () => variantApi.restock(variant.id, restock),
    onSuccess: () => {
      setRestock(0);
      onChanged();
      toast.success("Stock updated.");
    },
    onError: (error) => toastError(error),
  });

  return (
    <tr>
      <td>
        {editing ? (
          <Input
            aria-label="Size"
            maxLength={5}
            value={size}
            onChange={(event) => setSize(event.target.value)}
          />
        ) : (
          <strong>{variant.size}</strong>
        )}
      </td>
      <td>
        {editing ? (
          <Input
            aria-label="Colour"
            maxLength={30}
            value={color}
            onChange={(event) => setColor(event.target.value)}
          />
        ) : (
          variant.color
        )}
      </td>
      <td>
        <span className={variant.stock < 5 ? "table-status is-low" : "table-status is-good"}>
          {variant.stock}
        </span>
      </td>
      <td>
        <div className="flex items-center gap-2">
          <Input
            aria-label={`Restock ${variant.size} ${variant.color}`}
            type="number"
            min="1"
            max="10000"
            className="h-8 w-20"
            value={restock || ""}
            onChange={(event) => setRestock(Math.max(0, Math.trunc(Number(event.target.value))))}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!restock || addStock.isPending}
            onClick={() => addStock.mutate()}
          >
            {addStock.isPending ? "…" : "Add"}
          </Button>
        </div>
      </td>
      <td>
        <div className="flex gap-2">
          {editing ? (
            <>
              <Button
                size="sm"
                disabled={update.isPending || !size.trim() || !color.trim()}
                onClick={() => update.mutate()}
              >
                Save
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              Edit
            </Button>
          )}
          <ConfirmAction
            label="Remove"
            variant="ghost"
            title="Remove this variant?"
            description={`${variant.size} · ${variant.color} will no longer be available to buy.`}
            confirmLabel="Remove variant"
            onConfirm={async () => {
              await variantApi.remove(variant.id);
              onChanged();
              toast.success("Variant removed.");
            }}
          />
        </div>
      </td>
    </tr>
  );
}

function ImagesStep({
  product,
  fallbackImage,
  onDone,
}: {
  product: ProductResponse;
  fallbackImage: string;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [isPrimary, setIsPrimary] = useState(!(product.images?.length ?? 0));
  const [error, setError] = useState<unknown>(null);
  const [inputKey, setInputKey] = useState(0);
  const images = product.images ?? [];

  const upload = useMutation({
    mutationFn: () => imageApi.add(buildImageAddRequest(product.id, file as File, isPrimary)),
    onSuccess: () => {
      invalidateCatalogue(queryClient, product.id);
      setFile(null);
      setIsPrimary(false);
      setInputKey((key) => key + 1);
      toast.success("Image added.");
    },
    onError: (uploadError) => setError(uploadError),
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file.");
      return;
    }
    upload.mutate();
  }

  return (
    <div>
      <div className="admin-table-wrap mt-4">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Image</th>
              <th>Role</th>
              <th>Manage</th>
            </tr>
          </thead>
          <tbody>
            {images.map((image) => (
              <tr key={image.id}>
                <td>
                  <div className="admin-product-cell">
                    <img src={resolveApiAssetUrl(image.imageUrl) ?? fallbackImage} alt="" />
                  </div>
                </td>
                <td>
                  <span className={image.isPrimary ? "table-status is-good" : "table-status"}>
                    {image.isPrimary ? "Primary" : "Gallery"}
                  </span>
                </td>
                <td>
                  <ConfirmAction
                    label="Remove"
                    variant="ghost"
                    title="Remove this image?"
                    description="The image is deleted from the product."
                    confirmLabel="Remove image"
                    onConfirm={async () => {
                      await imageApi.remove(image.id);
                      invalidateCatalogue(queryClient, product.id);
                      toast.success("Image removed.");
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {images.length === 0 && (
          <p className="admin-empty">
            No images yet. The collection artwork is shown until you add one.
          </p>
        )}
      </div>
      <form onSubmit={submit}>
        <p className="eyebrow mt-6">ADD PRODUCT IMAGE</p>
        <div className="admin-form__grid">
          <Field label="Image file" error={error} name="image">
            <Input
              key={inputKey}
              required
              type="file"
              accept="image/*"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </Field>
        </div>
        <label className="admin-check">
          <input
            type="checkbox"
            checked={isPrimary}
            onChange={(event) => setIsPrimary(event.target.checked)}
          />
          <span>Use as primary product image</span>
        </label>
        <FormError error={error} fields={["image", "productID", "isPrimary"]} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={!file || upload.isPending}>
            <Plus /> {upload.isPending ? "Uploading…" : "Add image"}
          </Button>
          <Button type="button" variant="outline" onClick={onDone}>
            Done <Check />
          </Button>
        </div>
        <p className="admin-help">
          Images are added to {product.name}. The primary image is the one shown in the storefront.
        </p>
      </form>
    </div>
  );
}
