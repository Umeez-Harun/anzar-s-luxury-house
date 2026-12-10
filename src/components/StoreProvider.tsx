import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { initialStore, readStore, STORAGE_KEY, type CartLine, type StoreData } from "@/lib/store";

type StoreContextValue = {
  data: StoreData;
  cart: CartLine[];
  setCart: (next: CartLine[] | ((previous: CartLine[]) => CartLine[])) => void;
  setData: (next: StoreData | ((previous: StoreData) => StoreData)) => void;
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setDataState] = useState(initialStore);
  const [cart, setCartState] = useState<CartLine[]>([]);

  useEffect(() => {
    const restored = readStore();
    setDataState(restored);
    try {
      const savedCart = window.localStorage.getItem(`${STORAGE_KEY}-bag`);
      if (savedCart) setCartState(JSON.parse(savedCart) as CartLine[]);
    } catch {
      setCartState([]);
    }
  }, []);

  const setData = useCallback((next: StoreData | ((previous: StoreData) => StoreData)) => {
    setDataState((previous) => {
      const updated = typeof next === "function" ? next(previous) : next;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        /* storage may be full or disabled */
      }
      return updated;
    });
  }, []);
  const setCart = useCallback((next: CartLine[] | ((previous: CartLine[]) => CartLine[])) => {
    setCartState((previous) => {
      const updated = typeof next === "function" ? next(previous) : next;
      try {
        window.localStorage.setItem(`${STORAGE_KEY}-bag`, JSON.stringify(updated));
      } catch {
        /* storage may be disabled */
      }
      return updated;
    });
  }, []);
  const value = useMemo(() => ({ data, cart, setCart, setData }), [data, cart, setCart, setData]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used within StoreProvider");
  return value;
}
