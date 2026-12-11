# İlerleme

Son güncelleme: 2026-12-11

## Şu anki aşama

Plan 7 tamamen bitti, Task 13 dahil: FCM çalışıyor, deneme bildirimi telefona geldi (2026-12-08). Plan 8 (geri bildirim 2) uygulandı ve `main`e birleştirildi (2026-12-08). Plan 8 canlıda (2026-12-09): backend Railway'de, mobil EAS Update `preview` (son grup b88df465). Canlı veritabanı kullanıcı tarafından `TRUNCATE app_user, pension, push_ticket RESTART IDENTITY CASCADE` ile sıfırlandı (2026-12-09); pansiyon baştan kurulacak. Ardından düzeltme (03b1a8e): silinmiş kullanıcının token`ı `/api/me`de 401 alır (önce 500 → "sunucuya ulaşılamadı" döngüsü), açılış ekranı gerçek hata mesajını gösterir. "Bu odanın tarihleri farklı" artık sadece eklenen odalarda (ilk oda hep rezervasyon tarihlerinde). Plan 9 (görsel tasarım) uygulandı, `main`e birleştirildi ve EAS Update ile gönderildi (2026-12-09, grup 444970fd). Kullanıcı telefonda denedi, 13 maddelik geri bildirim verdi; Plan 10 (geri bildirim 3) uygulandı ve `main`e birleştirildi (2026-12-10): tema seçimi, düğmeler küçük ve üç tip, kendi uyarı penceresi, sabit alt şeritler kalktı, klavye kütüphanesi, oda kartında ✕ ve dolu odanın otomatik çıkması, Bugün kartları, adlı davetler, "Doluluk" → "Takvim".

Notlar:
- Railway otomatik dağıtmıyordu: Railway GitHub uygulaması depoda kurulu değildi ("Could not load branches"). Kullanıcı 2026-12-09'da bağlantıyı yeniledi ve dağıttı. Her backend değişikliğinden sonra Railway'de son dağıtımın commit'i yine kontrol edilir.
- `eas update` komutu: `npx eas update --channel preview --environment preview --platform android --message "..."` (web paketi yok, `--platform android` şart).
- **Dağıtım sırası:** önce backend (Railway), sonra mobil (EAS Update / APK). Eski backend, yeni uygulamanın oda başına tarihlerini sessizce yok sayar (Spring bilinmeyen alanı atar) ve her odayı ortak tarihe kaydeder.
- **Plan 10'dan itibaren uygulama 1.1.0** (`react-native-keyboard-controller` native modül). `runtimeVersion` = uygulama sürümü, yani 1.0.0 APK'lar yeni EAS Update'leri almaz; yeni APK şart. Backend V7 (davet adı) eski uygulamayla uyumlu.
- Plan 8'deki mobil değişiklikler native değil (bildirim kanalı JS'te açılıyor), EAS Update ile gönderilebilir; yeni APK gerekmez.
- Kullanıcı Plan 7 sonunda "katsız kurulum seçeneği istenir mi" sorusunu yanıtlamadı; tekrar sorma.

