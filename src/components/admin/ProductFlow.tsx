import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmAction, Field, LoadState } from "@/components/admin/shared";
import { FormError } from "@/components/ErrorText";
import { SectionBoundary } from "@/components/ErrorScreen";
import { imageApi, productApi, variantApi } from "@/lib/api/endpoints";
import { invalidateCatalogue, primeProductCache, queryKeys, useProduct } from "@/lib/api/queries";
import type { CategoryResponse, ProductResponse, VariantResponse } from "@/lib/api/types";
import { categoryName } from "@/lib/catalog";
import { resolveApiAssetUrl } from "@/lib/config";
import { clearDraft, productDraftKey, useDraft, variantDraftKey } from "@/lib/drafts";
import {
  buildImageAddRequest,
  buildProductAddRequest,
  buildProductOfferRequest,
  buildVariantAddRequest,
  buildVariantUpdateRequest,
} from "@/lib/contracts";

type Step = "details" | "variants" | "images";

type DetailsDraft = {
  name: string;
  categoryID: string;
  unitPrice: string;
  wholeSalePrice: string;
  salePrice: string;
  offerStart: string;
  offerEnd: string;
  description: string;
  archive: boolean;
};

const emptyVariant = () => ({ size: "", color: "", stock: 0 });

/** Shown when a form opens with unsaved changes from before a crash or reload. */
function RestoredNotice({ onDiscard }: { onDiscard: () => void }) {
  return (
    <p className="admin-help flex flex-wrap items-center gap-2" role="status">
      Your unsaved changes were restored.
      <Button type="button" size="sm" variant="ghost" onClick={onDiscard}>
        Discard them
      </Button>
    </p>
  );
}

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
  // The chosen image lives here, outside the Images step, so a failed upload or a crash in that
  // step never loses it. (A File can't be saved to storage, so a full reload does.)
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePrimary, setImagePrimary] = useState<boolean | null>(null);
  const productQuery = useProduct(productID);
  const product = productQuery.data;
  const editing = Boolean(initialID);

  /** Closing (Cancel / Done) is a deliberate choice: the unsaved drafts go with it. */
  function close() {
    clearDraft(productDraftKey(initialID));
    if (productID) {
      clearDraft(productDraftKey(productID));
      clearDraft(variantDraftKey(productID));
    }
    onClose();
  }

  return (
    <div className="admin-form">
      <div className="admin-form__heading">
        <div>
          <p className="eyebrow">{editing ? "EDIT PIECE" : "NEW PIECE"}</p>
          <h3>{product?.name ?? (editing ? "Update product" : "Add a product")}</h3>
        </div>
        <Button type="button" variant="ghost" onClick={close}>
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
            <SectionBoundary name="product-details">
              <DetailsStep
                key={product?.id ?? "new"}
                product={product}
                archived={archived}
                categories={categories}
                onCreated={(created) => {
                  setProductID(created.id);
                  setStep("variants");
                }}
                onArchived={close}
              />
            </SectionBoundary>
          )}
        </TabsContent>
        <TabsContent value="variants">
          {product ? (
            <SectionBoundary name="product-variants">
              <VariantsStep product={product} onNext={() => setStep("images")} />
            </SectionBoundary>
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
            <SectionBoundary name="product-images">
              <ImagesStep
                product={product}
                fallbackImage={fallbackImage}
                file={imageFile}
                onFileChange={setImageFile}
                primaryChoice={imagePrimary}
                onPrimaryChange={setImagePrimary}
                onDone={close}
              />
            </SectionBoundary>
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
  const fromProduct = (): DetailsDraft => ({
    name: product?.name ?? "",
    categoryID: product?.categoryID ?? categories[0]?.id ?? "",
    unitPrice: product ? String(product.unitPrice) : "",
    wholeSalePrice: product ? String(product.wholeSalePrice) : "",
    salePrice:
      product?.salePrice !== null && product?.salePrice !== undefined
        ? String(product.salePrice)
        : "",
    offerStart: product?.offerStart?.slice(0, 10) ?? isoDay(),
    offerEnd: product?.offerEnd?.slice(0, 10) ?? isoDay(30),
    description: product?.description ?? "",
    archive: archived,
  });
  // Saved to sessionStorage as it is typed: survives a crash, a failed save or a reload.
  const { draft, update, discard, restored } = useDraft(
    productDraftKey(product?.id ?? null),
    fromProduct,
  );
  const {
    name,
    categoryID,
    unitPrice,
    wholeSalePrice,
    salePrice,
    offerStart,
    offerEnd,
    description,
    archive,
  } = draft;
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
      discard();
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
    meta: { inlineError: true },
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
      {restored && <RestoredNotice onDiscard={() => discard(fromProduct())} />}
      <div className="admin-form__grid">
        <Field label="Product name" error={error} name="name">
          <Input required value={name} onChange={(event) => update({ name: event.target.value })} />
        </Field>
        <Field label="Collection" error={error} name="categoryID">
          <select
            required
            value={categoryID}
            onChange={(event) => update({ categoryID: event.target.value })}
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
            onChange={(event) => update({ unitPrice: event.target.value })}
          />
        </Field>
        <Field label="Wholesale price" error={error} name="wholeSalePrice">
          <Input
            required
            min="0.01"
            step="0.01"
            type="number"
            value={wholeSalePrice}
            onChange={(event) => update({ wholeSalePrice: event.target.value })}
          />
        </Field>
        <Field label="Sale price (optional)" error={error} name="salePrice">
          <Input
            min="0.01"
            step="0.01"
            type="number"
            value={salePrice}
            onChange={(event) => update({ salePrice: event.target.value })}
          />
        </Field>
        <Field label="Description" error={error} name="description">
          <Input
            required
            value={description}
            onChange={(event) => update({ description: event.target.value })}
          />
        </Field>
        {salePrice.trim() && (
          <>
            <Field label="Offer starts" error={error} name="offerStart">
              <Input
                required
                type="date"
                value={offerStart}
                onChange={(event) => update({ offerStart: event.target.value })}
              />
            </Field>
            <Field label="Offer ends" error={error} name="offerEnd">
              <Input
                required
                type="date"
                value={offerEnd}
                onChange={(event) => update({ offerEnd: event.target.value })}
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
            onChange={(event) => update({ archive: event.target.checked })}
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
  const { draft, update, discard, restored } = useDraft(variantDraftKey(product.id), emptyVariant);
  const { size, color, stock } = draft;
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
      discard(emptyVariant());
      toast.success(`Variant ${variant.size} · ${variant.color} added.`);
    },
    onError: (addError) => setError(addError),
    meta: { inlineError: true },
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
        {restored && <RestoredNotice onDiscard={() => discard(emptyVariant())} />}
        <div className="admin-form__grid">
          <Field label="Size" error={error} name="size">
            <Input
              required
              maxLength={3}
              placeholder="M"
              value={size}
              onChange={(event) => update({ size: event.target.value })}
            />
          </Field>
          <Field label="Color" error={error} name="color">
            <Input
              required
              maxLength={30}
              placeholder="Black"
              value={color}
              onChange={(event) => update({ color: event.target.value })}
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
                update({
                  stock: Math.min(10000, Math.max(0, Math.trunc(Number(event.target.value)))),
                })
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
  });

  const addStock = useMutation({
    mutationFn: () => variantApi.restock(variant.id, restock),
    onSuccess: () => {
      setRestock(0);
      onChanged();
      toast.success("Stock updated.");
    },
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
  file,
  onFileChange: setFile,
  primaryChoice,
  onPrimaryChange: setIsPrimary,
  onDone,
}: {
  product: ProductResponse;
  fallbackImage: string;
  /** Held by ProductFlow, so a failed upload or a crash here never loses the chosen file. */
  file: File | null;
  onFileChange: (file: File | null) => void;
  primaryChoice: boolean | null;
  onPrimaryChange: (isPrimary: boolean | null) => void;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [inputKey, setInputKey] = useState(0);
  const images = product.images ?? [];
  // Until chosen, the first image of a product becomes its primary image.
  const isPrimary = primaryChoice ?? images.length === 0;

  const upload = useMutation({
    mutationFn: () => imageApi.add(buildImageAddRequest(product.id, file as File, isPrimary)),
    onSuccess: () => {
      invalidateCatalogue(queryClient, product.id);
      setFile(null);
      setIsPrimary(null);
      setInputKey((key) => key + 1);
      toast.success("Image added.");
    },
    onError: (uploadError) => setError(uploadError),
    meta: { inlineError: true },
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
              required={!file}
              type="file"
              accept="image/*"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </Field>
          {file && (
            <p className="admin-help self-end">
              Selected: <strong>{file.name}</strong>
            </p>
          )}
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
