# CineLog geliştirme durumu

28 Aralık 2026 · Ana referans, kullanıcının onayladığı 25 bölümlük CineLog planıdır. Film oynatma ve açık tema kapsam dışındadır. Sol menü ikonlarını koru.

## Cihazlar ve güvenlik

- Ayarlar → Verilerim bölümünden her cihazda otomatik eşitleme açılabilir. Listeler, favoriler, sabitler, kayıtlar, tekrar izlemeler, hedefler, bildirim tercihleri, gizlenenler, sessize alma ve görünüm ayarları özel hesap kopyasına yazılır. Sürüm çakışırsa iki kopyadan birini seç. Manuel yedek ayrı kalır. Kapak, taslaklar ve arama geçmişi otomatik aktarılmaz.
- Bulut kopyalarını ve vitrini silme işlemi onay ister. Özel otomatik kopyayı, manuel yedeği ve vitrini kaldırır. Yerel veriler, hesap, paylaşımlar ve mesajlar korunur. Başka bir cihazın eski kopyayı otomatik geri yüklemesini sürüm işareti önler.
- Birebir mesajlarda görüldü bilgisi var. Supabase Realtime bağlantısında sohbet, metin etkileşimleri ve eşitleme için içerik taşımayan yenileme sinyalleri kullanılır. Takip olayları için veritabanı yayını gerekir. Düzenli sorgular çalışmaya devam eder.
- Yeni engeller özel depolamadaki gönderilere, etkileşimlere ve mesajlara iki yönde uygulanır. Eski mesaj engellerinin ters yön dizini için geçiş gerekir. Ortak grup mesajları ve mevcut takipler kalır. İnceleme ve takip tablolarında engel şu anda arayüz filtresidir.
- Şikâyetler profil, inceleme, metin gönderisi, yorum ve mesajlarda kullanılabilir. Sunucu erişimi doğrular, kimlikleri, nedeni ve tarihi özel cinelog-private-chats-v1 alanındaki reports dizinine kaydeder. İçerik kopyalanmaz. İnceleme yetkisi ve yaptırım akışı ayrıca kurulmalı.

## 28 Aralık güncellemesi

- Ana sayfa ve profil inceleme, repost, fotoğraf ve metinleri tek listede birleştiriyor. Takip akışı zaman sıralı. Sana özel bölümünde önerilen, en yeni ve popüler sıraları var. Popüler sırası yüklenmiş gönderilerdeki beğeni ve yorum toplamını kullanıyor.
- Gönderi sahibi metni, spoiler durumunu ve yanıt izinlerini değiştirebilir veya gönderiyi silebilir. İlk paylaşımda dört fotoğraf, iki ile dört seçenekli anket ve alıntı destekleniyor. Metin taslağı fotoğraf ve anketleri içermez. Fotoğraf ve anketler paylaşıldıktan sonra değiştirilemez.
- Filmsiz gönderi yorumlarında yanıt, spoiler, beğeni, düzenleme ve silme bulunuyor. İnceleme yorumlarında spoiler, bağlantı, yanıtları daraltma ve yüklenen konuşmaları sıralama var. İnceleme yorumlarının veritabanında güncelleme yetkisi yok.
- Ayarlar sekiz kategoriye ayrıldı. Profil vitrininde kullanıcı, kayıtlı kapak, favori film, sabit gönderi ve kişisel listelerden istediklerini ayrıca paylaşır. Vitrin bir kopyadır. Yerel değişiklikleri yansıtmak veya artık paylaşılmayacak içerikleri kaldırmak için vitrini güncelle ya da kaldır. Gizli profili sadece sahibi ve onaylanan takipçiler görebilir.
- Verilerim bölümünde listeler, favoriler, kaydedilenler, sabitler, hedefler ve tekrar izlemeleri dosyaya veya özel hesap yedeğine aktarabilirsin. Hesap yedeği 1,5 MB ile sınırlı ve manuel. Tek yedeği geri yüklemek yerel altı kategoriyi değiştirir.
- Arşiv ve izleme listesi CSV önizleme, içe ve dışa aktarma, toplu seçim ve listeye ekleme destekliyor. CSV aktarımı her onayda en fazla 30 satır işler. İlk arama sayfasında ad ve varsa yıl ile tek eşleşme aranır. IMDb puanları beşe dönüştürülür. Eksik izleme tarihi için önce puan tarihi, ardından bugün kullanılır. Hatalı veya belirsiz sonuçlar ve yinelenen satırlar atlanır.
- Keşfet’te yüklü filmler sıralanabilir ve rastgele film seçilebilir. Aramada @ ve # kısayolları, özel listelerde arama, sıralama, metin kopyalama ve silmeyi geri alma var. Öneriler artık kullanıcının tüm izleme sayfalarını tarar. Yerel aday havuzu son 400 filmdir.
- Yıllık özette aylık izlemeler, aktif günler, farklı filmler, aynı yıldaki tekrarlar ve önceki yılla karşılaştırma var. TMDB verisinde yapım ülkesi ve diğer seri filmlerinin izleme durumu gösterilir.
- Sohbetlerde okunmamış filtresi, sohbet arama, yüklenen mesajlarda film, fotoğraf ve metin arama, alıntıya dönme ve son mesaja gitme var. Grup listesi aranabilir. Oylamada kalan süre, beraberlik ve kazananı listeye ekleme var.

