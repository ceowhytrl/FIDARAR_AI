import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";

/** Light/dark toggle backed by the single ThemeContext. */
export function ThemeSwitcher() {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();

  return (
    <Button
      variant="ghost"
      size="icon"
      className="min-h-11 min-w-11 shrink-0 rounded-full"
      onClick={() => toggleTheme?.()}
      aria-label={
        theme === "dark"
          ? t("Switch to light mode", "লাইট মোডে যাও")
          : t("Switch to dark mode", "ডার্ক মোডে যাও")
      }
    >
      {theme === "dark" ? (
        <Sun className="h-5 w-5" />
      ) : (
        <Moon className="h-5 w-5" />
      )}
    </Button>
  );
}
