/// <reference types="vite-plugin-pwa/client" />
/// <reference types="vite/client" />

declare const __APP_VERSION__: string

interface ImportMetaEnv {
  readonly VITE_REMOTE_DB_URL?: string
  readonly VITE_REMOTE_DB_USERNAME?: string
  readonly VITE_REMOTE_DB_PASSWORD?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** A page of the documentation, see scripts/docs.ts */
declare module '*.md' {
  const page: {
    title: string
    intro: string
    sections: { id: string; title: string }[]
    html: string
  }
  export default page
}
