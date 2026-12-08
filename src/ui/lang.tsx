import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { getLang, t, type Lang, type StringKey } from '../i18n/strings'

/**
 * Language for the subtree. Unset = whatever the patient chose (localStorage, Hindi by default).
 * The style guide uses it to show both languages side by side; the session store owns it later (#5).
 */
const LangContext = createContext<Lang | null>(null)

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>
}

export function useLang(): Lang {
  return useContext(LangContext) ?? getLang()
}

/** Translate inside a component. All UI text comes from src/i18n (issue #4). */
export function useT(): (key: StringKey, params?: Record<string, string | number>) => string {
  const lang = useLang()
  return useMemo(() => (key: StringKey, params?: Record<string, string | number>) => t(key, params, lang), [lang])
}
