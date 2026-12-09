# Plan 9: Görsel Tasarım — Tasarım Dokümanı

Tarih: 2026-12-09
Durum: Kullanıcı onayı bekliyor

## Amaç ve neden

Uygulama çalışıyor ama görünüşü toplama: her ekran renk, boşluk, yazı boyutu ve köşe yuvarlaklığını kendi içinde yazıyor, alt menüde simge yok, doluluk tablosunda kat adları "…" ile kesiliyor. Kullanıcının isteği: **modern ve şık** bir uygulama. Asıl kullanıcı kullanıcının babası (21 odalı köy pansiyonu), telefonda gündüz ve gece kullanacak.

Onaylanan taslaklar (tarayıcıda açılır, tasarımın bağlayıcı referansı):
- `plan-9-taslaklar/stil-yonu-v2.html` — açık ve koyu tema, Bugün ekranı, gün özeti, alt menü
- `plan-9-taslaklar/doluluk.html` — doluluk tablosu
- `plan-9-taslaklar/form-detay.html` — yeni rezervasyon formu (açık) ve rezervasyon detayı (koyu)

## Hedefler

1. Tek bir tema sistemi: renk, yazı ölçeği, boşluk, köşe yuvarlaklığı, gölge `src/theme/` altında tanımlı; ekranlar sayı yazmaz, temadan alır.
2. İki tema, telefonun moduna göre (bugünkü `useColorScheme` davranışı korunur):
   - **Açık = "Ferah ve doğal"**: açık zemin `#F4F6F3`, beyaz yuvarlak kartlar, ana renk orman yeşili `#1F6B4A`.
   - **Koyu = "Koyu ve premium"**: gece mavisi zemin `#0F1419`, kartlar `#1A2129` + ince kenar `#252E38`, ana renk altın `#E8C27A`.
   - Kullanıcı kararı: iki temada **ana renk farklı kalır** (gündüz yeşil, gece altın).
   - Kesin renk değerleri taslak dosyalarındadır; uygulamada küçük ayar serbest, ama `colors.test.ts`'teki 4.5:1 kontrast kuralı her iki temada geçmeli.
3. Ortak parçalar (`src/ui/`) yeni görünüşe göre yeniden yazılır ve bütün ekranlar bunları kullanır: düğme (ana dolu / ikincil çerçeveli / tehlikeli yazı), metin kutusu (üstte küçük etiket, odakta ana renk çerçeve), kart, liste satırı, durum etiketi (renk + işaret), baş harf yuvarlağı (avatar), sekme seçici (Gelecekler | Çıkacaklar), gece çipleri, −/+ adımlayıcı, bölüm başlığı (küçük büyük harf).
3b. **Bütünlük kuralı (kullanıcının açık isteği):** aynı iş her ekranda birebir aynı görünür. Örnek: "Kaydet" bir formda dolu ana renk, tam genişlik, altta sabitse, bütün formlarda öyledir; "+" (yeni ekle) bir ekranda sağ altta yuvarlak köşeli kare yüzen düğmeyse, ekleme olan her ekranda aynı yerde ve aynı biçimdedir; iptal/sil her yerde kırmızı yazıdır. Bunu sağlamak için: ekranlar renk, köşe, boşluk, yazı boyutu sayısı yazmaz (hepsi temadan); düğme, kutu, kart, satır, etiket, yüzen "+" yalnızca `src/ui/` parçalarıyla çizilir; bir parçanın varyantı rolüyle adlandırılır (ana / ikincil / tehlikeli), ekran bazında stil ezilmez. Plan, ekranlarda kalan doğrudan renk/sayı kullanımını yakalayan bir kontrol (test ya da lint kuralı) içerir.
4. Alt menüde simgeler: Doluluk (takvim), Bugün (güneş), Misafirler (kişiler), Ayarlar (dişli). Seçili sekme ana renkte ve kalın.
5. **Bugün ekranı**: tarih (küçük, büyük harf) + "Bugün" başlığı; altında tek ince satır gün özeti: **N gelecek · N çıkacak · N boş oda**; sekmelerdeki sayılar kalkar (özet gösteriyor). Liste satırları: baş harf yuvarlağı + ad + "Oda 3 · 2 kişi · 3 gece" + durum etiketi.
6. **Doluluk tablosu** (`doluluk.html`):
   - Kat adı tablo genişliğinde tam şerit ("ZEMİN KAT"), kesilmez.
   - Bugün sütunu: başlıkta "BUGÜN" yazısı + ana renkte dolu başlık + sütun boyunca hafif renk (sadece renge dayanmaz).
   - Rezervasyon = kaldığı günler boyunca tek yuvarlak çubuk, içinde misafirin baş harfleri (Ahmet Yılmaz → "AY").
   - Durum = renk + işaret: bekleniyor gri; geldi yeşil ✓; opsiyon çizgili ⏱; gelmedi (geliş günü geçti) turuncu ⚠; çıktı kesik çizgili boş; ödenmedi çubuğun ucunda kırmızı ₺.
   - Tablonun altında durum açıklaması (lejant).
   - Sağ üstte "Bugün" düğmesi, ay adının iki yanında ‹ › okları (bugünkü 30 gün atlama davranışı korunur). Ekranda 5 gün, sağa kaydırınca 30 gün (bugünkü davranış).
