import { useLanguage, type Language } from "@/contexts/LanguageContext";

/**
 * EN / বাংলা toggle. Both segments are exactly the same size and keep
 * their shape whether selected or not.
 */
export function LanguageSelector() {
  const { lang, setLang } = useLanguage();

  const segment = (value: Language, label: string) => (
    <button
      type="button"
      onClick={() => setLang(value)}
      aria-pressed={lang === value}
      className={`h-9 w-12 sm:w-16 shrink-0 rounded-full text-sm font-medium transition-colors ${
        lang === value
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div
      className="flex items-center rounded-full border border-border bg-background p-0.5"
      role="group"
      aria-label="Language"
    >
      {segment("en", "EN")}
      {segment("bn", "বাংলা")}
    </div>
  );
}
