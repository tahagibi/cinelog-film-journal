# CineLog geliştirme durumu

27 Aralık 2026 · Ana referans, kullanıcının onayladığı 25 bölümlük CineLog planıdır. Film oynatma ve açık tema kapsam dışındadır. Sol menü ikonlarını koru.

## Mevcut hesap altyapısıyla çalışan bölümler

- Oturum açma, korumalı ekranlar, İngilizce ve Türkçe dil seçimi, koyu tema, mobil navigasyon, 220 piksel genişliğinde sabit masaüstü menüsü, hesap menüsü, arama ve gönderi kısayolları.
- Takip, gizli profil, istek onaylama ve reddetme, kendi takipçi ve takip edilen listelerinde arama. Fotoğraf seçimi mevcut profil alanına küçük bir JPEG kaydeder.
- Film incelemeleri, puan, spoiler, özel not, yorum, yanıt, beğeni, faydalılık ve bağlantı paylaşımı. Yeni yanıtlar aynı incelemedeki üst yoruma metin bağlantısı taşır.
- Arşiv ve izleme listesinde 30 film, arama, yıl, tür, minimum puan, sıralama ve kaldırmayı geri alma. Filtreler tüm erişilebilir kayıtları tarar. Büyük arşivlerde istemci maliyetini ölç.
- Keşfet, film ve kullanıcı arama, kullanıcı adı tamamlama, tıklanabilir etiketler, benzer zevkler, haftalık yükselen filmler, arkadaş incelemeleri, öneri gerekçeleri ve hızlı liste işlemleri.
- Film incelemeleri ve metin gönderileri çift okla yeniden paylaşılabilir. Özel depolamada yalnızca paylaşan hesap ve orijinal kayıt kimliği tutulur. Akış ve profil görüntülenirken iki hesabın görünürlüğü kontrol edilir. Tekrar basmak paylaşımı geri alır.
- Filmsiz metin gönderileri, beğeniler, yorumlar ve silme için sosyal RPC yokken sunucu özel Supabase Storage alanını (`cinelog-text-v1`) ilk paylaşımda oluşturur. Uygulama sunucusu profil ve kabul edilmiş takip ilişkisini kontrol eder. Film arşivini değiştirmez. Canlı yazma testi bekliyor. Gönderi başına ilk 1000 etkileşim taranır, son 30 yorum açılır. Yeni bir sosyal altyapıya geçerken bu kayıtları taşı ve hesap silme işlemlerinde ilişkili dosyaları da temizle.
- Takip, inceleme ve metin gönderisi etkinlikleri hesap başına tarayıcıda arşivlenir. Tür, tarih ve okunmamış filtreleri, tek tek silme ve toplu okundu işaretleme desteklenir. Uygulama açıkken bildirimler yaklaşık 90 saniyede, akış kontrolü 60 saniyede yenilenir. Uygulama kapalıyken bazı olaylar kaçabilir. Metin gönderilerinde en yeni sekiz gönderinin son 30 etkileşiminden en fazla 35 bildirim alınır. İstek kabulü, bu tarayıcıda kaydedilen istekle eşleşmeye dayanır. Tarih, isteğin gönderildiği tarihtir.
- TMDB verisi mevcut olduğunda özgün ad, Türkiye sınıflandırması, fragman, ekip, benzer yapımlar, seri ve izleme platformları. Katalog modunda oyuncu ve yönetmen eşleşmeleri sınırlıdır.

## Özel mesajlar