## Mevcut hesap altyapısıyla çalışan bölümler

- Oturum açma, korumalı ekranlar, İngilizce ve Türkçe dil seçimi, koyu tema, mobil navigasyon, 220 piksel genişliğinde sabit masaüstü menüsü, hesap menüsü, arama ve gönderi kısayolları.
- Takip, gizli profil, istek onaylama ve reddetme, kendi takipçi ve takip edilen listelerinde arama. Fotoğraf seçimi mevcut profil alanına küçük bir JPEG kaydeder.
- Film incelemeleri, puan, spoiler, özel not, yorum, yanıt, beğeni, faydalılık ve bağlantı paylaşımı. Yeni yanıtlar aynı incelemedeki üst yoruma metin bağlantısı taşır.
- Arşiv ve izleme listesinde 30 film, arama, yıl, tür, minimum puan, sıralama ve kaldırmayı geri alma. Filtreler tüm erişilebilir kayıtları tarar. Büyük arşivlerde istemci maliyetini ölç.
- Keşfet, film ve kullanıcı arama, kullanıcı adı tamamlama, tıklanabilir etiketler, benzer zevkler, haftalık yükselen filmler, arkadaş incelemeleri, öneri gerekçeleri ve hızlı liste işlemleri.
- Film incelemeleri ve metin gönderileri çift okla yeniden paylaşılabilir. Özel depolamada yalnızca paylaşan hesap ve orijinal kayıt kimliği tutulur. Akış ve profil görüntülenirken iki hesabın görünürlüğü kontrol edilir. Tekrar basmak paylaşımı geri alır.
- Filmsiz metin gönderileri, beğeniler, yorumlar ve silme için sosyal RPC yokken sunucu özel Supabase Storage alanını (`cinelog-text-v1`) ilk paylaşımda oluşturur. Uygulama sunucusu profil ve kabul edilmiş takip ilişkisini kontrol eder. Film arşivini değiştirmez. Canlı yazma testi bekliyor. Etkileşimler 500 kayıtlık sayfalarla taranır, yorumlar 25’er açılır. Fotoğraflar, profil vitrini ve özel hesap yedeği için cinelog-post-media-v1 kullanılır. Bu alanın herkese kapalı olması gerekir. Yeni bir sosyal altyapıya geçerken bu kayıtları taşı ve hesap silme işlemlerinde ilişkili dosyaları da temizle.
- Takip, inceleme ve metin gönderisi etkinlikleri hesap başına tarayıcıda arşivlenir. Tür, tarih ve okunmamış filtreleri, tek tek silme ve toplu okundu işaretleme desteklenir. Uygulama açıkken bildirimler yaklaşık 90 saniyede, akış kontrolü 60 saniyede yenilenir. Uygulama kapalıyken bazı olaylar kaçabilir. Metin gönderilerinde en yeni sekiz gönderinin son 30 etkileşiminden en fazla 35 bildirim alınır. Repost, alıntı, bahsetme ve yanıt olaylarının en yeni 100 kaydı özel alandan okunur. Okundu ve silindi işaretleri hesaba yazılır. Geçmişin tamamı eşitlenmez. İstek kabulü, bu tarayıcıda kaydedilen istekle eşleşmeye dayanır. Tarih, isteğin gönderildiği tarihtir.
- TMDB verisi mevcut olduğunda özgün ad, Türkiye sınıflandırması, fragman, ekip, benzer yapımlar, seri ve izleme platformları. Katalog modunda oyuncu ve yönetmen eşleşmeleri sınırlıdır.

## Özel mesajlar

