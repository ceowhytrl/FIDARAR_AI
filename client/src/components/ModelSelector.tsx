import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";

export type ModelVariantId = "fidarar-fast" | "fidarar-smart" | "fidarar-pro";

const STORAGE_KEY = "fidarar-model-variant";

type VariantOption = {
  id: ModelVariantId;
  name: string;
  descriptionEn: string;
  descriptionBn: string;
  state: "available" | "coming-soon" | "demo" | "unavailable";
  isDefault: boolean;
};

const FALLBACK: VariantOption[] = [
  {
    id: "fidarar-fast",
    name: "FIDARAR Fast",
    descriptionEn: "Fast answers for everyday questions",
    descriptionBn: "প্রতিদিনের প্রশ্নের দ্রুত উত্তর",
    state: "available",
    isDefault: true,
  },
  {
    id: "fidarar-smart",
    name: "FIDARAR Smart",
    descriptionEn: "Deeper, more careful answers",
    descriptionBn: "গভীর ও যত্নশীল উত্তর",
    state: "available",
    isDefault: false,
  },
  {
    id: "fidarar-pro",
    name: "FIDARAR Pro",
    descriptionEn: "Our most powerful model",
    descriptionBn: "আমাদের সবচেয়ে শক্তিশালী মডেল",
    state: "coming-soon",
    isDefault: false,
  },
];

/**
 * The user's FIDARAR model choice, remembered in localStorage.
 * Only FIDARAR variant names are ever shown — never a provider name.
 */
export function useModelVariant() {
  const status = trpc.modelStatus.status.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  const variants: VariantOption[] =
    (status.data?.variants as VariantOption[] | undefined) ?? FALLBACK;
  const [variant, setVariantState] = useState<ModelVariantId | null>(null);

  useEffect(() => {
    if (variant) return;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const savedOption = variants.find(option => option.id === saved);
    if (savedOption && savedOption.state !== "coming-soon") {
      setVariantState(savedOption.id);
    } else if (status.data) {
      setVariantState(status.data.defaultVariant as ModelVariantId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.data]);

  const setVariant = (id: ModelVariantId) => {
    setVariantState(id);
    window.localStorage.setItem(STORAGE_KEY, id);
  };

  const selected =
    variants.find(option => option.id === variant) ??
    variants.find(option => option.isDefault) ??
    variants[0];

  return { variants, variant: selected.id, selected, setVariant };
}

export function ModelSelector({
  variants,
  selected,
  onSelect,
}: {
  variants: VariantOption[];
  selected: VariantOption;
  onSelect: (id: ModelVariantId) => void;
}) {
  const { t, lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const stateBadge = (option: VariantOption) => {
    if (option.state === "coming-soon")
      return (
        <Badge variant="secondary">{t("Coming soon", "শীঘ্রই আসছে")}</Badge>
      );
    if (option.state === "demo")
      return <Badge variant="secondary">{t("Demo", "ডেমো")}</Badge>;
    if (option.state === "unavailable")
      return (
        <Badge variant="secondary">{t("Unavailable", "পাওয়া যাচ্ছে না")}</Badge>
      );
    return null;
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("Choose a FIDARAR model", "FIDARAR মডেল বেছে নাও")}
        className="flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-2 text-base font-medium text-foreground transition-colors hover:bg-accent"
      >
        {selected.name}
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div
          role="listbox"
          aria-label={t("FIDARAR models", "FIDARAR মডেল")}
          className="absolute left-0 top-full z-50 mt-2 w-72 max-w-[85vw] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl"
        >
          {variants.map(option => {
            const disabled =
              option.state === "coming-soon" ||
              option.state === "unavailable";
            return (
              <button
                key={option.id}
                type="button"
                role="option"
                aria-selected={option.id === selected.id}
                disabled={disabled}
                onClick={() => {
                  onSelect(option.id);
                  setOpen(false);
                }}
                className="flex min-h-11 w-full items-start gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="mt-0.5 w-4 shrink-0">
                  {option.id === selected.id && (
                    <Check className="h-4 w-4 text-primary" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-medium">{option.name}</span>
                    {stateBadge(option)}
                  </span>
                  <span className="block text-sm leading-snug text-muted-foreground">
                    {lang === "bn"
                      ? option.descriptionBn
                      : option.descriptionEn}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
