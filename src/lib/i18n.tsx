import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "tr";

// Keys are the English text, so a missing entry still reads correctly.
const TR: Record<string, string> = {
  Feed: "Akış", "My Vault": "Arşivim", Watchlist: "İzleme listesi", Discover: "Keşfet", Profile: "Profil",
  Watched: "İzledim", "Mark as watched": "İzledim olarak işaretle", "On watchlist": "Listemde",
  "Add to watchlist": "Listeme ekle", "Your rating": "Puanın", "Private note": "Özel not",
  "Only you can read this.": "Bunu yalnızca sen okuyabilirsin.", "Save note": "Notu kaydet", "Note saved": "Not kaydedildi",
  "Write a review": "İnceleme yaz", "Edit your review": "İncelemeni düzenle", Reviews: "İncelemeler",
  "No reviews yet": "Henüz inceleme yok", "This film could not be loaded.": "Film yüklenemedi.",
  "Film not found": "Film bulunamadı", Loading: "Yükleniyor", "Directed by": "Yönetmen", Cast: "Oyuncular",
  "Search films": "Film ara", "Search people": "Kişi ara", "No films found": "Film bulunamadı",
  "No people found": "Kimse bulunamadı", "People to follow": "Takip edebileceklerin",
  "Showing the CineLog catalogue only.": "Yalnızca CineLog kataloğu gösteriliyor.",
  "Search failed.": "Arama yapılamadı.",
  Action: "Aksiyon", Adventure: "Macera", Animation: "Animasyon", Comedy: "Komedi", Crime: "Suç",
  Documentary: "Belgesel", Drama: "Dram", Family: "Aile", Fantasy: "Fantastik", History: "Tarih",
  Horror: "Korku", Music: "Müzik", Mystery: "Gizem", Romance: "Romantik", "Science Fiction": "Bilim kurgu",
  "TV Movie": "TV filmi", Thriller: "Gerilim", War: "Savaş", Western: "Western",
};

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });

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
    setState(saved === "tr" || saved === "en" ? saved : navigator.language.startsWith("tr") ? "tr" : "en");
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

export function useLang() {
  const { lang, setLang } = useContext(Ctx);
  const t = (s: string) => (lang === "tr" ? (TR[s] ?? s) : s);
  return { lang, setLang, t };
}

export function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div className="flex gap-1 text-xs" role="group" aria-label="Language / Dil">
      {(["en", "tr"] as const).map((l) => (
        <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}
          className={lang === l ? "rounded-md bg-accent px-2 py-1 font-semibold" : "cursor-pointer px-2 py-1 text-muted-foreground"}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
