/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The API's base URL, ending in /api. See .env.example. */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
