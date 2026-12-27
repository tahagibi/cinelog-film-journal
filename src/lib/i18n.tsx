import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "tr";

// Keys are the English text, so a missing entry still reads correctly.
const TR: Record<string, string> = {
  "You already reviewed this film. Edit it on the film page.":
    "Bu filme zaten bir inceleme yazdın. Film sayfasından düzenleyebilirsin.",
  Review: "İnceleme",
  Comments: "Yorumlar",
  "Write a comment": "Yorum yaz",
  "Post comment": "Yorumu gönder",
  "No comments yet": "Henüz yorum yok",
  Delete: "Sil",
  "Delete this comment?": "Bu yorumu silmek istiyor musun?",
  "Delete this review and all its comments?":
    "Bu incelemeyi tüm yorumlarıyla birlikte silmek istiyor musun?",
  "Delete review": "İncelemeyi sil",
  "Review unavailable": "Bu incelemeye ulaşılamıyor",
  "Could not load this review.": "İnceleme yüklenemedi.",
  "Could not load comments.": "Yorumlar yüklenemedi.",
  "Could not post your comment.": "Yorum gönderilemedi.",
  "Could not delete that comment.": "Yorum silinemedi.",
  "Could not delete this review.": "İnceleme silinemedi.",
  "Could not post your review.": "İnceleme paylaşılamadı.",
  "Could not update your like.": "Beğenin güncellenemedi.",
  "Could not save your rating.": "Puan kaydedilemedi.",
  Settings: "Ayarlar",
  Language: "Dil",
  "Manage account": "Hesabı yönet",
  "Sign out": "Çıkış yap",
  "Display name": "Görünen ad",
  Username: "Kullanıcı adı",
  Bio: "Biyografi",
  "Profile saved": "Profil kaydedildi",
  "Use 3–24 lowercase letters (a–z), digits or underscores.":
    "3–24 karakter kullan. Küçük harf (a–z), rakam ve alt çizgi geçerlidir.",
  "Private account": "Gizli hesap",
  "Only approved followers can see your films and reviews. Going public accepts all pending requests.":
    "Filmlerini ve incelemelerini yalnızca onayladığın takipçiler görebilir. Hesabını herkese açtığında bekleyen tüm istekler kabul edilir.",
  "Save changes": "Değişiklikleri kaydet",
  "That username is taken.": "Bu kullanıcı adı alınmış.",
  "Could not save your profile.": "Profilin kaydedilemedi.",
  "Edit profile": "Profili düzenle",
  followers: "takipçi",
  following: "takip",
  "Follow this member to see their films and reviews.":
    "Filmlerini ve incelemelerini görmek için bu kullanıcıya takip isteği gönder.",
  "Follow requests": "Takip istekleri",
  Approve: "Onayla",
  Decline: "Reddet",
  "Film statistics": "Film istatistikleri",
  "Films watched": "İzlenen filmler",
  "Average rating": "Ortalama puan",
  "Films per year": "Yıllara göre filmler",
  "Top genres": "En çok izlenen türler",
  "Rating distribution": "Puan dağılımı",
  "No data yet": "Henüz veri yok",
  "Member not found": "Kullanıcı bulunamadı",
  "Could not load your profile.": "Profilin yüklenemedi.",
  "Could not load this profile.": "Profil yüklenemedi.",
  "Could not load your stats.": "İstatistikler yüklenemedi.",
  "Could not load follower counts.": "Takipçi sayıları yüklenemedi.",
  "Could not load who you follow.": "Takip ettiklerin yüklenemedi.",
  "Could not load follow requests.": "Takip istekleri yüklenemedi.",
  "Could not update that request.": "İstek güncellenemedi.",
  "Could not load these films.": "Filmler yüklenemedi.",
  "Could not load reviews.": "İncelemeler yüklenemedi.",
  "Could not follow.": "Takip işlemi başarısız.",
  "Could not unfollow.": "Takip bırakılamadı.",
  Follow: "Takip et",
  Following: "Takiptesin",
  Requested: "İstek gönderildi",
  Unfollow: "Takibi bırak",
  "Cancel request": "İsteği iptal et",
  Trending: "Trendler",
  Popular: "Popüler",
  "Top rated": "En yüksek puanlı",
  "Now playing": "Vizyonda",
  "Coming soon": "Yakında",
  "All genres": "Tüm türler",
  "All years": "Tüm yıllar",
  "All ratings": "Tüm puanlar",
  "Minimum rating": "En düşük puan",
  Genre: "Tür",
  Year: "Yıl",
  "Search results": "Arama sonuçları",
  "Clear filters": "Filtreleri temizle",
  "CineLog catalogue · Based on visible reviews.":
    "CineLog kataloğu · Görebildiğin incelemelere göre sıralandı.",
  "Filters apply to loaded films. Load more for additional matches.":
    "Filtreler yüklenen filmlere uygulanır. Daha fazla sonuç için yeni filmler yükle.",
  "Release dates unavailable": "Vizyon tarihleri alınamadı",
  "Live TMDB data is needed for cinema listings.":
    "Vizyon takvimi için canlı TMDB bağlantısı gerekiyor.",
  "Load more": "Daha fazla yükle",
  People: "Kullanıcılar",
  "No suggestions yet": "Henüz öneri yok",
  "For you": "Sana özel",
  "Rate films four stars or higher to personalise these picks.":
    "Kişisel öneriler için beğendiğin filmlere en az dört yıldız ver.",
  match: "uyum",
  "Your picks could not be loaded.": "Önerilerin yüklenemedi.",
  "No picks yet": "Henüz öneri yok",
  "Try again": "Tekrar dene",
  "Loading films": "Filmler yükleniyor",
  "Loading review": "İnceleme yükleniyor",
  "From your circle": "Çevrenden",
  Explore: "Topluluk",
  "Latest from everyone": "En yeni incelemeler",
  "Reviews could not be loaded.": "İncelemeler yüklenemedi.",
  "Your circle is quiet": "Çevrende henüz paylaşım yok",
  "Open Explore": "Topluluğa göz at",
  "Be the first to post one.": "İlk incelemeyi sen yaz.",
  "Follow people to see their reviews here. Explore shows what everyone is posting.":
    "İncelemelerini görmek istediğin kişileri takip et. Diğer paylaşımları Topluluk sekmesinde bulabilirsin.",
  "Your year in film": "Bu yıl izlediklerin",
  "films watched": "izlenen film",
  "avg rating": "ortalama puan",
  "top genre": "favori tür",
  "Recently watched": "Son izlediklerin",
  "Nothing logged yet.": "Henüz film kaydı yok.",
  "Rate a few films four stars or higher and your picks appear here.":
    "Birkaç filme en az dört yıldız verdiğinde önerilerin burada görünür.",
  "Your vault could not be loaded.": "Arşivin yüklenemedi.",
  "Your vault is empty": "Arşivin boş",
  "Films you mark as watched are kept here.":
    "İzledim olarak işaretlediğin filmler burada görünür.",
  "Your watchlist could not be loaded.": "İzleme listen yüklenemedi.",
  "Nothing on your watchlist": "İzleme listen boş",
  "Films you save for later are kept here.":
    "Daha sonra izlemek için kaydettiğin filmler burada görünür.",
  "Contains spoilers · Reveal": "Spoiler içeriyor · Göster",
  "Unlike this review": "Beğeniyi kaldır",
  "Like this review": "İncelemeyi beğen",
  Helpful: "Faydalılık",
  "Rate this review": "İncelemeyi puanla",
  "No helpful ratings yet": "Henüz faydalılık puanı yok",
  "Choose a star rating.": "Yıldız puanı seç.",
  "Write a few words about the film.": "Film hakkında birkaç kelime yaz.",
  "Review updated": "İnceleme güncellendi",
  "Review posted": "İnceleme paylaşıldı",
  "Edit your review of": "İncelemeyi düzenle",
  "Posting logs the film as watched with this rating.":
    "Paylaştığında film bu puanla izlendi olarak kaydedilir.",
  "Your review": "İncelemen",
  "What stayed with you?": "Filmden aklında ne kaldı?",
  "Contains spoilers": "Spoiler içeriyor",
  "Readers see it blurred until they choose to reveal it.":
    "Okurlar gösterene kadar inceleme bulanık kalır.",
  Cancel: "İptal",
  "Posting…": "Paylaşılıyor…",
  "Save review": "İncelemeyi kaydet",
  "Post review": "İncelemeyi paylaş",
  "Sign in": "Giriş yap",
  "Create account": "Hesap oluştur",
  "Sign-in did not complete.": "Giriş tamamlanamadı.",
  "Skip to content": "İçeriğe geç",
  Main: "Ana menü",
  Member: "Üye",
  "Your profile could not be loaded, so saving is unavailable. Reload the page to try again.":
    "Profilin yüklenemediği için kayıt yapılamıyor. Tekrar denemek için sayfayı yenile.",
  Feed: "Akış",
  "My Vault": "Arşivim",
  Watchlist: "İzleme listesi",
  Discover: "Keşfet",
  Profile: "Profil",
  Watched: "İzledim",
  "Mark as watched": "İzledim olarak işaretle",
  "On watchlist": "Listemde",
  "Add to watchlist": "Listeme ekle",
  "Your rating": "Puanın",
  "Private note": "Özel not",
  "Only you can read this.": "Bunu yalnızca sen okuyabilirsin.",
  "Save note": "Notu kaydet",
  "Note saved": "Not kaydedildi",
  "Write a review": "İnceleme yaz",
  "Edit your review": "İncelemeni düzenle",
  Reviews: "İncelemeler",
  "No reviews yet": "Henüz inceleme yok",
  "This film could not be loaded.": "Film yüklenemedi.",
  "Film not found": "Film bulunamadı",
  Loading: "Yükleniyor",
  "Directed by": "Yönetmen",
  Cast: "Oyuncular",
  "Search films": "Film ara",
  "Search people": "Kişi ara",
  "No films found": "Film bulunamadı",
  "No people found": "Kimse bulunamadı",
  "People to follow": "Takip edebileceklerin",
  "Showing the CineLog catalogue only.": "Yalnızca CineLog kataloğu gösteriliyor.",
  "Search failed.": "Arama yapılamadı.",
  Action: "Aksiyon",
  Adventure: "Macera",
  Animation: "Animasyon",
  Comedy: "Komedi",
  Crime: "Suç",
  Documentary: "Belgesel",
  Drama: "Dram",
  Family: "Aile",
  Fantasy: "Fantastik",
  History: "Tarih",
  Horror: "Korku",
  Music: "Müzik",
  Mystery: "Gizem",
  Romance: "Romantik",
  "Science Fiction": "Bilim kurgu",
  "TV Movie": "TV filmi",
  Thriller: "Gerilim",
  War: "Savaş",
  Western: "Western",
};

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({
  lang: "en",
  setLang: () => {},
});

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
        <button
          key={l}
          type="button"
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