Canlıya çıkışta nerede kaldık (2026-12-06):
- Railway hesabı açıldı (GitHub ile), proje oluşturuldu.
- `Postgres` servisi kuruldu: Online, `postgres-volume` diski var.
- Depo GitHub'dan bağlandı ("Deploy Repo"). Servis şu an `pansion-rezeration` adıyla duruyor ve "Build failed". Bu beklenen bir durum: kök klasör ve değişkenler henüz ayarlanmadı.
- Backend servisinin adı `pansion-rezeration` olarak kaldı (kullanıcının kararı; rehberdeki `backend` = bu servis). Root Directory `/backend`, Watch Paths `backend/**`, Healthcheck `/actuator/health` ve 8 değişken girildi (`GOOGLE_CLIENT_IDS=henuz-yok`). Deploy başarılı, servis Online (2026-12-06).
- Canlı adres: https://pansion-rezeration-production.up.railway.app — `scripts/smoke.sh` → `OK` (2026-12-06). Rehber Bölüm 2 bitti.
- Bölüm 3 (yedek) ve Bölüm 4 (geri yükleme denemesi) ertelendi (kullanıcının kararı, 2026-12-06): deneme hesabında yedek oluşturulamıyor (panel "Upgrade to Pro" diyor). Baba uygulamayı gerçekten kullanmaya başlayınca ücretli plana geçilip yedekler açılacak; o zamana kadar veri kaybolursa geri dönüş yok. Hobby'de yedek açılabiliyor mu, Pro mu gerekiyor, geçerken kontrol edilecek (Pro daha pahalı, maliyet tahmini değişir).
- Bölüm 5 bitti (2026-12-06): Expo hesabı `emresahbudakai` (kişisel hesap; ayrıca boş bir `emresahbudakais-team` var). EAS projesi `@emresahbudakai/pansiyon`, `app.json`'da `projectId`, `owner`, `updates.url`; `runtimeVersion` değişmedi; `eas.json`'a `development` kanalı eklendi. EAS `preview` ortamında `EXPO_PUBLIC_API_URL` = canlı adres. `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` Bölüm 6.2'den sonra eklenecek (APK ondan önce derlenmez).
- Bölüm 6.1–6.2 bitti (2026-12-06): Google Cloud projesi, onay ekranı (Testing, test kullanıcıları), Web istemcisi `Pansiyon web` (kimlik `903177098988-76p9...apps.googleusercontent.com`). Web kimliği EAS `preview` ortamına `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` olarak eklendi. Web istemcisinin secret'ı kullanılmıyor.
- Railway `GOOGLE_CLIENT_IDS` = web kimliği, smoke `OK`. İlk APK derlemesi başladı (versionCode 1, EAS keystore oluşturdu, `preview` kanal/dalı oluştu): https://expo.dev/accounts/emresahbudakai/projects/pansiyon/builds/1c7be39b-c529-458f-8831-092cb426f7af
- Android OAuth istemcisi oluşturuldu (kimlik `903177098988-9drs...apps.googleusercontent.com`, paket `com.pansiyonapp.app`, EAS keystore SHA-1).
- Railway `GOOGLE_CLIENT_IDS=<web>,<android>`, smoke `OK`. İlk APK derlendi (1.0.0, versionCode 1, 2026-12-06).
- APK kullanıcının eski Android telefonuna kuruldu, Google girişi ve "Deneme" pansiyonu çalıştı (2026-12-07). Kullanıcı 22 maddelik geri bildirim verdi (UI baştan tasarım, kurulum akışı, oda adlandırma, saat seçici, davet kodları, opsiyon varsayılanı, çok odalı giriş vb.); Claude'un madde madde yanıtını kullanıcı onayladı (2026-12-07). Kararlar: oda adı her yerde "Oda 3"; Bugün tek sekme + üstte "Gelecekler | Çıkacaklar"; ülke seçimi kalkar (varsayılan Europe/Istanbul); kurulum = kat seç (hazır adlar, "Diğer" normalize) + numara aralığı + oda kartlarında −/+ yatak (varsayılan 2); tabloda 5 gün, sabit sol sütun, kat başlığı tam şerit, kutuda misafir adının ilk harfleri; telefon yazarken doğrulama; native saat seçici; "Deneme bildirimi gönder" + saat ileri alınınca o günün kullanılmamış hakkı sıfırlanır; aktif davet kodları listesi (paylaş/iptal); opsiyon varsayılanı = min(yarın 18:00, geliş günü 12:00), geçmişse bugün 18:00 / 2 saat sonra; detayda görünür kapora satırı; gelmeden ödeme alınabilir, çıkacaklarda işaretlenmemiş ⚠ + Geldi; çok odalıda Geldi → odalar tikli pencere, backend tek işlem; sekmeler hep görünür, formlar tam ekran modal; gece çipleri 1/2/3/5/7 + −/+ (ayar yok); durumlara ayrı belirgin renkler. Tasarım en son: Claude önce kendi taslağını yapar, beğenilmezse kullanıcı örnek atar. Sıra: (1) iş kuralları + backend + FCM, (2) akışlar, (3) tasarım.
- FCM (2026-12-07/08): Firebase projesi mevcut Google Cloud projesine eklendi (`pansion-rezervation`, numara 903177098988), Android uygulaması `com.pansiyonapp.app`. `mobile/google-services.json` commit'li, `app.json` > `android.googleServicesFile`, kök `.gitignore` `*-firebase-adminsdk-*.json`, rehberde Bölüm 5.1. FCM V1 servis hesabı anahtarı expo.dev > Credentials'ta. Yeni APK (1.0.0, versionCode 1) kuruldu, deneme bildirimi geldi.
- Kullanıcı 2. tur geri bildirimde 18 madde verdi, Claude'un madde madde yanıtını onayladı (2026-12-08). Oda sınırı yerine yatak sınırı istendi: oda başına en fazla 20 yatak, pansiyon başına en fazla 500 oda.
- Hobby planı henüz seçilmedi: kullanıcı yeni hesabın ilk 30 günlük ücretsiz denemesini kullanıyor. Deneme bitmeden Hobby'ye geçilecek.
- `openssl` PowerShell'de yok; JWT anahtarı PowerShell'de .NET `RandomNumberGenerator` ile üretilir (ya da Git Bash'teki `openssl`).

## Yapılanlar

- Soru-cevap tamamlandı. Spec yazıldı, bağımsız incelemeden geçti, kullanıcı onayladı (2026-12-03): `docs/superpowers/specs/2026-12-03-pansiyon-rezervasyon-design.md`
- Plan 1 (backend temeli, 11 task) yazıldı: `docs/superpowers/plans/2026-12-03-plan-1-backend-temeli.md`
- Plan 1 uygulandı ve `main`e birleştirildi (2026-12-03). Her task incelendi, sonda tüm dal incelendi. 140 test geçiyor. İçerik: şema (V1, çift rezervasyonu DB engelliyor), Google girişi + JWT + yenileme token'ı, sadece dev'de test girişi, pansiyon kurulumu ve ayarları, grup + numara aralığı, oda yönetimi, ekip ve davet kodu, pansiyonlar arası veri yalıtımı, değişiklik kaydı, `backend/openapi.json`, Türkçe README.
- Plan 2 (rezervasyon çekirdeği, 13 task) yazıldı ve uygulandı, `main`e birleştirildi (2026-12-03): `docs/superpowers/plans/2026-12-03-plan-2-rezervasyon-cekirdegi.md`. Her task ve sonda tüm dal incelendi. 299 test geçiyor. İçerik: şema V2 (iptal kuralları, pansiyon sahipliği FK'leri, Türkçe uyumlu misafir araması) ve V3 (stay sürüm numarası); misafir arama, düzenleme, birleştirme; çok odalı rezervasyon (opsiyon, kapora, çakışmada 409 + boş odalar); giriş, ödeme, onay, opsiyon uzatma, düzenleme, iptal, iptali geri alma; doluluk ve müsaitlik; Bugün ekranı; arşivlenmiş odayı geri açma; aynı anda gelen işlemlere karşı korumalar (409 `STAY_CHANGED`, 409 `CONCURRENT_UPDATE`).
- Plan 3 (zamanlayıcı ve bildirimler, 7 task) yazıldı, uygulandı ve `main`e birleştirildi (2026-12-03): `docs/superpowers/plans/2026-12-03-plan-3-zamanlayici-ve-bildirimler.md`. Her task incelendi. 366 test geçiyor. İçerik: V4 şeması (bildirim kaydı, push bileti, cihaz token'ı); cihaz kaydı uç noktaları; dakikalık zamanlayıcı (`app.scheduler.enabled`) ve otomatik çıkış; Expo push istemcisi ve makbuz temizliği; sabah, akşam ve ödeme alınmadı bildirimleri; opsiyon doldu bildirimi; tarih değişince durum güncellemesi (opsiyon, giriş, çıkış). Bildirimler en fazla bir kez gider.
- Plan 4 (mobil temel, 11 task) yazıldı, uygulandı ve `main`e birleştirildi (2026-12-04): `docs/superpowers/plans/2026-12-04-plan-4-mobil-temel.md`. Her task ve sonda tüm dal incelendi. Backend 374 test, mobil 159 jest testi geçiyor. İçerik: backend'de OpenAPI sözleşmesi sıkılaştırıldı (`required`, `@Nullable`, `Problem` hata şeması, boş grup adı → varsayılan grup); `mobile/` Expo uygulaması: tipli API istemcisi (openapi-typescript + openapi-fetch, `npm run gen:api`), tek seferde token yenileme, `CONCURRENT_UPDATE` bir kez tekrar, Google ve (sadece geliştirmede) test girişi, açılış yönlendirmesi, pansiyon oluşturma / davet koduyla katılma, soru soran oda kurulumu, ayarlar (pansiyon, odalar, gruplar, ekip, kişisel), minimum sürüm ekranı, push kaydı ve bildirime dokununca ilgili ekran, EAS derleme profilleri, CI (`.github/workflows/mobile.yml`).
- Plan 5 (mobil rezervasyon ekranları, 11 task) yazıldı, uygulandı ve `main`e birleştirildi (2026-12-06): `docs/superpowers/plans/2026-12-05-plan-5-mobil-rezervasyon.md`. Her task ve sonda tüm dal incelendi. Mobil 317 jest testi, backend `mvnw verify` geçiyor. İçerik:
  - Backend: arşivlenmiş oda listesi (`GET /rooms/archived`, sadece sahip); `PHONE_TAKEN` hatasında diğer misafirin adı; yenileme token'ı için 60 sn tolerans (V5, `replaced_by_id`).
  - Mobil: doluluk tablosu ve otomatik boş oda araması; yeni rezervasyon formu (çakışma, opsiyon, kapora, telefonla misafir bulma); rezervasyon detayı (Geldi, ödeme, opsiyon, iptal + geri al, paylaş, ara/WhatsApp); düzenleme ve uzatma; Bugün sekmesi; Misafirler (arama, geçmiş, düzenleme, birleştirme); arşivlenmiş odalar ekranı.
  - README: "Babanın pansiyonunu deneme" adımları.
- Plan 6 (canlıya çıkış, kod kısmı, 6 task) yazıldı, uygulandı ve `main`e birleştirildi (2026-12-06): `docs/superpowers/plans/2026-12-06-plan-6-canliya-cikis.md`. Her task ve sonda tüm dal incelendi. Backend 403 test, mobil 328 jest testi geçiyor. İçerik:
  - Backend: `prod` profili (veritabanı `PG*` değişkenlerinden, `PORT`, Swagger kapalı); açılışta ayar kontrolü (`JWT_SECRET` kısa/geliştirme anahtarı, `GOOGLE_CLIENT_IDS` boş, `dev` profili açık → hiç açılmaz, logda ayarın adı yazar); sadece `/actuator/health`; yenileme toleransı 5 dk (`app.auth.refresh-reuse-grace`); Google anahtar adresine ulaşılamazsa 503 `IDENTITY_PROVIDER_UNAVAILABLE` (5 sn zaman aşımı); davet koduna uzunluk sınırı; push bileti zamanı uygulama saatinden, makbuzlar 1000'lik; Bugün ekranı tek anlık görüntü.
  - `backend/Dockerfile` ve CI'da imaj açılış testi (boş veritabanında migration'lar, kötü ayarla açılmama).
  - Mobil: `expo-updates`, `runtimeVersion` = uygulama sürümü, EAS `preview` kanalı/ortamı; her istek 20 sn'de zaman aşımı; Ayarlar > Kişisel'de sürüm ve güncelleme kimliği; zayıf internet düzeltmeleri (telefon araması beklerken Kaydet yükleniyor, ekrandan çıkınca kayıt gönderilmez, birleştirme ve uzatma).
  - `docs/canliya-cikis.md` (Türkçe canlıya çıkış rehberi), `scripts/smoke.sh <adres>` (canlı sunucu duman testi), `.gitattributes` (`.sh` dosyaları LF).
- Plan 7 (geri bildirim: iş kuralları ve akışlar, Task 1–12) uygulandı ve `main`e birleştirildi (2026-12-07): `docs/superpowers/plans/2026-12-07-plan-7-geri-bildirim-akislar.md`. Her task ve sonda tüm dal incelendi. Backend 425 test, mobil 407 jest testi geçiyor. İçerik:
  - Backend: aktif davet kodları listesi ve iptali; çok odalı toplu "Geldi" (tek işlem, hepsi ya da hiçbiri); "Deneme bildirimi gönder" (`POST /me/devices/test`, 30 sn sınır); bildirim saati ileri alınınca o günün kullanılmamış hakkı sıfırlanır; bildirimlerde oda adı "Oda 102".
  - Mobil: oda adı her yerde `roomLabel` ("Oda 3", "2 kişilik"); −/+ sayı seçici, gece çipleri (1/2/3/5/7), native saat seçici; yeni kurulum (kat seç / hazır adlar, numara aralığı, oda kartlarında −/+ yatak), ülke seçimi kalktı (TR / Europe/Istanbul); telefon yazarken doğrulama; opsiyon varsayılanı = min(yarın 18:00, geliş günü 12:00), en az 2 saat; kişisel ayarlarda deneme bildirimi; ekipte aktif davetler (paylaş/iptal); detayda kapora satırı; çok odalı Geldi penceresi; Bugün tek sekme + "Gelecekler | Çıkacaklar"; sekme çubuğu detaylarda da görünür, formlar tam ekran modal.
- Plan 8 (geri bildirim 2, 11 task) yazıldı, uygulandı ve `main`e birleştirildi (2026-12-08): `docs/superpowers/plans/2026-12-08-plan-8-geri-bildirim-2.md`. Her task ve sonda tüm dal incelendi. Backend `mvnw verify` geçiyor, mobilde 455'ten fazla jest testi geçiyor. İçerik:
  - Backend: sabah bildirimi oda başına bir satır (`Oda 5 · Emre · 2 kişi`, 5'ten fazlası "+N oda daha"); push `channelId: reservations`, `priority: high`; herkese bildirim (V6 migration, davetle katılan herkes açık); oda başına yatak en fazla 20, pansiyonda en fazla 500 oda (409 `ROOM_LIMIT`); rezervasyonda odalar kendi geliş/çıkış tarihini taşıyabilir (`BookingRoom.checkIn/checkOut`, ikisi birden ya da hiçbiri; her oda ayrı doğrulanır, çakışma kontrol edilir, durum alır).
  - Mobil: Android kanalı `reservations` (yüksek öncelik, titreşim), uygulama açıkken ses; "Bana bildirim gönder" anahtarı kalktı; saat seçici 1 saat kayma hatası düzeldi; gece çiplerine 10 eklendi; telefon rakam sınırı; boş yere dokununca klavye kapanır; sekmeye tekrar dokununca köke döner (zaten çalışıyordu, testle sabitlendi); Çıkacaklar'da "Geldi" yerine ödeme durumu; doluluk tablosu hizalı, tarih satırı ve oda sütunu sabit, 30 gün sağa kaydırma, "Bugün" düğmesi; aramada "Pansiyonda N kişilik oda yok" ve gece çipleri; kurulumda oda kartları 3'lü ızgara; "Grup" → "Kat", tek Odalar ekranı (kat başlığında "Adı düzenle" / "Bu kata oda ekle"); yeni rezervasyonda kapanan oda kartları ve "Bu odanın tarihleri farklı"; paylaş mesajı farklı tarihli odaları ayrı yazar; misafir aramasında son 5 arama (sadece telefonda, çıkışta silinir), ✕ ve "Geçmişi temizle".
- Plan 9 (görsel tasarım, 11 task) yazıldı, uygulandı ve `main`e birleştirildi (2026-12-09): `docs/superpowers/plans/2026-12-09-plan-9-gorsel-tasarim.md`, spec ve taslaklar `docs/superpowers/specs/`. Her task ve sonda tüm dal incelendi. Mobil 642 jest testi geçiyor. İçerik:
  - Açık tema yeşil (ferah), koyu tema altın (premium); renk, yazı ve boşluk değerleri `src/theme/tokens.ts`te; kontrast testi en az 4.5:1.
  - Ortak parçalar `src/ui/`: Button (primary / secondary / danger = kırmızı yazı / quiet = gri "Vazgeç"), ActionBar (alttaki sabit şerit: sadece düğmeler + en fazla bir kısa mesaj), Screen (tek kaydırma + şerit iskeleti), Card, TextField, PersonHeader, ActionTile (Ara / WhatsApp / Paylaş), ChoiceChip(+Group), Checkbox, Pill, IconButton, Stepper, Sheet, InfoRow, Fab, Segmented vb. Ekranlarda renk/boyut sayısı yazmak stil testiyle yasak (PENDING listesi boş).
  - Sekme simgeleri (Ionicons). Bugün'de üstte küçük gün özeti. Doluluk: kat şeridinde tam ad, kutuda baş harfler, bugün sütunu işaretli, durum açıklaması. Formlar ve detaylar yeni düzende; her "Kaydet" aynı tam genişlik ana düğme, alttaki şeritte.
- Kullanılan sürümler: Spring Boot 4.2.0, Java 25, Maven 3.10.2, PostgreSQL 18 (Docker), springdoc 3.2.1, Testcontainers 2.0.5. Mobil: Expo SDK 58, React Native 0.88.1, TypeScript 6, Expo Router, TanStack Query, i18next.
- GitHub deposu (private): https://github.com/emresahbudakai/pansion-rezeration. `main` push edildi (2026-12-03). Push emresahbudakai hesabıyla yapılır (bilgisayarda ayrıca emreesahbudak hesabı da kayıtlı, onun bu depoya izni yok). CI: `.github/workflows/backend.yml`.

## Plan 1'de Claude'un verdiği kararlar

- Değişiklik kaydı eski/yeni değeri tutar ama kişisel veriyi gizler: misafirin tüm alanları ve "name"/"phone" adlı her alan. Yan etki: oda ve pansiyon adları da kayıtta gizli görünür.
- Arşivlenmiş odanın adı da "alınmış" sayılır. "Gelecek rezervasyon" = çıkış günü, pansiyonun saat dilimine göre bugünden sonra.
- Davet kodu: önce deneme sınırı kontrol edilir; "zaten üye" yanlış deneme sayılmaz.

## Plan 2'de Claude'un verdiği kararlar

- Tek kapora ilk odaya yazılır. Kayıtlı telefon gelirse misafirin adı ve notu güncellenir. Rezervasyon oluştururken not tamamen değişir, boş gelirse silinir.
- Misafir birleştirme: hedef kalır, kaynağın rezervasyonları ve telefonu taşınır, kaynak silinir.
- Opsiyondan doğrudan "Geldi" yapılabilir (geliş günü gelmediyse olmaz). En fazla 365 gece ve 30 oda. Geçmiş tarihli kayıt opsiyon olamaz. Kişi sayısı yatağı aşarsa backend engellemez.
- İptali geri almanın süre sınırı yok. Başka kayıtla ezilen opsiyon geri alınamaz. İptalden sonra arşivlenen odaya geri alınamaz (409 `ROOM_ARCHIVED`). Arşivlenmiş odadaki bir kaydın tarihi de değiştirilemez.

## Plan 3'te Claude'un verdiği kararlar

- Otomatik çıkış değişiklik kaydına `user_id = null` (sistem) ile yazılır. Bildirim önce `notification_log`'a yazılır, sonra gönderilir: gönderim başarısız olursa tekrar denenmez (iki kez gitmesi, bir kez kaçmasından kötü).
- Sabah saatinde gelen yoksa da kayıt düşülür (geç girilen kayıt geç bildirim üretmez). Kaçırılan bildirim aynı gün içinde gönderilir, ertesi gün gönderilmez.
- Opsiyon doldu: tekrar anahtarı kalış + bitiş zamanı (süre uzatılırsa yeniden gider); aynı rezervasyonun odaları tek bildirimde; sunucu kapalı kalsa da açılınca bir kez gider. Bildirimde en fazla 5 oda yazılır.
- Aynı token başka kullanıcıdan gelirse yeni kullanıcıya geçer; platform `IOS`/`ANDROID` saklanır, büyük/küçük harf fark etmez; geçersiz biçim 400 `INVALID_PUSH_TOKEN`. Makbuzlar 15 dakika sonra bir kez sorulur.
- R6: Spring Boot 4'te HTTP istemcisi ayrı parça olduğu için `spring-boot-starter-restclient` eklendi.
- Ücret alınmadı bildirimi kısaltılmaz, ödemesi alınmamış bütün odaları listeler (spec 5.9).
- R9: Her bildirim türü ayrı gönderilir; biri başarısız olursa diğerleri yine gider.

## Plan 4'te Claude'un verdiği kararlar

- Plandaki 12 karar plan dosyasında yazılı (API istemcisi, `required`, hata şeması, tekrar deneme, Google girişi, grupsuz pansiyon, ülke/saat dilimi, seçili pansiyon, push, bildirim yönlendirmesi, UI kitaplığı yok, minimum sürüm).
- Uygulama sırasında: null olabilen yanıt alanları mobilde `x?: T | null` olur; `MeDto.email` null olabilir; kurulumun aralık adımında "Tek oda ekle" var; "Grup ekle" kurulum ekranını `mode=addGroup` ile açar; push uygulama her açılışta da kaydedilir; Android'de bildirim kanalı izin istenmeden önce açılır; oda arşivlemeden önce onay sorulur; açık aydınlık tema ana rengi erişilebilirlik için #1A5FCC oldu.
- Ekranlarda geri düğmeli başlık var (sekme kökleri hariç); Android geri tuşu kurulumda bir önceki adıma döner.

## Plan 5'te Claude'un verdiği kararlar

- Plandaki 13 karar plan dosyasında yazılı.
- `PHONE_TAKEN` mesajında diğer misafirin adı gösterilir (backend `otherGuestName` döner).
- Toleransla yeniden verilen token ikinci kez toleranstan yararlanamaz; tekrar kullanılırsa bütün oturumlar kapanır.
- Onaylı rezervasyonun da tabloda işareti var (○); durum sadece renge bırakılmaz.
- Boş oda araması düğmesiz: tarih ya da kişi sayısı değişince kendiliğinden arar.
- İptalde "Bütün rezervasyon" seçeneği, "Gelmedi" / "Boşalt" sebebi bütün odalara uymuyorsa gösterilmez (backend zaten reddederdi).
- Misafir birleştirme: düzenlenen misafirin yeni telefonu başka misafirdeyse, o diğer misafir düzenlenen misafirin İÇİNE birleştirilir. Sonuçta yazılan telefon, ad ve not kalır; diğer misafirin eski linki artık açılmaz.
- Yeni rezervasyonda telefon araması bitmeden kayıt gönderilmez, böylece kayıtlı misafirin notu silinmez. Bu yüzden yeni rezervasyon ekranından not silinemez; not misafir ekranından silinir. Arama hata verirse kayıt yapılmaz, hata gösterilir.
- "Uzat → Yeni çıkış tarihi" sadece mevcut çıkıştan sonraki günleri gösterir (yanlışlıkla kısaltma olmaz).
- Kaydet'ten sonra ekran, diğer ekranların yenilenmesini beklemeden geçer (yavaş internette çift kayıt girilmesin).

## Plan 6'da Claude'un verdiği kararlar

- Plandaki 12 karar plan dosyasında yazılı.
- Ayar kontrolü diğer bütün bileşenlerden önce çalışır; böylece kısa `JWT_SECRET` ile log gerçekten "JWT_SECRET" adını yazar (CI bunu da sınar, değerin loga çıkmadığını da).
- Google anahtar adresi için 5 sn bağlantı + 5 sn okuma zaman aşımı: Google yavaşsa mobil 20 sn dolmadan "Google'a şu an ulaşılamıyor" görünür, "İnternet yok" değil.
- Bugün ekranı `REPEATABLE_READ` salt-okunur işlemde (PostgreSQL'de sadece salt-okunur, dört sorguya aynı anlık görüntüyü vermez).
- Canlıya ilk kurulumda Google istemcileri henüz yokken `GOOGLE_CLIENT_IDS=henuz-yok` yazılır (boş değer açılışı engeller); Google adımında gerçek kimliklerle değiştirilir.
- Eski disk, geri yüklemeden sonra yeni disk kendi haftalık yedeğini alana kadar (en az 7 gün) silinmez.

## Plan 7'de Claude'un verdiği kararlar

- Telefon doğrulamasının ülkesi pansiyonun ülkesi (artık hep TR); yabancı numaralar yanlışlıkla hatalı görünebilir.
- Bildirimdeki ücret metni: "Yarın çıkacak {odalar} için ödeme alınmadı."
- Kurulumda numara aralığı için kat/grup adı zorunlu (hazır ad ya da "Diğer"); tek odalar varsayılan gruba gider. Katı olmayan pansiyon da bir ad seçmek zorunda ("katsız" seçeneği istenir mi, kullanıcıya soruldu).
- Opsiyon varsayılanı şimdiden en az 2 saat sonra olmalı; değilse bugün 18:00, o da yakınsa 2 saat sonrası.
- Kapora düzenleme normal düzenleme isteğiyle gider (API'de sürüm alanı yok); çakışmada `STAY_CHANGED` düzenleme ekranındaki gibi ele alınır.
- Opsiyonlu kayıt da doğrudan "Geldi" yapılabilir (detayda ve Bugün > Gelecekler'de).
- Bir form açıkken bildirime dokunulursa form sormadan kapanır. Bugün bildirimleri yeni Bugün ekranı açmaz, mevcut ekranın bölümünü değiştirir (her dokunuşta).

## Plan 8'de Claude'un verdiği kararlar

- Plan, backend'in oda başına tarih kabul ettiğini sanıyordu, etmiyordu: backend genişletildi (`BookingRoom.checkIn/checkOut`, geriye uyumlu). "Misafir şu an burada mı" sorusu bir kez sorulur, tarihi bugünü kapsayan odalara uygulanır; herhangi bir odanın gelişi geçmişse opsiyon olmaz. Opsiyon varsayılanı en erken gelen odaya göre.
- Aramadaki "en büyük oda" yatak sayısına göre (backend de uygun odayı `yatak >= kişi` ile seçiyor, +2 ek yatak sayılmıyor).
- 500 oda sınırı kilitsiz sayılır (aynı anda iki kayıt sınırı az aşabilir; kötüye kullanım sınırı, veri bütünlüğü değil). Kurulumda son satırdaki 1 ya da 2 kart ortalanır.
- "Varsayılan kat" yeniden adlandırılamaz (eskisi gibi); her katta, varsayılan dahil, "Bu kata oda ekle" var, genel "Oda ekle" kalktı.
- Doluluk tablosunda önceki/sonraki okları kaldı, 30 gün atlar. Kat adı dar sütunda "…" ile kesilir (Plan 9'da bakılacak).
- Arama geçmişi Enter'a basınca ya da sonuca dokununca kaydedilir; kutu boşken (odakta olmasa da) görünür. Sadece telefonda, pansiyon başına, çıkışta silinir.

## Plan 9'da Claude'un verdiği kararlar

- "Vazgeç" her yerde gri yazı (quiet); kırmızı sadece gerçekten iptal/silme işlerinde. "+" yuvarlak düğmesi sadece yeni rezervasyon için; ayarlardaki "ekle" düğmeleri çerçeveli.
- Detayda alttaki şeritte sadece ana işlem + "İptal et"; diğer işlemler sayfanın içinde. Telefona dokununca çıkan Ara/WhatsApp penceresi yerine üstte Ara / WhatsApp / Paylaş düğmeleri.
- Doluluk tablosunda oklar arasındaki yazı ay adı (tam aralık ekran okuyucuda). "+" düğmesi sadece tablo görünümünde.
- Koyu temada kırmızının `surfaceAlt` üstündeki kontrastı 3.67 (şu an hiçbir yerde bu ikili yok, test kapsamı dışı).

## Plan 10'da Claude'un verdiği kararlar

- Kullanıcının 13 maddelik geri bildirimi (2026-12-10) onaylandı ve uygulandı. Düğme tipleri artık üç: dolu (ana), çerçeveli (ikincil), kırmızı çerçeveli (silme/iptal); "Vazgeç" de 2026-12-10 geri bildiriminden beri gri çerçeveli. Test bunu zorluyor (`button-guard.test.ts`, `Alert.alert` da yasak).
- Uyarı penceresinde iptal düğmesi "Vazgeç" ise gri çerçeveli, "Düzenlemeye devam et" ise ana renk çerçeveli.
- Sunucuda davet adı isteğe bağlı (eski 1.0.0 uygulama ad göndermiyor); yeni uygulama adı zorunlu soruyor. Adsız davetler "İsimsiz" görünür.
- Ekip sayfasında "Davet oluştur" ve misafir düzenlemede Kaydet, ait oldukları alanların hemen altında (sayfanın en sonunda değil).
- Kendi tarihleri olan bir odanın "dolu" ipucu, başka oda eklenince otomatik kaldırmaya dahil değil (✕ ile kaldırılır).
- Görünüm seçimi telefonda (SecureStore) saklanır; "Sistem" = `Appearance.setColorScheme('auto')`.

## Geri bildirim 4 (2026-12-10, 10 madde)

- Yapıldı, `main`de, backend Railway'de (b0edb15), mobil EAS Update ile gönderildi (1.1.0, son grup c7008f3f); telefonda henüz denenmedi: gece sayıları tek satırda, her düğme çerçeveli, detayda "Ödeme durumu" notun altında ve sıra Ödeme alındı → Uzat → Düzenle → İptal et → Son değişiklik, Görünüm Kişisel'e taşındı, deneme bildirimi düğmesi kalktı (backend ucu `/api/me/devices/test` duruyor), takvim kutusunda yer varsa tam ad (`src/stays/barText.ts`), Ara ekranında bütün sayfa kayıyor, odalar 3'lü kutular (`src/ui/Tile.tsx`), Bugün düğmeleri `compact`, arama geçmişi (geri bildirim 6'da değişti).
- Claude'un kararları: giriş günü gelmişse "Geldi", opsiyonda "Kesinleştir" yine en üstte, "Ödeme alındı" hemen altında.
- **Dolu oda (3. madde, kullanıcının onayı):** yeni rezervasyonun oda kutularında dolu oda soluk, "Dolu" yazar ve seçilemez. Seçili oda sonradan dolu çıkarsa (tarih değişti, kendi tarihi değişti ya da kayıt `STAY_CONFLICT` aldı) pencere açılır, "Tamam" odayı kaldırır ve kutuları açar. Opsiyonlu oda "Opsiyonlu" yazar ama seçilebilir, kayıtta "Yine de kaydet" sorulur (Claude'un kararı; `availability` yanıtına `optionRoomIds` eklendi). Aynı pencere Düzenle, Uzat ve iptali Geri al'da da çıkar (`src/stays/roomTaken.tsx`, 2026-12-10). Düzenle'de oda seçimi de 3'lü kutular; kalışın kendi odası hiç "Dolu" yazmaz (odayı kalışın kendisi dolduruyor), o oda kaydederken kontrol edilir.

## Geri bildirim 5 (2026-12-10, 7 madde)

- Yapıldı, `main`de (55f2a88), CI yeşil, backend Railway'de, mobil EAS Update ile gönderildi (1.1.0, grup 835c5a76): Düzenle'de oda seçimi en sonda; tek odadan başlatılan yeni rezervasyonda o odanın ✕'i yok; "Geldi" geri alınır (sadece detayda, düğme adı geri bildirim 6'da değişti; yeni uç `POST /stays/undo-check-in`); sekme çubuğunun üstündeki ve başlığın altındaki boş şerit kalktı (`Screen` sistem boşluğunu ikinci kez ekliyordu); Bugün'de sadece basılan satırın düğmeleri kilitlenir; "Çıkış yap" Kişisel'den kalktı; davette roller satırı yarı yarıya kaplar.
- Claude'un kararları: geri alınan "Geldi" her zaman "Bekleniyor" olur (önceden opsiyonlu olsa bile, oda tutulu kalır). Ara ekranından birden çok odayla gelinirse ✕ durur.

## Geri bildirim 6 (2026-12-10, 4 madde)

- Yapıldı, `main`de (f95a0e4), CI yeşil, EAS Update ile gönderildi (1.1.0, grup 0d961741); backend değişmedi; telefonda henüz denenmedi: arama geçmişi sadece boş arama kutusuna dokununca altında açılır ("Son aramalar" + "Temizle", `src/ui/RecentSearches.tsx`); başlıklı bütün sayfalarda başlık ile içerik arası 16 → 4 dp; alt sekme çubuğu ile Android tuşları arasına 8 dp; Bugün'de "Geldi" sonrası çıkan "Geri al" uyarısı kalktı.
- Claude'un kararı: geri alma düğmesinin adı "Henüz gelmedi olarak işaretle". Sadece "Gelmedi" denmedi, çünkü "Gelmedi" düğmesi rezervasyonu iptal edip odayı boşaltıyor.

## Geri bildirim 7 (2026-12-10, 5 madde)

- Yapıldı, `main`de (effc79c), EAS Update ile gönderildi (1.1.0, grup 1679ec60); backend değişmedi; telefonda henüz denenmedi: takvim çubuğunda yer varsa "Ad Soyad : 5 gece" (yoksa ad, o da sığmazsa baş harfler); takvimden ve açıklamasından kırmızı ₺ kalktı (Bugün ve detayda duruyor; "yarın çıkacak, ödeme alınmadı" bildirimi backend'de zaten var, akşam saatinde gider); Tablo/Ara, Bugün'ün yanında ikon düğmesi (`src/ui/IconToggle.tsx`); Bugün'de "çıkacak" sayısı mavi (`colors.departure`); geliş, gece −/+, çıkış ve hazır gece sayıları tek kutuda (`src/ui/StayDates.tsx`, `NightsPicker` silindi; yeni rezervasyon, Düzenle, Ara ve oda kartı kullanır).
- Ek (c0edd83, grup af54f85b; çizimi kullanıcı onayladı): Bugün kartlarında işlemler kartın altında çizgiyle ayrılmış tam genişlikte satır: "Geldi olarak işaretle", "Ödemeyi aldım" (`src/ui/CardActions.tsx`); Takvim'deki Bugün düğmesi çerçeveli. Kural: görünüm değişikliğinde önce çizim resim olarak gösterilir, onaydan sonra kod yazılır.
- Ek (1e32e1d, grup d343c04a): takvim açıklaması çubukların küçük kopyası (ikisi de `src/stays/barLook.tsx` kullanır); "Çıktı" sadece geçmiş günlere bakarken, "Opsiyon süresi doldu" sadece ekranda öyle kayıt varken listelenir.
- Ek (3bb94b0, grup 227e3d42; çizimi kullanıcı onayladı): yeni rezervasyonda "Rezervasyon türü: Kesin | Opsiyonlu" seçimi, Opsiyonlu'da bitiş günü ve saati yan yana, altta tek kaydet düğmesi ("Kaydet" / "Opsiyonlu kaydet"). Sebep: eskiden opsiyon süresi açıkken "Kaydet"e basınca opsiyon sessizce düşüyordu.
- Ek (43a6643, grup b5e360da): ekipten çıkarılan kişinin uygulaması pansiyondan kendiliğinden çıkar. Pansiyon isteği 404 dönünce `/me` yeniden sorulur; üyelik yoksa önbellek ve arama geçmişi silinir, "Erişiminiz kaldırıldı" penceresi çıkar, başka pansiyonu varsa seçim, yoksa ilk kurulum ekranı açılır. Çıkarma özelliği zaten vardı (Ayarlar > Ekip > kişi > Ekipten çıkar). Opsiyon bildirimi ekranı uyandırmıyor: uygulama değil telefon ayarı (Samsung'da "Kısa" açılır pencere stili), kod değişmedi.

## Geri bildirim 8 (2026-12-11, 2 madde)

- Yapıldı, `main`de (81b7aba), EAS Update ile gönderildi (1.1.0, grup 47375ec6); backend değişmedi; telefonda henüz denenmedi: baş harfli yuvarlaklar her yerden kalktı (Bugün, Misafirler, Ekip, misafir / rezervasyon / ekip üyesi başlığı; `Avatar` silindi). Rezervasyon detayında dolu düğme yok, "Geldi" de diğerleri gibi çerçeveli.
- Claude'un kararları: aynı sebeple "Kesinleştir" ve "Ödeme alındı" da dolu değil; "Geldi" / "Kesinleştir" yine en üstte. Takvim çubuğunda tam ad sığmayınca yazan baş harfler kaldı (yuvarlak değil, çubuğun yazısı).

## Takvim: iki görünüm (2026-12-11)

- Yapıldı, `main`de (cb1db6f), EAS Update ile gönderildi (1.1.0, grup 642089e0); backend değişmedi. Üç çizim gösterildi, kullanıcı 1 ve 2'yi seçti, arada ikonla geçiş istedi: sağ üstte Bugün + Çizelge / Gün / Ara ikonları, son seçim telefonda hatırlanır.
  - Çizelge (`src/stays/OccupancyGrid.tsx`): çubuk giriş gününün ortasından çıkış gününün ortasına; her günün altında boş oda sayısı; solda sadece oda numarası (kullanıcı altına kişi sayısı istemedi); çubukta ad + "2 kişi, 3 gece", sığmazsa ilk ad, sonra baş harfler.
  - Gün (`src/stays/DayRooms.tsx`): üstte gün şeridi, altta odalar 4'lü kutular (büyük yazıda 3'lü); boş kutuda kaç gece boş, dolu kutuda misafir ve çıkış günü.
- Claude'un kararları: "Bekleniyor" her yerde açık yeşil (eskiden gri), opsiyon takvimde kesikli kenar; ay adı ve 30 gün okları iki görünümde de kaldı; 30 günlük pencerede gelen yoksa "30+ gece" gibi yazar.
- Ek (82a1a84, grup 79162aa1; çizimi kullanıcı onayladı): Çizelge Excel gibi: noktalar yerine ince çizgiler, satırlar ve günler sırayla bir açık bir koyu (üç ton, `colors.table`). "Bugün" düğmesi görünüm ikonlarıyla aynı kutuda (`src/ui/IconToggle.tsx` `action`), seçili ikonun köşeleri dış kutu gibi yumuşak; `Pill` silindi. Ara açıkken "Bugün" görünmez (eskisi gibi).
- Ek 2 (ed731c8, grup 95e68d28; yuvarlak köşe düzeltmesi gerçek telefonda henüz doğrulanmadı): "Bugün" artık ikon (`today-outline`, görünümlerden ince çizgiyle ayrı), sağ üst kutu 44 → 40 (dokunma alanı 44 kaldı), kat adları tablonun tam genişlikte, daha koyu tonlu satırı (`colors.table.group`).
- Ek 3 (9404e30, grup f541ed63): "Bugün" ikonu sadece Çizelge'de, basılınca dolgu rengi alıyor; Gün'de "N oda boş + tarih" satırı kalktı; sağ üst kutunun dokunma yüksekliği gerçekten 44 (Android `hitSlop`'u üst kutunun dışında saymaz).
- Ek 4 (42753ce, grup 44505eae; kullanıcı A "sade" çizimini seçti, tarihi ekletti): Gün kutuları yatayda 3'lü (büyük yazıda 2): tam ad (sığmazsa "Mehmet K.", `boxName`), kişi ve gece, "Çıkış 15 Ara Sal"; boş odada "Gelen 13 Ara Paz" (30 gün içinde gelen yoksa yazmaz). Ödeme durumu kutuda yok (B seçilmedi).
- Yeni Bugün ekranı (2026-12-11, 415b230, grup 914e6524; 3 çizimden 2 ile 3'ün birleşimini kullanıcı onayladı; telefonda henüz denenmedi, backend değişmedi): sayılı üç sekme (Gelecek = gelmeyenler + bugün gelecek, Yarın çıkacak, Boş oda; `src/ui/NumberTabs.tsx`), sade 2'li kutular (büyük yazıda tek), kutuya dokununca altında Ara / WhatsApp / Detay / Geldi / Ödeme al (`src/ui/BoxGrid.tsx`). Boş oda kutusu bugünden yeni rezervasyon açar. Süresi dolan opsiyon kendi başlığında ve sayıya girmez; bugün gelecekse bir kez, gelecekler arasında. `CardActions` ve `colors.departure` silindi.
- Yeni Misafirler ekranı (2026-12-11, 9532f64; backend Railway'de, mobil son grup b8843d0c (ec65e32); telefonda henüz denenmedi): sekmesiz tek liste, bütün misafirler harf sırasıyla (`src/guests/GuestBook.tsx`, sıralama `bookRows.ts`); yandaki harf şeridi kullanıcının isteğiyle kaldırıldı, liste tam genişlikte, satıra dokununca altında Detay / Ara / WhatsApp / Rezervasyon (çerçeveli, oklu panel: `src/ui/ActionStrip.tsx`, Bugün ile aynı parça). Rezervasyon = formu `phone` parametresiyle açar, ad ve not telefon aramasından dolar. Telefonu olmayan misafirde sadece Detay. Yeni uç `GET /guests` (sınırsız liste); arama hâlâ sunucuda, en çok 20 sonuç.
- Docker Desktop bu bilgisayarda `%LOCALAPPDATA%\Programs\DockerDesktop\resources\Docker Desktop.exe` (Program Files'ta değil). Railway dağıtımının sonucu GitHub'da commit durumunda görünür (`/commits/<sha>/status`).
- Android tuzağı (gerçek telefonda çıktı, tarayıcı ve jest göstermez): arka planı olmayan `View` Android'de hiç oluşturulmaz; arka plan sonradan gelirse `View` sadece o değişiklikle kurulur ve `borderRadius` kaybolur (köşeli kutu). Rengi sonradan gelen yuvarlak `View`'a `collapsable={false}` ver (`Pressable`'da gerekmez).
- Gözle kontrol için: bileşenler proje dışında react-native-web ile tarayıcıda çizildi (projeye paket eklenmedi). Telefonda henüz denenmedi.

## Mağaza hazırlığı

- Hesap silme canlıda (6126184, grup cab333f4, 2026-12-10; çizimi kullanıcı onayladı). Ayarlar > Kişisel > "Hesabımı sil".
  - Pansiyonu olmayan (çalışan): hemen silinir. `app_user` satırı "Silinmiş kullanıcı" adıyla, e-postasız kalır (rezervasyon ve değişiklik kayıtları ona bağlı); giriş kimliği, cihaz, üyelik ve davet adı silinir.
  - Sahip: pansiyon adını yazar; hesap ve pansiyonlar 30 gün bekler (`deleted_at`, `purge_after`), kimse erişemez, oturum açılmaz. Google girişi 409 `ACCOUNT_PENDING_DELETION` döner (`purgeAfter`, `names`); "Silmekten vazgeç" = `POST /api/auth/google/restore`. Süre dolunca dakikalık iş (`AccountDeletion`) kalıcı siler.
  - `POST /api/me/deletion` kullanıcının onayladığı pansiyon listesini ister; sunucudakiyle aynı değilse 409 `OWNED_PENSIONS_CHANGED`.
  - `pension_id` taşıyan yeni tablo eklenirse silme listesine de eklenir (test hatırlatır).
- "Hesap" bölümü (`src/session/AccountSection.tsx`: Çıkış yap + Hesabımı sil) canlıda (6bcbb78, grup 39e1eaf6, 2026-12-11): Ayarlar > Kişisel'de ve pansiyonu olmayanın gördüğü "Hoş geldiniz" ekranında. "Çıkış yap" ana Ayarlar sayfasından kalktı (kullanıcı istedi). Telefonda henüz denenmedi.
- Apple ile giriş:
  - Sunucu yazıldı (f88df6a): `POST /api/auth/apple {idToken, name?}` ve `/api/auth/apple/restore` (`AppleIdentityVerifier`, kimlik = iOS paket adı, `application.yml`). Gerçek Apple belgesiyle henüz denenmedi.
  - Apple adı sadece ilk girişte telefona verir, kimlik belgesinde yoktur: mobil adı gönderir ve giriş başarılı olana kadar telefonda saklar (`src/auth/apple.ts`).
  - Google ve Apple ayrı hesaplardır, e-posta aynı olsa da birleştirilmez (Claude'un kararı; Apple e-postayı gizleyebiliyor).
  - Mobil yazıldı (19159da; çizimi kullanıcı onayladı): Apple'ın kendi düğmesi sadece iPhone'da, Expo Go'da görünmez. Yerel modül olduğu için ilk iPhone derlemesiyle gelir; gerçek iPhone'da henüz denenmedi. Düğme yazısı Türkçe çıksın diye `app.json`'da iOS dili `tr`; ilk derlemede bakılacak.
  - iPhone testi önce arkadaşın Apple hesabıyla (kullanıcı istedi, 2026-12-11; davet dökümanı verildi, hesap türü bekleniyor). Şirket hesabı: Admin rolü yeter. Bireysel hesap: sertifikayı sadece hesap sahibi oluşturabilir, bir kere EAS'a kendisi giriş yapar. Testte ayrı paket adı kullanılacak (ör. `com.pansiyonapp.app.test`): asıl ad arkadaşın ekibine kaydolursa kendi hesabımızda alınamayabilir. Sunucu testte bu adı da kabul etmeli.
  - Mağazadan önce kalan: hesap silinince Apple'daki bağlantı da iptal edilmeli (Apple şartı). Bunun için Apple Developer hesabından alınacak anahtar gerekir.

## Sonraki planlara kalanlar

- Plan 9'dan kalanlar (cihazda bakılacak): büyük yazı boyutunda tablo kutuları ve 3'lü düğme sıraları; Android'de klavye açıkken alttaki şerit; çakışma uyarısına kaydırma tam yetişiyor mu; kat şeridi taşması; sekme simgeleri yüklenirken boş ekran anı. Küçükler: Checkbox köşe yarıçapı sayı; 1 gecelik ödenmemiş kutuda ₺ kesilebilir.

- Plan 8'den kalan küçükler: büyük yazı boyutunda oda adı tabloda kesilebiliyor; kat şeridinin rengi "bugün" vurgusuyla aynı; önceki/sonraki okların kaydırma testi yok; boş Odalar ekranı testi yok; boş oda önerileri bütün rezervasyon aralığına göre (kart başına değil, eksik olabilir, yanlış olmaz); kapalı oda kartı yatak aşımı / dolu uyarısını göstermiyor, kart özetinde sadece gece sayısı var; oturum süresi dolunca arama geçmişi silinmiyor; pansiyon değişince bir an eski pansiyonun geçmişi görünebilir; arama kutusundaki ✕ uzun yazının üstüne gelebilir.

- Plan 7'den kalan küçükler: deneme bildirimi 503 alınca da 30 sn sınırı harcanıyor; Doluluk aramasında kişi sayısı kendi −/+'sını kullanıyor (Stepper değil); kapora hatası iki kez görünebiliyor; aynı rezervasyon için opsiyon doldu bildirimi iki kez gelebilir; kurulumda yatak sayısı ekran okuyucuda iki kez okunuyor. Jest, makine yüklüyken birkaç testte zaman aşımına düşebiliyor (tekrar çalışınca geçiyor).

- Kullanıcının kararları (2026-12-06): canlı sunucu **Railway** (Hobby, ayda $5 kredi + aşan kullanım; tahmini ayda ~$7–10), yedek sadece Railway'in disk yedekleri (günlük + haftalık; ayrı depolama yok, Railway hesabı/diski kaybolursa yedek de gider, bilerek seçildi); yenileme token toleransı **5 dakikaya** çıkacak (Plan 6).
- Plan 6'dan kalanlar:
  - Backend imajı `-XX:MaxRAMPercentage=75` ile çalışıyor; Railway RAM'i kullanım kadar ücretlendirir. Fatura yüksek gelirse Railway'de `JAVA_TOOL_OPTIONS=-Xmx384m` eklenebilir (kullanıcının kararı).
  - Yenileme isteği 20 sn'de iptal olursa ve sunucu token'ı zaten değiştirdiyse, telefon 5 dakikadan uzun bekletilirse bütün oturumlar kapanabilir (nadir; kabul edildi).
  - Zaman aşımı istek başına: token yenileme + tekrar ile düğme 20 sn'den uzun dönebilir (sonsuza kadar değil).
  - Misafir düzenlemede kaydet hâlâ diğer ekranların yenilenmesini bekliyor (birleştirme düzeltildi).
  - Canlıya çıkışta kontrol: rehberdeki Railway/Google panel adları ve `railway volume` komutları canlı panelde doğrulanmadı; `eas update:configure` sonrası `app.json`/`eas.json` değişiklikleri gözden geçirilecek; ilk APK'da güncelleme ayarı (`updates.url`, kanal) çalışıyor mu bakılacak.
  - Push sonrası GitHub Actions'ta `backend` iş akışının `image` işi ilk kez çalışacak; yeşil olduğu kontrol edilecek.
  - Kişisel ayarlardaki bildirim anahtarı testi bir kez kararsız (flaky) davrandı; izlenecek.
- Plan 5'ten kalan küçükler:
  - Uzat'ta opsiyon uyarısında "Yine de kaydet" yok (Düzenle'den yapılıyor).
  - Arşivlenmiş mevcut oda düzenlemede seçili görünmüyor.
  - ConflictNotice ekran okuyucuda duyurulmuyor.
  - Jest'te saat dilimi (TZ) sabit değil.
  - Opsiyon süresi alanları new.tsx ile detay ekranında tekrar ediyor.
  - formatRange yılı yazmıyor.
  - Misafir ekranında süresi dolmuş opsiyon gösterilmiyor (`GuestStay`'de bitiş zamanı yok).
- Plan 4'ten küçükler: davet paylaşım mesajında pansiyon adı yüklenmemişse boş kalıyor; üye çıkarınca (çıkaran kişide) bir an "Üye bulunamadı" görünüyor; bildirim izni ayarlardan açılınca kayıt bir sonraki açılışta yapılıyor; çıkışta düğme çift tıklamaya kapalı ama onay sorulmuyor.
- Cihazda elle denenecekler (development build gerekince): bildirime dokununca soğuk açılışta doğru ekran, Android geri tuşu, başlıkların altında çift boşluk olup olmadığı, internet yok bandı, Google girişi. Plan 5'ten: Android'de klavye formdaki alanları kapatıyor mu, Hermes'te tarih ve para biçimi (Intl tr-TR), iOS tarih seçicide ay değiştirme, Bugün'de bildirimle bölüme kaydırma.
- Backend küçükleri (Aşama 2'ye): oda yatak sayısı düşürülürken yapılan kontrol kilitsiz; kapora tutarı boşaltılamıyor (sadece 0).
- Aşama 2: kullanıcı silme gelince "son değişiklik" sorgusu app_user'a left join olmalı.

## Plan serisi (Aşama 1)

1 Backend temeli → 2 Rezervasyon çekirdeği → 3 Zamanlayıcı ve bildirimler → 4 Mobil temel → 5 Mobil rezervasyon ekranları → 6 Canlıya çıkış. Her plan, bir önceki planın kodu bittikten sonra yazılır.

Uygulama yöntemi: Subagent-driven (`superpowers:subagent-driven-development`).

## Alınan kararlar

**Ürün**
- Genel bir ürün, sadece babaya özel değil. İleride App Store ve Google Play'e çıkılabilir. İlk ve en önemli kullanıcı baba.
- Rezervasyonlar sadece telefonla geliyor (Booking vb. entegrasyon yok).
- İlk açılışta kullanıcı pansiyonunu oluşturur: pansiyon adı, odalar (numara + yatak sayısı, örn. 2 ya da 3 yataklı). Her pansiyonun verisi kendine ait.
- Ekip: sahip çalışan ekleyebilir. Yetkiler: "ekleyip düzenleyebilir" ve "sadece görüntüler". (Tahmin, onaylanmadı: davet kodu/linki ile katılım.)
- En kritik an: müşteri telefondayken hangi oda hangi tarihlerde boş, birkaç saniyede görülmeli → doluluk görünümü.
- Rezervasyon alanları: oda, geliş tarihi, çıkış tarihi / gece sayısı, misafir adı, not ("Konyalı"), telefon, kişi sayısı.
- Kapora/ödeme takibi: pansiyon ayarlarından açılıp kapanan seçenek. Açıksa "kapora alındı mı, ne kadar" alanları görünür.
- Bildirimler: ayarlardan seçilen saatlerde. Sabah: bugün gelecekler. Akşam: yarın çıkacak odalar.
- Giriş: Google ile giriş ve Apple ile giriş. E-posta/SMS şimdilik yok (SMS ücretli).

**Teknoloji**
- Mobil: React Native + Expo (TypeScript). Neden: tek kod iki platform, kullanıcı Windows'ta, iOS derlemesi EAS ile bulutta.
- Backend: Spring Boot (Java) + PostgreSQL. Neden: kullanıcının bildiği alan.
- Maliyet hedefi: mümkün olan her şey ücretsiz.
  - Sunucu adayı: Oracle Cloud Always Free sanal makine (Java + Postgres aynı makinede). Render gibi uyuyan ücretsiz servisler uygun değil, saatli bildirim gönderemez.
  - Bildirim: Expo push servisi (ücretsiz).
  - Kaçınılmaz ücretler (sadece mağazaya çıkarken): Apple Developer yıllık 99 $, Google Play tek seferlik 25 $.

- Teknik sürümler: Java 25, Spring Boot 4, Maven. Mobil: Expo'nun en güncel SDK'sı, Expo Router, TanStack Query, i18next. Backend: Spring Data JPA, Flyway, JUnit + Testcontainers. Kendi JWT'miz (Google/Apple kimlik belgesi backend'de doğrulanır). Dakikalık zamanlayıcı ile bildirimler (Expo push). OpenAPI → mobilde otomatik TypeScript istemcisi. GitHub + GitHub Actions.
- Geliştirme ortamı: Windows, yerelde Docker ile Postgres. Sunucu canlıya çıkarken (Oracle Cloud ücretsiz; kart doğrulaması gerekir, ARM makineler bazen dolu).
- Test cihazları: Baba Android → EAS ile APK (ücretsiz, Play hesabı gerekmez). Kullanıcı iPhone → başta Expo Go; gerektiğinde arkadaşın Apple geliştirici ekibine üye olarak TestFlight. (Claude'un kararı) Sadece geliştirme ortamında "test girişi" olacak, canlıda yok.
- Mağazalara çıkış kullanıcının kendi hesaplarıyla: Apple Developer (99 $/yıl), Google Play (tek seferlik 25 $). Arkadaşın hesapları yalnızca test için. Sebep: satıcı adı, kontrol, "Apple ile giriş" kimliklerinin ekibe bağlı olması.
- Google Play yeni kişisel hesap kuralı: herkese açmadan önce en az 12 test kullanıcısı 14 gün kapalı test (aile, arkadaşlar, diğer pansiyon sahipleri).

**Araçlar**
- Kurulu skill'ler: superpowers, expo (resmi), vercel-react-native-skills, supabase-postgres-best-practices (`~/.claude/skills/` altına elle kopyalandı, otomatik güncellenmez).
- Güncel dokümantasyon için Context7 kullanılıyor.

**Ürün (2026-12-03 eklenenler)**
- İnternet yokken uygulama çalışmayabilir: sadece çevrimiçi. İnternet yoksa net bir "bağlantı yok" mesajı gösterilir.
- Tekrar gelen misafir: misafir pansiyon içinde telefon numarasıyla benzersiz bir kayıt. Formda önce telefon girilir; numara kayıtlıysa ad ve not otomatik dolar, geçmiş konaklamaları görünür. Telefonlar tek biçime çevrilerek saklanır (0532…, +90532… aynı numara sayılır).
- Doluluk ekranı iki görünümlü: tablo (odalar × günler, aşağı kaydırılır) ve arama (tarih + kişi sayısı → uygun odalar listesi). Sağ üstteki düğmeyle geçilir, son kullanılan görünüm hatırlanır.
- Rezervasyon durumları: Bekleniyor (gri), Geldi (yeşil + ✓, "Geldi" düğmesiyle), Çıktı (soluk, kesikli), geliş günü geçmiş ama işaretlenmemiş (turuncu + ⚠; dokununca "Geldi" ya da "Gelmedi / iptal"). Durum yalnızca renge bırakılmaz, her zaman işaret de olur (renk körlüğü).
- "Ödeme alındı" işareti durumdan ayrı, tutar yok, her zaman açık. Ödenmemişlerde ₺ işareti (takvim hariç, geri bildirim 7). Kapora ayarı aynı kalıyor (açıksa "alındı mı, ne kadar").
- Akşam bildiriminden sonra, yarın çıkacaklar arasında ödemesi alınmamış oda varsa tek bir ek bildirim ("Ücret alınmadı: 102, 105"). Yoksa bildirim gitmez.
- Bildirime dokununca popup değil, Bugün sekmesinin ilgili bölümü açılır. Sabah → "Bugün gelecekler" ("Geldi" düğmeleriyle). Akşam ve ücret → "Yarın çıkacaklar" (ödenmemişler üstte, "Ödeme alındı" düğmesiyle).
- Bildirimler herkese kişisel açma/kapama ayarıyla gider. Varsayılan: sahip ve düzenleyenlerde açık, görüntüleyenlerde kapalı. Bildirim saatleri pansiyon geneli, sahip belirler.
- Rezervasyon detay sayfası: Uzat (+1 gece ya da yeni çıkış tarihi), Düzenle (tarih, oda, kişi, telefon, not), İptal et (onay + birkaç saniye "Geri al"). Her değişiklikte boşluk kontrolü; çakışmada engel olan rezervasyon ve boş odalar gösterilir.
- İptal silme değildir: tablodan kalkar, oda boşa çıkar, misafir geçmişinde "iptal" olarak kalır.
- (Claude'un kararı) Oda değişikliği bütün rezervasyonu taşır, kalış bölünmez.
- Detayda "Son değişiklik: kim, ne zaman" görünür. Görüntüleyenler düzenleme düğmelerini görmez. Tabloda sürükle-bırak yok.
- İlk kurulum soru soran bir akış: pansiyon adı + konum (saat dilimi) → grup (kat/blok, adı serbest) ve numara aralığı. Odalar yazarken aynı ekranda canlı belirir. "Çoğunlukla kaç yataklı?" → "Hepsi öyle mi?" → farklıysa "Hangileri X yataklı? Dokunarak seç" → "Başka yatak sayısı var mı?" döngüsü. Her yatak sayısı girilebilir (4+ → sayı seçici).
- "Tek oda ekle" ikinci yol olarak kalır (adı serbest: "Bahçe evi", "A3").
- Doluluk tablosunda odalar grup başlıklarıyla ayrılır; grup yoksa tek liste.
- Kurulumdan sonra ayarlardan oda ekleme, düzenleme, arşivleme her zaman yapılabilir.
- Babanın pansiyonu: 1. kat 101–110, 2. kat 201–211 (toplam 21). 211 resepsiyonun üstünde, 5 yataklı. Diğer yatak sayıları kurulumda girilecek.
- Başarı: baba defteri bırakıp sadece uygulamayı kullanıyor. Başarısızlık: uygulama defterden yavaş ya da zahmetli.
- Her şey sonradan düzenlenebilir: pansiyon (ad, konum, bildirim saatleri, kapora ayarı), gruplar (ad, sıra, yeni grup, örn. 3. kat), odalar (numara/ad, yatak, grup, arşiv), misafirler (ad, telefon, not; geçmiş konaklamalar görünür), rezervasyonlar, ekip (yetki değiştirme, çıkarma).
- (Claude'un kararı) Güvenlik kuralları: yatak sayısı mevcut rezervasyondaki kişi sayısının altına düşerse uyarı; gelecekte rezervasyonu olan oda arşivlenemez (önce taşınır); telefon başka misafirde kayıtlıysa birleştirme sorulur.
- İlk sürüme ek özellikler: telefona dokununca arama/WhatsApp; "Paylaş" ile hazır onay mesajı (pansiyon adı, tarihler, gece, oda(lar), kişi, konum linki; kalıp sabit) baba tarafından elle gönderilir; ad/telefonla hızlı misafir arama; sistem yazı boyutu ve karanlık/aydınlık temaya uyum.
- Pansiyon ayarlarında "Konum linki" (Google Maps paylaşım linki yapıştırılır, uygulamada harita yok).
- Birden fazla oda: tek irtibat kişisi, birden fazla oda; tarihler varsayılan olarak ortak, kişi sayısı oda başına. Sonradan her oda ayrı düzenlenebilir. İptalde "sadece bu oda mı, bütün grup mu?" sorulur.
- Opsiyon: "Opsiyonlu" durum + bitiş zamanı (varsayılan yarın 18:00). Tabloda çizgili + saat işareti. Süre dolunca bildirim ("son durum ne?") → Kesinleştir / Süreyi uzat / Boşalt. Kendiliğinden boşalmaz. Opsiyonlu odaya kayıt girilirse uyarı, onaylanırsa opsiyon iptal olur. Opsiyonlar da çift rezervasyon kontrolüne dahil.
- İlk sürüme girmeyecekler (sonra): oda fiyatları/tutar hesabı, raporlar, Booking vb. bağlantı ve online rezervasyon, internetsiz çalışma, Türkçe dışı dil (yapı hazır), e-posta/SMS girişi, web paneli, misafire otomatik mesaj.
- Çalışan daveti: Claude'un kararı → pansiyon sahibi 6 haneli davet kodu üretir, WhatsApp vb. ile paylaşır; çalışan girişten sonra kodu yazıp katılır. Kodun süresi dolar. (Link sonra eklenebilir.)

## Temel teknik kararlar (kullanıcı onayladı, 2026-12-03)

Sonradan değiştirmesi zor olduğu için baştan kurulacaklar:
- Çok işletmeli yapı: her kayıt bir pansiyona bağlı. Kullanıcı ile pansiyon arasında üyelik tablosu (rol: sahip / düzenleyen / görüntüleyen). Aynı kişi birden fazla pansiyonda olabilir.
- Çift rezervasyonu veritabanı engeller (Postgres tarih aralığı exclusion constraint). İki kişi aynı anda aynı odayı giremez.
- Tarihler saat değil gün olarak tutulur (geliş/çıkış günü). Pansiyonun saat dilimi kaydedilir, bildirimler ona göre gönderilir.
- Para kuruş cinsinden tam sayı + para birimi.
- Rezervasyonun durumu: onaylı / iptal / giriş yaptı / çıkış yaptı. Silme yerine iptal, geçmiş kaybolmaz.
- Kim neyi ne zaman değiştirdi kaydı (çalışanlar olduğu için).
- Oda silinmez, arşivlenir (geçmiş rezervasyonlar bozulmasın).
- Tüm metinler çeviri dosyasından gelir (şimdilik sadece Türkçe, sonra dil eklemek ucuz olur).
- Uygulamada "minimum sürüm" kontrolü (eski sürümü zorla güncelletebilmek için).
- Günlük otomatik veritabanı yedeği (ücretsiz depolamaya).
- Mağaza zorunlulukları: hesap silme, gizlilik politikası, KVKK (misafir adı ve telefonu kişisel veri).
- Tek git deposu: `mobile/`, `backend/`, `docs/`.

## Sıradaki adımlar

1. Kullanıcı geri bildirim 6, 7, 8 ve yeni takvimi telefonda dener (1.1.0 APK kendi telefonunda kurulu); yeni geri bildirim varsa yapılır. Babanın telefonuna da 1.1.0 kurulur: https://expo.dev/accounts/emresahbudakai/projects/pansiyon/builds/34009fa1-bf91-4ef9-b165-1671559591a5
2. Baba kullanmaya başlayınca: Railway ücretli plan + yedekler, geri yükleme denemesi (rehber Bölüm 3–4).
3. Mağaza hazırlığı (kullanıcı istedi, 2026-12-10), sırayla: gizlilik politikası/KVKK sayfası, iOS ayarları (Google iOS kimliği `app.json`'da yer tutucu), mağaza görselleri. Sonra Apple Developer hesabı (kullanıcının kendi hesabı) ile TestFlight, en son Google Play kapalı testi.
4. Babanın telefonundan pansiyonu kullanıcı kuracak (sahip: babanın Google hesabı).
5. Push sonrası GitHub Actions'ta `backend` ve `mobile` iş akışlarının yeşil olduğunu kontrol et.