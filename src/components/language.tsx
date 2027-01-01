import { useEffect, useState, type ReactNode } from "react";
import { Ctx, useLang, type Lang } from "@/lib/i18n";
export function LangProvider({ children }: { children: ReactNode }) {
  // Always "en" on the server and on first paint, so hydration matches.
  const [lang, setState] = useState<Lang>("en");
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("cinelog-lang");
    } catch {
      // storage blocked
    }
    setState(
      saved === "tr" || saved === "en" ? saved : navigator.language.startsWith("tr") ? "tr" : "en",
    );
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = (l: Lang) => {
    setState(l);
    try {
      localStorage.setItem("cinelog-lang", l);
    } catch {
      // storage blocked
    }
  };
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

export function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div
      className="flex gap-1 text-xs"
      role="group"
      aria-label={lang === "tr" ? "Dil" : "Language"}
    >
      {(["en", "tr"] as const).map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          title={l === "tr" ? "Türkçe" : "English"}
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={
            lang === l
              ? "rounded-md bg-accent px-2 py-1 font-semibold"
              : "cursor-pointer px-2 py-1 text-muted-foreground"
          }
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
