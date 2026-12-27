# CineLog sosyal özellikleri için Lovable Cloud bağlantısı

Mevcut istemci, oturum açmış kullanıcının Supabase bağlantısıyla
`cinelog_social(action text, payload jsonb)` işlevini çağırır.
Bu işlev mevcut şemada yoktur. Lovable üzerinden sunucu tarafını kurarken
`src/lib/social.ts` içindeki dönüş tiplerini ve aşağıdaki işlemleri kullanın.
Bu belge sunucu tarafında uygulanması gereken işleri tarif eder.

## Kimlik ve görünürlük

- Kimliği her çağrıda oturumdan alın. İstemcinin gönderdiği hedef kimliğini
  işlemi yapan kişinin kimliği olarak kabul etmeyin.
- Tabloları, görselleri ve tüm okuma/yazma işlemlerini satır bazlı erişim
  kurallarıyla koruyun. Gizli hesapları, reddedilen istekleri, engelleri ve
  üyelikten çıkarılmayı doğrudan bağlantılarda, aramada, alıntıda, yeniden
  paylaşımda ve bildirimlerde de uygulayın.
- Fotoğrafları özel depolamada tutun. İstemcinin JPEG olarak gönderdiği
  içeriği doğrulayın ve boyutunu sınırlayın. Sadece yetkili izleyiciye
  kısa ömürlü bağlantı döndürün. Görselleri veya mesaj içeriklerini
  uygulama günlüklerine yazmayın.
- Gerçek zamanlı güncelleme için kullanıcıya özel olay kanalları ekleyin.
  İstemcinin mevcut mesaj kutusu yenilemesi 15 saniyede birdir.

## İstemcinin çağırdığı işlemler

| İşlem | Girdi ve davranış |
| --- | --- |
| inbox | Yalnızca çağırana ait odaları, bildirimleri ve ayarları Social olarak döndürür. |
| posts | page sıfırdan başlar. En çok 30 görünür Post döner. stream olarak circle veya explore, ayrıca author, type, id ve term filtrelerini destekler. |
| publish | body, photo, spoiler, repost ve isteğe bağlı original veya review. Kaynak görünürlüğünü kontrol eder, en çok 500 karakter kabul eder. |
| like, reply | post ve liked veya body ile isteğe bağlı parent. Yanıtın aynı gönderide olmasını doğrular. |
| readAll, readRoom | Yalnızca çağıranın bildirimlerini veya room içindeki mesajlarını okundu işaretler. |
| preference, block | key ve enabled ile tercih değiştirir. user ve enabled ile engelleri yönetir. |
| createRoom | members, group ve name alır. Birebir görüşmede aynı çifti tekrar oluşturmaz. Alıcının takip ettiği hesaplar doğrudan yazabilir. Diğerleri yalnızca izin varsa istek gönderebilir. |
| answerRoom | Hedef kullanıcı room ve accept ile karar verir. Kabulden önce yalnızca bir başlangıç metni gönderilebilir. |
| invite, removeMember, leave, muteRoom | room ile birlikte sırasıyla username, user, ek girdi olmadan ayrılma veya muted. Üye yönetimi yöneticiye aittir. |
| message, react | room, body, film, photo ve reply ile mesaj gönderir. Tepkiler için message ve emoji kullanır. Yanıt ve tepki aynı odadaki görünür mesaja ait olmalıdır. |
| groupFilm, watched | room ve ref kullanır. Aynı film bir kez eklenir. Öneren kişi kaydedilir. watched değeri ortak izlenme durumunu değiştirir. |
| poll | room ve mode alır. Varsayılan approval, diğer seçenekler open ve closed. |
| suggest, approveOption, removeOption | room, poll ve ref. Taslak aşamasında çalışır. Kapalı ankette yalnızca kurucu önerir. Açık ankette kişi başına bir öneri vardır. Onaylı ankette kurucu karar verir. |
| startVote | Yalnızca kurucu 2–10 farklı onaylı filmle başlatır. duration dakika cinsindendir. Seçenekler başlangıçta kilitlenir. |
| vote | room, poll ve ref. Her üye için tek oyu atomik olarak ekler veya değiştirir. Sunucu saatiyle süresi bitmiş oylamayı reddeder. |

Süre dolduğunda kazananları veya eşitliği gruba tek seferde duyurun.
Hiç oy verilmemişse kazanan ilan etmeyin. Aynı film için katalog kimliği
ile TMDB kimliğini tek eşleşmeye indirgeyin.

Takip, istek, kabul, beğeni, yorum, yanıt, yeniden paylaşım, alıntı,
etiketlenme ve faydalılık puanı olaylarını mevcut inceleme tabloları
dahil sunucuda üretin. Kullanıcının kendi işlemleri için bildirim üretmeyin.

## Sonraki bağlantılar ve kabul kontrolleri

- Özel listeler, dört favori, üç sabit gönderi, kaydedilenler ve sessize
  alınanlar şu anda tarayıcıda saklanır. Hesap eşitlemesi için kullanıcıya
  ait ayrı depolama ve açık görünürlük ayarları gerekir. Özel listeleri
  otomatik olarak herkese açmayın.
- Hesap silme ve dondurmayı Lovable Auth yaşam döngüsüne bağlayın.
  Kimlik doğrulaması ve açık onay olmadan kalıcı silme yapmayın.
- İki üye ve bir dış hesapla gizlilik, istek kabulü, engelleme,
  gruptan çıkarma, süre bitimi, aynı anda kullanılan oylar ve kaynağı
  silinen alıntıları kontrol edin. Yetki denetimlerini doğrudan RPC
  çağrılarıyla da doğrulayın.