- Sosyal RPC yoksa oturum açmış kullanıcıların mesajları sunucu üzerinden özel `cinelog-private-chats-v1` alanına yazılır. İstemciye yönetici anahtarı veya herkese açık fotoğraf bağlantısı verilmez. Uçtan uca şifreleme yoktur.
- Alıcının takip etmediği kişiler yalnızca bir metin isteği gönderebilir. Grup üyeleri daveti kabul ettikten sonraki mesajları görür. Engelleme birebir mesajları ve yeni davetleri kapsar. Ortak gruplardaki mesajlar görünür.
- Açık sohbet 5 saniyede, gelen kutusu 12 saniyede yenilenir. Geçmiş 30’ar mesajla açılır. Gruplar en fazla 10 kişidir. Ortak film listesi, üç öneri modu ve kişi başına değiştirilebilir tek oy desteklenir.
- Depolama çözümü küçük ölçekli kullanım içindir. Oda JSON dosyası 5 MiB ile sınırlıdır. Her güncellemede odanın tamamı yazılır. Fotoğraflar ayrı saklanır. Canlı kullanımdan önce iki ayrı hesapla erişim, engelleme, üyelik iptali ve depolama izinlerini kontrol et. Sosyal RPC etkinleştirilmeden önce özel mesajları ve tercihleri taşı.

## Bu tarayıcıda saklananlar

- Kapak, kişisel film listeleri, dört favori, en fazla üç sabit, kaydedilenler, son görüntülenenler, arama geçmişi, sessize alınan hesaplar ve gizlenen öneriler.
- Tekrar izleme tarihleri, takvim ve yıllık hedef. İlk izleme veritabanındadır. Ek tarihler takvim, hedef ve Wrapped toplamlarına dahildir.
- Bildirim tercihleri, okundu bilgisi ve erişilebilirlik ayarları. Gönderi metni taslağı yalnızca ilgili sekmede saklanır.
- Tarayıcı verileri silinirse bu bilgiler kaybolur. Ortak cihazlarda yerel veriler için hesap değiştirme ve çıkış senaryolarını test et.

## Lovable gerekiyor

1. Lovable Cloud üzerinden şema ve erişim kuralları. Ayrıntılar için [LOVABLE_SOCIAL.md](./LOVABLE_SOCIAL.md) ve [istemci sözleşmesi](./src/lib/social.ts). Mevcut yorum bağlantılarını doğrulayarak parent_id alanına taşı. Silinen üst yorumların yanıtlarını koru. Beğeni sahiplerini gizlerken toplam sayıları koru. Diğer profillerin takip listelerinin görünürlüğünü uygula.
2. Metin gönderilerini sosyal tablolara taşıma, fotoğraf gönderileri, alıntı, anket, yanıt izinleri, gönderi düzenleme ve silme, medya, etiket ve film bağlantıları. İstemcide bazı denetimler yalnızca hizmet hazırsa gösterilir. Anket ve izinler için sözleşme genişletilmeli.
3. Hesaplar arası kalıcı listeler, herkese açık listeler ve arama, favori ve sabitlerin profil sahipliği, kapak depolama, yerel verileri onaylı taşıma. Arama popülerliği için kişisel arama geçmişini yayımlamadan toplu istatistik üret.
4. Cihazlar arası kalıcı bildirim olayları, gerçek zamanlı sayaçlar, tercih senkronizasyonu, kullanıcı engelleme, gizli şikâyet kanalı, moderasyon ve etkileşim izinleri.
5. Mesajlaşmayı kalıcı sosyal tablolara taşı. Gerçek zamanlı teslim, görüldü bilgisi, yazıyor ve çevrimiçi durumları, hesap silindiğinde dosya temizliği ve kötüye kullanım sınırlarını ekle.
6. Yönetilen hesap ekranında dondurma ve silme olanaklarını doğrula. Film notları için film_id indeks ihtiyacını değerlendir. Canlı TMDB erişimini proje sırlarından doğrula.

## Yayın öncesi kalan kontroller

- İki gerçek hesapta gizlilik, bildirimler, takip istekleri, yorum ve geri alma akışlarını doğrula. Otomatik testler gerçek hesap doğrulamasının yerini tutmaz.
- Masaüstünde 1280×832, mobilde 320–430 piksel ve tablette taşma, fontlar, dokunma, gezinme ve kaydırma konumlarını görsel olarak denetle. Türkçe ve İngilizce metinleri son kez kontrol et.
- İşletmeci ve veri işleme ayrıntılarına göre kullanım koşulları ile gizlilik politikasını onaylat. Mevcut yardım sayfası uygulama davranışını açıklar.