7. **Yeni rezervasyon / düzenleme formu** (`form-detay.html`): bölüm başlıkları (Misafir, Tarihler, Odalar); büyük yuvarlak alanlar; bilinen misafirde adın yanında "N. gelişi" etiketi; seçili gece çipi dolu ana renk; oda kartları (açık kart −/+ ile, kapalı kart tek satır); **Kaydet** (dolu) ve **Opsiyonlu kaydet** (çerçeveli) altta sabit, kaydırınca da görünür.
8. **Rezervasyon detayı**: üstte baş harf yuvarlağı + ad + telefon + geliş sayısı; altında üç büyük düğme **Ara · WhatsApp · Paylaş** (Paylaş bugün de var, yeri değişir); oda kartı (durum etiketi, tarihler, kişi, not); ayrı kartta kapora ve ödeme; altta tek ana düğme = eylem listesindeki ilk eylem (dolu); diğer eylemler ikincil düğme; **İptal** kırmızı yazı (düğme değil).
9. Diğer bütün ekranlar (giriş, kurulum, pansiyon seçimi, misafirler, misafir detayı, ayarlar ve alt sayfaları, güncelleme gerekli, onboarding) aynı ortak parçalarla yeni görünüşe geçer; taslağı çizilmemiş ekranlar aynı dili izler.

## Hedef olmayanlar

- İş kuralı, akış, API veya backend değişikliği yok. Eylem listeleri, doğrulamalar, metinler (çeviri anahtarları) aynı kalır; sadece görünüş ve yerleşim değişir. Yeni metin gerekiyorsa (`gelecek`, `çıkacak`, `boş oda`, lejant adları) `tr.json`'a eklenir.
- Uygulama içi tema seçici yok (telefonun modu belirler).
- Özel yazı tipi yok: telefonun yazı tipi (Android'de Roboto). (Claude'un kararı; taslaklar da bununla çizildi.)
- Animasyon/geçiş efekti eklenmez.
- Uygulama simgesi ve açılış ekranı (splash) bu planın dışında (native değişiklik, APK ister).

## Anti-hedefler (çalışsa bile başarısızlık sayılır)

- **Yeni APK gerektirmek.** Bütün değişiklik `eas update` ile telefona gidebilmeli. Yeni native modül eklenmez.
- Mevcut bir özelliğin kaybolması ya da bir düğmenin erişilemez olması.
- Renk körü biri için durumların ayırt edilememesi (her durumda işaret de olmalı).
- Kontrast kuralının (4.5:1) herhangi bir temada bozulması.
- Dokunma alanlarının küçülmesi (en az 44–48 dp kalır).

