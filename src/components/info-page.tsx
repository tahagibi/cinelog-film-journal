import { titles, type InfoKey } from "@/lib/info-titles";
import { Brand } from "./brand";
import { LangSwitch } from "./language";
import { InfoLinks } from "./info-links";
import { useLang } from "@/lib/i18n";
import { ShieldCheck, ScrollText, Users, History } from "lucide-react";

const icons = {
  privacy: ShieldCheck,
  terms: ScrollText,
  "community-guidelines": Users,
  changelog: History,
};
type Copy = Record<InfoKey, [string, string][]>;
const tr: Copy = {
  privacy: [
    [
      "Veri sorumlusu ve iletişim",
      "CineLog’da kişisel verilerinin işlenmesinden Taha Özdemir sorumludur. Hesabınla giriş yaptıktan sonra Ayarlar → Yardım → Geri bildirim bölümünden gizlilikle ilgili soru ve taleplerini iletebilirsin. Mesajına şifreni veya giriş kodunu ekleme.",
    ],
    [
      "Hangi bilgiler toplanır?",
      "Kayıt ve profil formlarında e-posta adresini, kullanıcı adını ve eklediğin profil bilgilerini alırız. İzlemelerini, puanlarını, notlarını, listelerini, hatırlatıcılarını, paylaşımlarını, yüklediğin görselleri, mesajlarını ve sosyal etkileşimlerini kullandığın özelliklere göre kaydederiz.",
    ],
    [
      "Oturumlar ve güvenlik",
      "Oturum açtığında ve siteyi kullandığında IP adresi, tarayıcı bilgisi, oturum zamanları, son etkinlik ve hata bilgileri otomatik olarak işlenebilir. Yönetici e-posta adresini, kayıt, son giriş ve son etkinlik zamanlarını görebilir. Cihaz adı tarayıcı bilgisinden tahmin edilir.",
    ],
    [
      "Amaç ve hukuki dayanak",
      "Hesabını işletmek, arşivini saklamak ve seçtiğin sosyal özellikleri sunmak için sözleşmenin kurulması veya ifasıyla doğrudan ilgili ve gerekli verileri işleriz. Güvenlik, hata takibi ve kötüye kullanımın önlenmesinde temel haklarına zarar vermemek kaydıyla meşru menfaate, zorunlu resmî taleplerde hukuki yükümlülüğe dayanırız.",
    ],
    [
      "Kimler görebilir?",
      "Adın, kullanıcı adın, profil fotoğrafın ve biyografin üyelere görünür. Gizli hesapta filmlerini ve incelemelerini onayladığın takipçiler görebilir. Özel notların hesabına özeldir. Gönderiyi görebilenler beğenini de görebilir. Mesajlar sohbet katılımcılarıyla paylaşılır.",
    ],
    [
      "Hizmet sağlayıcıları",
      "Vercel siteyi sunar. Supabase hesabını, oturumlarını, verileri ve dosyaları yönetir. Film sorguları ve görseller için TMDB, yazı tipleri için Google Fonts kullanılır. Dış kaynaklar yüklenirken IP adresin ve tarayıcı bilgilerin sağlayıcılara iletilebilir. Parola sızıntısı kontrolünde sunucu Pwned Passwords’a parola özetinin yalnızca ilk beş karakterini iletir. Sağlayıcıların altyapısına bağlı olarak veriler yurt dışında işlenebilir.",
    ],
    [
      "Tarayıcıda ve hesapta saklama",
      "Tarayıcı oturum bilgilerini, dilini ve bazı tercihlerini saklar. Metin taslakları sekme oturumu boyunca tutulur. Site verilerini temizlemek eşitlenmemiş kayıtları silebilir. Hesap kayıtları ilgili özelliği kullandığın sürece saklanır. Hesabı dondurmak verilerini korur. Kalıcı silme profilini, gönderilerini ve arşivini kaldırır. Gönderilmiş mesajlar alıcılarda kalabilir.",
    ],
    [
      "Hakların ve kontrollerin",
      "Ayarlar → Verilerim bölümünden verilerini dışa aktarabilirsin. KVKK kapsamında verilerinin işlenip işlenmediğini, amacını, aktarım yapılan kişileri ve kullanımın amaca uygunluğunu öğrenebilir, yanlış bilgilerin düzeltilmesini, şartları oluştuğunda silinmesini veya yok edilmesini ve işlemlerin alıcılara bildirilmesini isteyebilirsin. Yalnızca otomatik analizle aleyhine oluşan sonuca itiraz edebilir, hukuka aykırı işlemenin yol açtığı zararın giderilmesini talep edebilirsin.",
    ],
  ],
  terms: [
    [
      "Hizmetin kapsamı",
      "CineLog, Taha Özdemir tarafından sunulan bir film günlüğü ve paylaşım platformudur. Film izleme geçmişini tutabilir, listeler oluşturabilir, inceleme yazabilir ve diğer üyelerle konuşabilirsin. CineLog üzerinden film yayını yapılmaz.",
    ],
    [
      "Hesabın",
      "Erişebildiğin bir e-posta adresi kullan. Şifreni ve doğrulama kodlarını gizli tut. Tanımadığın bir oturum görürsen Ayarlar → Hesap bölümünden tüm cihazlardan çıkış yap ve şifreni değiştir.",
    ],
    [
      "Paylaştığın içerikler",
      "Yazı ve görsellerin üzerindeki hakların sende kalır. Yalnızca paylaşmaya yetkili olduğun içerikleri yükle. Paylaşım yaptığında CineLog’a içeriğini hizmeti sunmak için saklama, biçimlendirme ve görünürlük tercihlerine göre gösterme izni verirsin. Başkalarının içeriklerini izinsiz yeniden yayımlama.",
    ],
    [
      "Kullanım sınırları",
      "Topluluk kuralları gönderiler, yorumlar, profiller ve mesajlar için geçerlidir. Başkasının hesabına erişmeye çalışma, izinsiz veri toplama veya hizmeti aksatma. İhlal hâlinde içerik kaldırılabilir veya hesap erişimi kısıtlanabilir. Bir karara itiraz etmek için Ayarlar → Yardım → Geri bildirim yolunu kullanabilirsin.",
    ],
    [
      "Film bilgileri ve değişiklikler",
      "Film verileri ve görseller TMDB’den gelir. Bu ürün TMDB API’sini kullanır. TMDB bu ürünü onaylamaz veya desteklemez. Vizyon tarihleri değişebilir. Hatırlatıcılar uygulama içinde gösterilir. Özelliklerdeki yenilikleri Sürüm geçmişi sayfasından takip edebilirsin.",
    ],
    [
      "Hesabını kapatma",
      "Ayarlar → Hesap bölümünden hesabını dondurabilir veya kalıcı olarak silebilirsin. Silmeden önce saklamak istediğin verileri dışa aktar. Kalıcı silme geri alınamaz. Yasal hakların saklıdır.",
    ],
  ],
  "community-guidelines": [
    [
      "Filmi tartış, kişiyi hedef alma",
      "Bir incelemeye katılmadığında nedenini anlat. Hakaret, tehdit, ısrarlı mesaj, ayrımcılık ve toplu hedef gösterme kabul edilmez.",
    ],
    [
      "Spoiler uyarısını kullan",
      "Finali, sürpriz bir karakteri ya da olay örgüsünü açıklıyorsan paylaşmadan önce spoiler seçeneğini aç. Başlıkta, görselde ve alıntıya eklediğin yorumda sürprizi açık etme.",
    ],
    [
      "Özel bilgileri koru",
      "İzin almadan başkasının fotoğrafını, özel mesajını, adresini veya iletişim bilgisini paylaşma. Başkasını ya da resmî bir hesabı taklit etme.",
    ],
    [
      "Güvenli ve özgün içerik paylaş",
      "Taciz, istismar, rıza dışı mahrem görüntüler ve şiddete teşvik yasaktır. Korsan yayın bağlantısı, dolandırıcılık, spam ve yapay etkileşim paylaşma. Alıntının kaynağını belirt ve telif haklarına saygı göster.",
    ],
    [
      "Bir ihlal gördüğünde",
      "Gönderinin üç nokta menüsünden Şikayet et seçeneğini kullan. İstenmeyen etkileşimler için hesabı engelleyebilirsin. Sessize almak yalnızca senin gördüklerini değiştirir. Bildirimi açıklarken özel bilgileri yeniden paylaşma.",
    ],
    [
      "İnceleme ve itiraz",
      "Yönetim bildirimi değerlendirerek içeriği kaldırabilir veya hesabı kısıtlayabilir. Bir hata olduğunu düşünüyorsan Ayarlar → Yardım → Geri bildirim bölümüne ilgili bağlantıyı ve kısa açıklamanı gönder.",
    ],
  ],
  changelog: [
    [
      "2 Ocak 2027 · Yardım",
      "Gizlilik politikası, kullanım koşulları, topluluk kuralları ve sürüm geçmişine giriş yapmadan da ulaşabilirsin.",
    ],
    [
      "2 Ocak 2027 · Hesap güvenliği",
      "Ayarlar → Hesap bölümünde açık oturumlarını inceleyebilir ve onay vererek tüm cihazlardan çıkış yapabilirsin.",
    ],
    [
      "2 Ocak 2027 · Vizyon hatırlatıcıları",
      "Türkiye vizyon tarihi belli olan filmler için vizyon günü, bir gün önce veya bir hafta önce uygulama içi bildirim seçebilirsin.",
    ],
    [
      "1 Ocak 2027 · Listeler ve incelemeler",
      "Herkese açık listeleri kendi hesabına kopyalayabilir, ortak izlediğin filmleri karşılaştırabilir ve takip ettiğin kişilerin yeni incelemelerine abone olabilirsin. Kendi gönderilerinin son beş düzenlemesini görebilirsin.",
    ],
  ],
};
const en: Copy = {
  privacy: [
    [
      "Controller and contact",
      "Taha Özdemir is the data controller for CineLog. Sign in and open Settings → Help → Feedback for privacy questions and requests. Never include your password or sign-in code.",
    ],
    [
      "Information collected",
      "We collect your email, username and profile details through account forms. Depending on the features you use, we store viewing history, ratings, notes, lists, reminders, posts, uploaded images, messages and social interactions.",
    ],
    [
      "Sessions and security",
      "Sign-in and site activity may automatically generate IP, browser, session, last activity and error data. Administrators can see your email, registration, last sign-in and activity times. Device labels are estimates based on browser information.",
    ],
    [
      "Purposes and legal grounds",
      "We process information directly necessary to enter into or perform our agreement with you to run your account, store your vault and provide the social features you choose. We rely on legitimate interests for security, error monitoring and abuse prevention where this does not harm your fundamental rights, and on legal obligations for compulsory official requests.",
    ],
    [
      "Visibility",
      "Members can see your name, username, avatar and bio. A private account limits films and reviews to approved followers. Personal notes are private to your account. People who see a post can see your like. Messages are shared with conversation participants.",
    ],
    [
      "Service providers",
      "Vercel hosts the site. Supabase manages accounts, sessions, data and files. TMDB provides film search and images. Google Fonts supplies typefaces. Loading external resources may send providers your IP address and browser information. For breach checks our server sends only the first five characters of a password hash to Pwned Passwords. Providers may process information outside Türkiye.",
    ],
    [
      "Browser storage and retention",
      "Your browser stores session details, language and some preferences. Text drafts last for the tab session. Clearing site data can remove unsynced entries. Account records are kept while you use the relevant features. Deactivation preserves your data. Permanent deletion removes your profile, posts and vault. Recipients may retain earlier messages.",
    ],
    [
      "Rights and controls",
      "Export your data under Settings → My data. Under Türkiye’s data protection law you can ask whether and how we process data, who receives it and whether use matches its purpose. You can request corrections, deletion or destruction when eligible, and notice of those changes to recipients. You can object to adverse outcomes based solely on automated analysis and seek compensation for damage caused by unlawful processing.",
    ],
  ],
  terms: [
    [
      "Service",
      "Taha Özdemir provides CineLog as a film journal and social platform. You can track films, make lists, publish reviews and talk to members. CineLog does not stream movies.",
    ],
    [
      "Your account",
      "Use an email address you can access. Keep passwords and verification codes private. If you see an unfamiliar session, sign out on all devices under Settings → Account and change your password.",
    ],
    [
      "Your content",
      "You retain your rights to your writing and images. Only upload material you have permission to share. By sharing it you allow CineLog to store, format and display it according to your visibility choices to operate the service. Do not republish others’ work without permission.",
    ],
    [
      "Limits on use",
      "Community guidelines apply to posts, comments, profiles and messages. Do not access other accounts, collect data without permission or disrupt the service. Violations may result in content removal or restricted access. You can appeal through Settings → Help → Feedback.",
    ],
    [
      "Film data and changes",
      "Film information and images come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Release dates may change. Reminders appear in the app. See Release notes for feature updates.",
    ],
    [
      "Closing your account",
      "Deactivate or permanently delete your account under Settings → Account. Export anything you want to keep first. Permanent deletion cannot be undone. Your statutory rights remain unaffected.",
    ],
  ],
  "community-guidelines": [
    [
      "Discuss the film, respect the person",
      "Explain why you disagree with a review. Insults, threats, repeated unwanted messages, discrimination and coordinated harassment are unacceptable.",
    ],
    [
      "Mark spoilers",
      "Enable the spoiler warning before revealing endings, surprise appearances or plot twists. Keep surprises out of titles, images and the text you add to quotes.",
    ],
    [
      "Protect privacy",
      "Ask before sharing someone’s photos, private messages, address or contact details. Never impersonate another person or an official account.",
    ],
    [
      "Share safe, original content",
      "Harassment, exploitation, nonconsensual intimate imagery and incitement to violence are prohibited. Avoid piracy links, scams, spam and artificial engagement. Credit sources and respect copyright.",
    ],
    [
      "Report a problem",
      "Choose Report from the three-dot menu on a post. Block accounts to limit unwanted interactions. Muting only changes what you see. Avoid repeating private details in reports.",
    ],
    [
      "Review and appeal",
      "Moderators may remove content or restrict accounts after reviewing reports. If you think a decision was mistaken, send the relevant link and a brief explanation through Settings → Help → Feedback.",
    ],
  ],
  changelog: [
    [
      "2 January 2027 · Help",
      "Read the privacy policy, terms of use, community guidelines and release notes without signing in.",
    ],
    [
      "2 January 2027 · Account security",
      "Review sessions under Settings → Account and confirm to sign out on all devices.",
    ],
    [
      "2 January 2027 · Release reminders",
      "For films with a confirmed Turkish cinema release, choose an in-app reminder on the day, a day before or a week before.",
    ],
    [
      "1 January 2027 · Lists and reviews",
      "Copy public lists, compare films you both watched and subscribe to new reviews from people you follow. View the last five edits of your own posts.",
    ],
  ],
};
export function InfoPage({ page }: { page: InfoKey }) {
  const { lang, t } = useLang();
  const turkish = lang === "tr";
  const Icon = icons[page];
  const history = page === "changelog";
  return (
    <div className="mx-auto min-h-screen max-w-3xl px-5 pb-12 sm:px-8">
      <header className="flex items-center justify-between border-b py-5">
        <a href="/" aria-label={turkish ? "CineLog ana sayfa" : "CineLog home"}>
          <Brand />
        </a>
        <LangSwitch />
      </header>
      <div className="my-4">
        <InfoLinks current={page} />
      </div>
      <main>
        <div className="mb-8 mt-9">
          <Icon className="mb-4 size-7 text-primary" aria-hidden />
          <h1 className="font-display text-3xl font-bold sm:text-4xl">{t(titles[page])}</h1>
          {!history && (
            <p className="mt-3 text-sm text-muted-foreground">
              {turkish ? "Son güncelleme · 2 Ocak 2027" : "Last updated · 2 January 2027"}
            </p>
          )}
        </div>
        <div
          className={
            history ? "space-y-7 border-l pl-5" : "divide-y rounded-2xl border bg-card px-5 sm:px-7"
          }
        >
          {(turkish ? tr : en)[page].map(([title, body]) => (
            <section key={title} className={history ? "relative" : "py-5"}>
              {history && (
                <span
                  aria-hidden
                  className="absolute top-2 -left-[25px] size-2 rounded-full bg-primary"
                />
              )}
              <h2 className="font-semibold">{title}</h2>
              <p className="mt-2 text-sm leading-7 text-foreground/80 sm:text-base sm:leading-7">
                {body}
              </p>
            </section>
          ))}
        </div>
      </main>
      <footer className="mt-8 flex flex-wrap justify-between gap-4 border-t py-5 text-sm">
        <a className="underline underline-offset-4" href="/">
          {turkish ? "Ana sayfaya dön" : "Return home"}
        </a>
        <a href="/login?next=%2Fsettings%3Fsection%3Dhelp" className="underline underline-offset-4">
          {turkish ? "Geri bildirim (giriş gerekli)" : "Feedback (sign-in required)"}
        </a>
      </footer>
    </div>
  );
}
