import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export type Language = "en" | "bn";

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  /** t("English text", "বাংলা লেখা") — returns the active language only. */
  t: (en: string, bn: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "en",
  setLang: () => {},
  t: en => en,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    if (typeof window === "undefined") return "en";
    const saved = window.localStorage.getItem("fidarar-language");
    return saved === "bn" ? "bn" : "en";
  });

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    window.localStorage.setItem("fidarar-language", next);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === "bn" ? "bn" : "en";
    document.title =
      lang === "bn"
        ? "FIDARAR AI — WHYTRL-এর AI সহায়ক"
        : "FIDARAR AI — Your AI Assistant by WHYTRL";
  }, [lang]);

  const t = useCallback(
    (en: string, bn: string) => (lang === "bn" ? bn : en),
    [lang]
  );

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
