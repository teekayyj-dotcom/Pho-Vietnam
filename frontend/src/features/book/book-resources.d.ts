import type book from "@/content/locales/en/book.json";

/** Registers the `book` namespace's key shape with i18next (see src/i18n/i18next.d.ts). */
declare global {
  interface PhoContentResources {
    book: typeof book;
  }
}

export {};