- Sosyal RPC yoksa oturum açmış kullanıcıların mesajları sunucu üzerinden özel `cinelog-private-chats-v1` alanına yazılır. İstemciye yönetici anahtarı veya herkese açık fotoğraf bağlantısı verilmez. Uçtan uca şifreleme yoktur.
- Alıcının takip etmediği kişiler yalnızca bir metin isteği gönderebilir. Grup üyeleri daveti kabul ettikten sonraki mesajları görür. Engelleme birebir mesajları ve yeni davetleri kapsar. Ortak gruplardaki mesajlar görünür.
- Açık sohbet 5 saniyede, gelen kutusu 12 saniyede yenilenir. Geçmiş 30’ar mesajla açılır. Gruplar en fazla 10 kişidir. Ortak film listesi, üç öneri modu ve kişi başına değiştirilebilir tek oy desteklenir.
- Depolama çözümü küçük ölçekli kullanım içindir. Oda JSON dosyası 5 MiB ile sınırlıdır. Her güncellemede odanın tamamı yazılır. Fotoğraflar ayrı saklanır. Canlı kullanımdan önce iki ayrı hesapla erişim, engelleme, üyelik iptali ve depolama izinlerini kontrol et. Sosyal RPC etkinleştirilmeden önce özel mesajları ve tercihleri taşı.

## Varsayılan olarak bu tarayıcıda saklananlar

- Kapak, kişisel film listeleri, dört favori, en fazla üç sabit, kaydedilenler, son görüntülenenler, arama geçmişi, sessize alınan hesaplar ve gizlenen öneriler.
- Tekrar izleme tarihleri, takvim ve yıllık hedef. İlk izleme veritabanındadır. Ek tarihler takvim, hedef ve Wrapped toplamlarına dahildir.
- Bildirim tercihleri, geçmiş arşivi ve erişilebilirlik ayarları. Gönderi metni taslağı yalnızca ilgili sekmede saklanır.
- Tarayıcı verileri silinirse bu bilgiler kaybolur. Ortak cihazlarda yerel veriler için hesap değiştirme ve çıkış senaryolarını test et.

## Lovable gerekiyor

1. Lovable Cloud üzerinden şema ve erişim kuralları. Ayrıntılar için [LOVABLE_SOCIAL.md](./LOVABLE_SOCIAL.md) ve [istemci sözleşmesi](./src/lib/social.ts). Mevcut yorum bağlantılarını doğrulayarak parent_id alanına taşı. Silinen üst yorumların yanıtlarını koru. Beğeni sahiplerini gizlerken toplam sayıları koru. Diğer profillerin takip listelerinin görünürlüğünü uygula.
2. Özel depolamadaki gönderiler, fotoğraflar, yanıtlar, anketler, alıntılar ve bildirimleri kalıcı sosyal tablolara taşı. Geçişten önce sosyal RPC açılırsa düzenleme, fotoğraf ve anket özellikleri farklı davranabilir.
3. Ortak liste dizini ve herkese açık liste arama için izinli bir indeks ekle. Yerel verileri kullanıcının onayıyla taşı.
4. Cihazlar arası kalıcı bildirim olayları, veritabanı yayınları, eski engellerin aktarımı, veritabanında karşılıklı engelleme, moderatör yetkileri ve yaptırım kayıtları.
5. Mesajlaşmayı kalıcı sosyal tablolara taşı. Teslim garantisi, yazıyor ve çevrimiçi durumları, hesap silindiğinde dosya temizliği ve kötüye kullanım sınırlarını ekle.
6. Yönetilen hesap ekranında dondurma ve silme olanaklarını doğrula. Film notları için film_id indeks ihtiyacını değerlendir. Canlı TMDB erişimini proje sırlarından doğrula.

## Yayın öncesi kalan kontroller

- Otomatik testlerde örnek veri ve taklit depolama kullanılıyor. Gerçek hesapla dosya oluşturma, yükleme, sahiplik, erişim iptali, kota ve silme senaryolarını doğrula. Geri alınan repostlar ve silinen gönderiler için yalnızca referans içeren geçmiş bildirimler kalabilir. Büyük anketler her oy için bir dosya okur. Ölçek testi yapılmalı.
- Yönetilen dosyaların yalnızca biçimlendirme kontrolü hariç tutuldu. Şema ve üretilen kod değiştirilmedi. Son tarayıcı denemesinde yerel test sayfasına bağlantı kurulamadı.

- İki gerçek hesapta gizlilik, bildirimler, takip istekleri, yorum ve geri alma akışlarını doğrula. Otomatik testler gerçek hesap doğrulamasının yerini tutmaz.
- Masaüstünde 1280×832, mobilde 320–430 piksel ve tablette taşma, fontlar, dokunma, gezinme ve kaydırma konumlarını görsel olarak denetle. Türkçe ve İngilizce metinleri son kez kontrol et.
- İşletmeci ve veri işleme ayrıntılarına göre kullanım koşulları ile gizlilik politikasını onaylat. Mevcut yardım sayfası uygulama davranışını açıklar.
