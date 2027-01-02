import { InfoLinks } from "@/components/info-links";
import { ResumeDetails } from "@/components/resume-details";
import { FeedbackBox } from "./community-tools";
import { useLang } from "@/lib/i18n";
import { useLibrary } from "@/hooks/use-library";
import { Button } from "./ui/button";
export function Help() {
  const tr = useLang().lang === "tr";
  const { prefs, update } = useLibrary();
  const answers = tr
    ? [
        [
          "Filmsiz gönderi nasıl paylaşırım?",
          "Ana sayfada metnini yaz veya dört fotoğrafa kadar ekle. İstersen anket aç, spoiler işaretle ve kimlerin yanıtlayabileceğini seç. Paylaş’a veya Ctrl + Enter’a bas. Anket seçenekleri ve depolama alanına sığan fotoğraflar bu sekmedeki taslakta saklanabilir.",
        ],
        [
          "Film nasıl kaydederim?",
          "Keşfet’te filmi bul. İzledim’e bas, tarihi seç ve yıldızların iki yarısını kullanarak puan ver. + ile daha sonra izlemek için ekleyebilirsin.",
        ],
        [
          "Tekrar izlemeler nasıl sayılır?",
          "Film sayfasından Tekrar izledim’i aç. Her ek tarih takvimde ve yıllık hedefte ayrı bir izleme sayılır. Arşivde her film bir kez yer alır.",
        ],
        [
          "Kısayollar neler?",
          "/ aramayı açar. N gönderi alanına gider. Esc açık pencereyi kapatır. Metin yazarken kısayollar devre dışıdır.",
        ],
        [
          "Verilerim nerede?",
          "Profilin ve izleme kayıtların hesabındadır. Site ön plandayken son etkinlik zamanın üye istatistikleri için güncellenir. Yönetici e-posta adresini, kayıt, son giriş ve son etkinlik zamanını görebilir. Hedef, ek izlemeler, listeler, favoriler, sabitlenenler, kaydedilenler, kapak ve okundu durumu bu tarayıcıdadır. Otomatik eşitleme yeni cihazlarda açık gelir. Daha önce kapalıysa Ayarlar’dan açabilirsin. Eşitlenmeyen verileri tarayıcıyı temizlediğinde kaybedebilirsin. Metin taslakları sekme kapanana kadar saklanır.",
        ],
        [
          "Kim neyi görebilir?",
          "Ad, kullanıcı adı, profil fotoğrafı ve biyografi üyelere açıktır. Gizli hesapta incelemeleri ve filmleri yalnızca onaylı takipçiler görebilir. Özel notlar hesabına özeldir. Profilindeki Beğeniler sekmesini kimlerin göreceğini sen seçersin. Gönderiyi görenler beğenini görebilir.",
        ],
        [
          "Topluluk kuralları",
          "Spoiler içeriğini işaretle. Başkalarının kişisel bilgilerini paylaşma. İstemediğin incelemeleri gizleyebilir veya yazarı sessize alabilirsin. Sessize alma karşı tarafın erişimini engellemez.",
        ],
      ]
    : [
        [
          "How do I post without a film?",
          "Write a post on Home or attach up to four photos. You can add a poll, mark spoilers and choose who can reply. Select Post or press Ctrl + Enter. Drafts in this tab can include poll options and photos that fit browser storage limits.",
        ],
        [
          "How do I log a film?",
          "Open a film in Discover, mark it watched and select a date. Use each half of a star to rate it. Use + to save it for later.",
        ],
        [
          "How do rewatches count?",
          "Select Log a rewatch on a watched film. Each extra date counts in the calendar and annual goal. The vault lists each film once.",
        ],
        [
          "Keyboard shortcuts",
          "/ opens search, N opens the composer and Esc closes dialogs. Shortcuts pause while typing.",
        ],
        [
          "Where is my data stored?",
          "Your profile and primary viewing records belong to your account. We update your last active time while the site is visible. The admin can see your email, registration date, last sign-in and last activity. Goals, rewatches, lists, favourites, pins, bookmarks, cover and read status stay in this browser. Automatic sync is on by default on new devices. You can enable it in Settings if previously off. Clearing browser data can remove unsynced items. Text drafts last for this tab.",
        ],
        [
          "Who can see my data?",
          "Members can see your name, handle, avatar and bio. Private profiles limit films and reviews to approved followers. Notes are private. You choose who sees your Likes tab. Anyone who can see a post can see your like.",
        ],
        [
          "Community guidelines",
          "Mark spoilers and respect others’ privacy. Hide unwanted reviews or mute the author. Muting does not restrict their access.",
        ],
      ];
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5 text-sm">
      <h2 className="font-display text-xl">{tr ? "Yardım ve gizlilik" : "Help & privacy"}</h2>
      <InfoLinks />
      {answers.map(([q, a]) => (
        <ResumeDetails resumeId={"help." + q} key={q}>
          <summary className="cursor-pointer font-medium">{q}</summary>
          <p className="mt-2 leading-relaxed text-muted-foreground">{a}</p>
        </ResumeDetails>
      ))}
      {!!prefs.recent.length && (
        <Button variant="outline" onClick={() => update({ recent: [] })}>
          {tr ? "Son görüntülenenleri temizle" : "Clear recently viewed"}
        </Button>
      )}
      {!!prefs.hiddenReviews.length && (
        <Button variant="outline" onClick={() => update({ hiddenReviews: [] })}>
          {tr ? "Gizlenen gönderileri geri getir" : "Restore hidden posts"}
        </Button>
      )}
      <FeedbackBox />
    </section>
  );
}
