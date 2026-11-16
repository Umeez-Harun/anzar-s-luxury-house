import jewelleryImage from "@/assets/category-jewellery.jpg";
import handbagImage from "@/assets/category-handbags.jpg";
import readyToWearImage from "@/assets/category-ready-to-wear.jpg";
import footwearImage from "@/assets/category-footwear.jpg";

export type Category = { id: string; name: string; image: string };
export type Product = {
  id: string;
  name: string;
  categoryId: string;
  description: string;
  price: number;
  salePrice?: number;
  stock: number;
  volumeDiscount: boolean;
  image: string;
  archived: boolean;
};
export type Promo = {
  id: string;
  code: string;
  kind: "percent" | "fixed";
  value: number;
  usageLimit: number;
  used: number;
  expiresAt: string;
  active: boolean;
};
export type OrderItem = { productId: string; name: string; quantity: number; unitPrice: number };
export type Order = {
  id: string;
  createdAt: string;
  status: "Pending" | "Processing" | "Shipped" | "Delivered";
  email: string;
  name: string;
  address: string;
  items: OrderItem[];
  subtotal: number;
  volumeDiscount: number;
  promoDiscount: number;
  shipping: number;
  tax: number;
  total: number;
  promoCode?: string;
  payment: "Credit Card" | "Wire / Invoice";
};
export type StoreData = {
  categories: Category[];
  products: Product[];
  orders: Order[];
  promos: Promo[];
  settings: { storeName: string; currency: string; supportEmail: string; shippingFee: number };
};
export type CartLine = { productId: string; quantity: number };

const categoryImages: Record<string, string> = {
  jewellery: jewelleryImage,
  handbags: handbagImage,
  ready: readyToWearImage,
  footwear: footwearImage,
};

export const initialStore: StoreData = {
  categories: [
    { id: "jewellery", name: "Fine Jewellery", image: jewelleryImage },
    { id: "handbags", name: "Leather Handbags", image: handbagImage },
    { id: "ready", name: "Ready-to-Wear", image: readyToWearImage },
    { id: "footwear", name: "Footwear", image: footwearImage },
  ],
  products: [
    { id: "jewel-01", name: "The Aurelia Hoops", categoryId: "jewellery", description: "Sculptural 18-karat gold vermeil hoops with a considered, weightless finish.", price: 385, stock: 18, volumeDiscount: true, image: jewelleryImage, archived: false },
    { id: "jewel-02", name: "Sol Pendant", categoryId: "jewellery", description: "A softly hammered pendant suspended from a fine 18-karat gold vermeil chain.", price: 420, salePrice: 360, stock: 8, volumeDiscount: true, image: jewelleryImage, archived: false },
    { id: "bag-01", name: "The No. 8 Shoulder Bag", categoryId: "handbags", description: "A softly structured shoulder bag in supple Italian leather, finished with brushed brass.", price: 1280, stock: 6, volumeDiscount: false, image: handbagImage, archived: false },
    { id: "bag-02", name: "Mini Sera Bag", categoryId: "handbags", description: "An evening silhouette in wine-coloured calfskin with a hand-finished clasp.", price: 895, stock: 0, volumeDiscount: false, image: handbagImage, archived: false },
    { id: "wear-01", name: "Silk Column Blouse", categoryId: "ready", description: "A fluid silk blouse with a sculpted collar and softly gathered cuff.", price: 540, stock: 12, volumeDiscount: true, image: readyToWearImage, archived: false },
    { id: "wear-02", name: "The Atelier Trouser", categoryId: "ready", description: "A straight-leg tailored trouser in responsibly sourced Italian wool.", price: 690, stock: 5, volumeDiscount: false, image: readyToWearImage, archived: false },
    { id: "shoe-01", name: "Sculpted Slingback", categoryId: "footwear", description: "A pointed leather slingback on a distinctive, balanced sculptural heel.", price: 760, stock: 9, volumeDiscount: false, image: footwearImage, archived: false },
    { id: "shoe-02", name: "Amina Leather Flat", categoryId: "footwear", description: "An understated leather flat with a fine buckle and cushioned sole.", price: 520, salePrice: 440, stock: 14, volumeDiscount: false, image: footwearImage, archived: false },
  ],
  orders: [],
  promos: [
    { id: "promo-welcome", code: "WELCOME10", kind: "percent", value: 10, usageLimit: 100, used: 0, expiresAt: "2027-12-31", active: true },
  ],
  settings: { storeName: "Anzar's", currency: "USD", supportEmail: "atelier@anzars.example", shippingFee: 18 },
};

export const STORAGE_KEY = "anzars-store-v1";

export function readStore(): StoreData {
  if (typeof window === "undefined") return initialStore;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return initialStore;
    const parsed = JSON.parse(stored) as Partial<StoreData>;
    return {
      ...initialStore,
      ...parsed,
      categories: Array.isArray(parsed.categories) ? parsed.categories : initialStore.categories,
      products: Array.isArray(parsed.products) ? parsed.products : initialStore.products,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      promos: Array.isArray(parsed.promos) ? parsed.promos : initialStore.promos,
      settings: { ...initialStore.settings, ...parsed.settings },
    };
  } catch {
    return initialStore;
  }
}

export function effectivePrice(product: Product) {
  return product.salePrice && product.salePrice > 0 && product.salePrice < product.price
    ? product.salePrice
    : product.price;
}

export function volumeDiscountTotal(lines: CartLine[], products: Product[]) {
  return lines.reduce((total, line) => {
    const product = products.find((item) => item.id === line.productId);
    return product?.volumeDiscount && line.quantity >= 10
      ? total + effectivePrice(product) * line.quantity * 0.1
      : total;
  }, 0);
}

export function lineSubtotal(lines: CartLine[], products: Product[]) {
  return lines.reduce((total, line) => {
    const product = products.find((item) => item.id === line.productId);
    return total + (product ? effectivePrice(product) * line.quantity : 0);
  }, 0);
}

export function validPromo(code: string, promos: Promo[], now = new Date()) {
  const promo = promos.find((item) => item.code.trim().toLowerCase() === code.trim().toLowerCase());
  if (!promo || !promo.active || promo.used >= promo.usageLimit) return undefined;
  if (promo.expiresAt && new Date(`${promo.expiresAt}T23:59:59`) < now) return undefined;
  return promo;
}

export function promoDiscountTotal(subtotal: number, promo?: Promo) {
  if (!promo || subtotal <= 0) return 0;
  return Math.min(subtotal, promo.kind === "percent" ? subtotal * (promo.value / 100) : promo.value);
}

export function categoryImageFor(id: string) {
  return categoryImages[id] ?? jewelleryImage;
}