## Kısıtlar

- Expo SDK 58, React Native 0.88, Expo Router; mevcut testler (jest, ~460 test) yeşil kalmalı. Testler erişilebilirlik adı/rolüyle eleman bulduğu için `accessibilityLabel`/`accessibilityRole` değerleri korunmalı; görünüş değişikliği yüzünden bir test değişiyorsa sebebi gerekçelendirilir.
- Simgeler: `@expo/vector-icons` (JS + font; font `expo-font` ile yüklenir, `expo-font` zaten APK'da). Context7'deki Expo dokümanı bu paketi "deprecated" diye işaretliyor ve Android için `@expo/material-symbols` + `@expo/ui` `Icon` öneriyor; ama o yol native modül ister → APK. Bu planda `@expo/vector-icons` kullanılır, ileride APK yenilenirken `@expo/material-symbols`'e geçiş not edilir. Simge fontu açılışta önceden yüklenir (görünmez simge olmasın). Plan aşamasında: paketin SDK 58 ile uyumlu sürümü `npx expo install` ile kurulur ve OTA ile çalıştığı doğrulanır.
- `src/theme/colors.ts`'teki `Palette` tipi ve `useTheme()` arayüzü genişletilir, kırılmaz; durum renkleri (`status`) yeni değerlerle kalır.

## Yaklaşımlar

1. **Kendi tema sistemimiz (seçilen).** `src/theme/` genişler (renk + yazı + boşluk + köşe + gölge), `src/ui/` parçaları yeniden yazılır, ekranlar bunlara geçer, simgeler `@expo/vector-icons`. Artı: taslaklara birebir, yeni kütüphane yok, APK yok. Eksi: parçaları kendimiz yazarız.
2. Hazır bileşen kütüphanesi (React Native Paper). Material görünüşüyle gelir, taslağa çekmek için çoğu ezilir; çift iş. Elendi.
3. NativeWind (Tailwind). Bütün ekranların biçim kodu baştan yazılır, muhtemelen APK ister. Bu boyut için fazla. Elendi.

Kullanıcı 1. yolu seçti.

## Kullanıcının kararları (bu sohbette)

- Görünüş: "modern ve şık".
- Açık tema = taslak A, koyu tema = taslak B; iki temada ana renk farklı kalır.
- C'deki gün özeti A ve B'ye eklenir, küçük (tek ince satır).
- Doluluk tablosu taslağı onaylandı.
- Form ve detay taslağı onaylandı; detayda Paylaş düğmesi kalır.

## Builder'a kalanlar

- Kesin ölçüler (yazı boyutları, boşluk adımları, gölge değerleri) taslaklara yakın seçilir.
- Bugün özetindeki "boş oda" sayısı: bu gece (bugün→yarın) boş oda sayısı; mevcut uygunluk uç noktasıyla (`/api/pensions/{pid}/availability`, `guests=1`) hesaplanabilir. Yüklenemezse özet o kutuyu göstermez, ekran bozulmaz.
- Taslağı çizilmemiş ekranların yerleşimi aynı dili izler.
- (Claude'un kararı) Taslaktaki bazı renk çiftleri 4.5:1'in altında (ör. turuncu "gelmedi" çubuğunda beyaz yazı, soluk "Çıktı" ve gri ikincil yazı). Bunlarda zemin ya da yazı koyulaştırılır; görünüş taslağa yakın kalır, kontrast testi geçer. Kontrol edilen çiftlere durum çubuğu yazısı da eklenir.
- (Claude'un kararı) Gün özetindeki "gelecek" ve "çıkacak" sayıları, Bugün ekranındaki mevcut "Gelecekler" ve "Çıkacaklar" listelerinin eleman sayısıdır (yeni tanım yok).
- İşin görev görev bölünmesi (ortak parçalar önce, sonra ekranlar).
