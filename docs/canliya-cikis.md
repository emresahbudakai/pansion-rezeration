# Canlıya çıkış rehberi

Bu rehber backend'i Railway'e, mobil uygulamayı babanın telefonuna (APK) taşır. Her adımın sonunda bir doğrulama var; doğrulama geçmeden sonraki adıma geçme.

Gizli değerler (`<JWT_SECRET>` gibi yer tutucular) bu dosyaya, `ILERLEME.md`'ye ya da herhangi bir commit'e asla yazılmaz. Sadece Railway ve EAS panellerine girilir.

**Uygulama sırası:** Bölüm 1 → 2 → 3 → 5 → 6 → 7 → 4 (geri yükleme denemesi, APK kurulduktan sonra) → babanın telefonu → 8. Bölüm numaraları konuya göre, sıra ise yukarıdaki gibidir.

## 1. Ön koşullar ve maliyet

**Hesaplar** (hepsini sen açarsın; kart ve şifreler sende kalır):

- **GitHub:** depo zaten orada (`main` dalı güncel ve push edilmiş olmalı).
- **Railway** (<https://railway.com>): GitHub hesabınla giriş. **Hobby** planı ayda 5 $. Bu 5 $ kullanım kredisi olarak sayılır: backend, Postgres, disk ve yedekler bu krediden düşer, aşan kısım ayrıca ücretlenir.
- **Expo** (<https://expo.dev>): ücretsiz hesap. EAS Build (bulutta APK derleme) ve EAS Update (uygulamaya mağazasız güncelleme gönderme) ücretsiz katmanda kullanılır.
- **Google Cloud** (<https://console.cloud.google.com>): Google ile giriş için OAuth istemcileri. Ücretsiz.

**Bilgisayarında:**

- Git Bash (Windows), `curl` ve `openssl` (Git Bash ile gelir).
- Node.js ve `mobile/` içinde bir kez `npm install`.
- EAS CLI'yi global kur: `npm install --global eas-cli`. Rehberdeki `npx eas ...` komutları bu global kurulumu çalıştırır. Global kurulum yoksa npm, adı aynı olan ilgisiz bir `eas` paketini indirmeyi teklif eder; onaylama.

## 2. Railway: backend ve veritabanı

### 2.1 Proje

1. Railway panelinde **New Project** > **Empty Project**.
2. Projeye anlaşılır bir ad ver (örneğin `pansiyon`).

### 2.2 Postgres servisi

1. Proje tuvalinde (canvas) **+ New** > **Database** > **PostgreSQL**.
2. Servisin adı **`Postgres`** olarak kalsın. Aşağıdaki değişken referansları bu adı kullanır.
3. Doğrulama: servis kartında yeşil "Active" görünür ve kartın altında bir disk (volume) vardır.

### 2.3 `backend` servisi

1. **+ New** > **GitHub Repo** > bu depoyu seç. Railway'e depo erişimi istenirse ver.
2. Yeni servise tıkla > **Settings**:
   - Servis adını `backend` yap.
   - **Source** > **Root Directory**: `/backend`. Railway sadece bu klasörü indirir ve içindeki `Dockerfile` ile derler.
   - **Watch Paths**: `backend/**`. Sadece backend değişince yeniden derler; mobil ya da doküman değişiklikleri derleme başlatmaz.
   - **Deploy** > **Healthcheck Path**: `/actuator/health`. Railway yeni sürümü bu adres 200 dönene kadar trafiğe açmaz; dönmezse eski sürüm çalışmaya devam eder.

### 2.4 Değişkenler

1. Önce bilgisayarında JWT anahtarını üret (Git Bash):

   ```bash
   openssl rand -base64 48
   ```

   Çıktıyı sadece Railway'e yapıştır. Başka bir yere kaydetme; kaybolursa yenisini üretirsin (bu durumda herkes yeniden giriş yapar).

2. `backend` servisi > **Variables** > **Raw Editor**'e şunu yapıştır ve yer tutucuları doldur:

   ```
   SPRING_PROFILES_ACTIVE=prod
   JWT_SECRET=<JWT_SECRET>
   GOOGLE_CLIENT_IDS=<GOOGLE_CLIENT_IDS>
   PGHOST=${{Postgres.PGHOST}}
   PGPORT=${{Postgres.PGPORT}}
   PGDATABASE=${{Postgres.PGDATABASE}}
   PGUSER=${{Postgres.PGUSER}}
   PGPASSWORD=${{Postgres.PGPASSWORD}}
   ```

   - `${{Postgres.PGHOST}}` bir **referanstır**: Railway değeri `Postgres` servisinden kendisi alır. Adres `*.railway.internal` biçimindeki özel ağ adresidir; veritabanı internete açılmaz.
   - `GOOGLE_CLIENT_IDS`: Google istemcilerin henüz yoksa geçici olarak `henuz-yok` yaz. Boş bırakılırsa backend bilerek açılmaz. Bölüm 6'da gerçek kimliklerle değiştireceksin.
   - `EXPO_ACCESS_TOKEN` isteğe bağlıdır (push bildirimleri anahtarsız da gider). Kullanmak istersen expo.dev > hesap ayarları > **Access tokens**'tan bir token üret ve `EXPO_ACCESS_TOKEN=<EXPO_ACCESS_TOKEN>` satırını ekle.
   - `PORT`'u yazma; Railway kendisi verir, backend onu dinler.

3. **Deploy** (ya da üstteki staged değişiklik çubuğunda **Deploy**) ile uygula.
4. Doğrulama: `backend` > **Deployments** > son deploy "Success/Active" olur. Loglarda `Tomcat started on port` satırı görünür.

### 2.5 Herkese açık adres

1. `backend` > **Settings** > **Networking** > **Generate Domain**.
2. Port sorulursa loglardaki `Tomcat started on port` satırındaki sayıyı yaz.
3. Railway `https://<alan>.up.railway.app` biçiminde bir HTTPS adresi verir. Bu adres gizli değildir; `ILERLEME.md`'ye yazılabilir.

### 2.6 Duman testi

Depo kökünde (Git Bash):

```bash
scripts/smoke.sh https://<alan>.up.railway.app
```

Betik beş şeyi kontrol eder: sağlık adresi "UP", `/api/config` cevap veriyor, kimliksiz istek reddediliyor (401), test girişi (`/api/auth/dev`) kapalı, API dokümanı (`/v3/api-docs`) kapalı.

- Doğrulama: son satır `OK`. Değilse `BAŞARISIZ: ...` satırı hangi kontrolün geçmediğini söyler (bkz. Bölüm 9).

## 3. Yedek

Yedek, Railway'in Postgres diskinin (volume) anlık görüntüsüdür. Ayrı betik ya da depolama yok.

1. `Postgres` servisi > **Backups** sekmesi.
2. Zamanlamalardan **Daily** ve **Weekly**'yi aç. **Monthly**'yi açma.
   - Günlük yedek 6 gün, haftalık yedek 27 gün saklanır. Böylece son 6 güne günlük, 27 güne kadar haftalık dönülebilir.
   - Aylık yedek 89 gün saklanır. Silinen kişisel veri (misafir adı, telefon) yedeklerde 30 günden uzun kalmamalı; bu yüzden aylık açılmaz.
3. **Back up now** ile elle bir yedek al.
4. Doğrulama: birkaç dakika içinde listede bugünün tarihli bir yedek görünür.

> **UYARI: `Postgres` servisini ya da diskini asla silme.**
> Railway'de bir disk silinince o diskin **bütün yedekleri de silinir**. Yedekler veri hatalarına karşı korur, diskin silinmesine karşı korumaz. Panelde "Delete" gören her yerde dur ve tekrar düşün.

## 4. Geri yükleme denemesi (bir kez, zorunlu)

Bunu APK kurulup senin telefonunda Google girişi çalıştıktan sonra (Bölüm 7), **baba kullanmaya başlamadan önce** yap. Amaç: yedekten gerçekten geri dönülebildiğini görmek. Babanın pansiyonuna dokunma; senin hesabınla açtığın **"Deneme"** pansiyonunu kullan.

1. Uygulamada "Deneme" pansiyonunda bir rezervasyon gir, misafir adı **A** olsun.
2. Railway > `Postgres` > **Backups** > **Back up now**. Yedek listede görünene kadar bekle.
3. Uygulamada ikinci bir rezervasyon gir, misafir adı **B** olsun.
4. **Backups** listesinde 2. adımdaki yedeğin (tarih ve saatine bak) yanında **Restore**.
5. Railway değişikliği hemen uygulamaz, **staged** (bekleyen) değişiklik olarak hazırlar: yedeğin tarihini taşıyan yeni bir disk aynı yola bağlanır, eski disk bağlantısız olarak projede kalır. Üstteki **Details** ile değişikliğe bak, sonra **Deploy**.
6. `Postgres` servisi yeniden "Active" olunca uygulamada Doluluk ekranını yenile.
7. Doğrulama:
   - **A var, B yok.**
   - `scripts/smoke.sh https://<alan>.up.railway.app` son satırı `OK`. Değilse `backend` servisini bir kez yeniden deploy et (**Deployments** > son deploy > **Redeploy**) ve tekrar dene.
8. Yeni diskin **Backups** sekmesinde Daily ve Weekly'nin açık olduğunu kontrol et; değilse yeniden aç.
9. Eski (bağlantısız) diski hemen silme. Yeni diskin **Backups** listesinde kendi aldığı en az bir **Weekly** yedek görünene kadar (en az 7 gün) beklet. Eski diski silmek **o diskin bütün yedeklerini** de siler. Yeni diskin eski yedeklerin kopyasını taşıyıp taşımadığını varsayma: silmeden önce yeni diskin **Backups** listesine bak, geri yüklemeden önceki tarihli yedekler orada mı kontrol et. Yoksa eski diskin yedekleri tek kopyadır; o zaman eski diski daha uzun tut. Yeni diske ve `Postgres` servisine dokunma.
10. `ILERLEME.md`'ye denemenin tarihini yaz.

## 5. Expo ve EAS

Kısa kavramlar:

- **EAS:** Expo'nun bulut servisi. Derleme (Build) ve güncelleme (Update) yapar.
- **Kanal (channel):** APK'nın hangi güncelleme hattını dinlediği. Babanın APK'sı `preview` kanalını dinler (`mobile/eas.json` > `build.preview.channel`).
- **Ortam (environment):** EAS'ta saklanan değişken takımı. `preview` derlemesi ve güncellemesi `preview` ortamındaki değişkenleri kullanır.

Komutları `mobile/` klasöründe çalıştır:

1. Giriş:

   ```bash
   cd mobile
   npx eas login
   ```

2. Projeyi Expo hesabına bağla. Bu komut `app.json`'a proje kimliğini (`projectId`) yazar:

   ```bash
   npx eas init
   ```

3. EAS Update'i yapılandır. Bu komut `app.json`'a güncelleme adresini (`updates.url`) ekler; `eas.json`'a da dokunabilir:

   ```bash
   npx eas update:configure
   ```

4. Doğrulama: `git diff mobile/app.json mobile/eas.json` içinde `projectId` ve `updates` görünür. `runtimeVersion` hâlâ `{ "policy": "appVersion" }` olmalı; değiştiyse geri al.
5. Bu değişiklikleri commit'le ve push et:

   ```bash
   git add mobile/app.json mobile/eas.json
   git commit -m "chore(mobile): link EAS project and configure updates"
   git push
   ```

6. Ortam değişkenlerini EAS'a yaz. `EXPO_PUBLIC_` ile başlayan değişkenler uygulamanın içine gömülür, yani gizli değildir; bu yüzden `plaintext`. Güncel komut `eas env:set`'tir (`eas env:create` artık eski ve kullanımdan kalkmış bir takma ad).

   ```bash
   npx eas env:set --environment preview --visibility plaintext --name EXPO_PUBLIC_API_URL --value https://<alan>.up.railway.app
   npx eas env:set --environment preview --visibility plaintext --name EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID --value <WEB_CLIENT_ID>
   ```

   - API adresinin sonuna `/` koyma.
   - `<WEB_CLIENT_ID>`'yi Bölüm 6.2'de alırsın. İkinci komutu o zaman çalıştırabilirsin; ama APK'yı (Bölüm 7) ondan **önce** derleme, çünkü kimlik derleme anında APK'ya gömülür.

7. Doğrulama: `npx eas env:list --environment preview` iki değişkeni gösterir.

### 5.1 Android bildirimleri (FCM)

Android'de bildirimi telefona Google'ın Firebase Cloud Messaging (FCM) servisi ulaştırır. Expo push bunu kullanır, bu yüzden bu bölüm yapılmadan Android'de bildirim gelmez.

1. https://console.firebase.google.com → proje ekle → **yeni ad yazma**, Google girişi için açılan Google Cloud projesini seç. Google Analytics kapalı kalabilir.
2. Android uygulaması ekle: paket `com.pansiyonapp.app`. **SHA-1'i boş bırak**, bildirim için gerekmez; doldurursan Bölüm 6.3'teki Android istemcisiyle çakışabilir.
3. `google-services.json`'u indir, `mobile/google-services.json` olarak koy. `mobile/app.json` > `android.googleServicesFile` = `./google-services.json`. Bu dosya commit'lenir: içinde sadece herkese açık kimlikler var.
4. Firebase > ⚙️ Proje ayarları > Hizmet hesapları > **Yeni özel anahtar oluştur**. İnen `...-firebase-adminsdk-....json` **gizlidir**: depoya koyma (kök `.gitignore` bu adı zaten dışarıda tutar), kimseyle paylaşma.
5. Anahtarı EAS'a yükle: https://expo.dev → proje → **Credentials** → Android → `com.pansiyonapp.app` → **Service credentials** > **FCM V1 service account key** → anahtar ekle → dosyayı yükle → **Save**. (Komutla: `npx eas credentials -p android` > Google Service Account > FCM V1.) Anahtar uygulama kimliğine bağlıdır, bütün derleme profilleri kullanır.
6. Yükledikten sonra anahtar dosyasını bilgisayardan sil (gerekirse Firebase'den yenisi üretilir).
7. `googleServicesFile` derleme anında APK'ya girer: yeni APK derle (Bölüm 7). EAS Update bunu getirmez.
8. Doğrulama: yeni APK'da Ayarlar > Kişisel > **Deneme bildirimi gönder** → telefona bildirim gelir.

## 6. Google Cloud: giriş istemcileri

### 6.1 OAuth onay ekranı

1. <https://console.cloud.google.com> > yeni bir proje (örneğin `pansiyon`).
2. **APIs & Services** > **OAuth consent screen** (yeni arayüzde **Google Auth Platform**).
3. Kullanıcı türü **External**. Uygulama adı (`Pansiyon`) ve destek e-postası (kendi adresin).
4. **Test users** (Audience) listesine kendi Gmail adresini ve babanınkini ekle. Uygulama "Testing" durumunda kalabilir; listedeki kişiler giriş yapabilir.

### 6.2 Web istemcisi

1. **Credentials** (ya da **Clients**) > **Create OAuth client** > tür **Web application**, ad `Pansiyon web`. Adres alanlarını boş bırak.
2. Oluşan **Client ID**'yi (`...apps.googleusercontent.com`) kopyala. Bu değer gizli değildir. İki yere yazılır:
   - EAS: Bölüm 5 adım 6'daki `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` komutu.
   - Railway: `backend` > **Variables** > `GOOGLE_CLIENT_IDS` (geçici `henuz-yok` değerinin yerine).

### 6.3 Android istemcisi

Android istemcisi, APK'nın imza parmak izini (SHA-1) ister. İmza anahtarı (keystore) EAS'ta durur.

1. `mobile/` içinde:

   ```bash
   npx eas credentials -p android
   ```

   Profil sorulursa `preview`'u seç. Ekranda keystore bilgileri ve **SHA1 Fingerprint** görünür.
   - Keystore henüz yoksa en kolayı önce Bölüm 7'deki ilk derlemeyi yapmak: EAS keystore'u o sırada oluşturur. Sonra buraya dön. Android istemcisi APK'ya gömülmez, sonradan eklemek için yeniden derleme gerekmez.
2. Google Cloud > **Create OAuth client** > tür **Android**:
   - Paket adı: `com.pansiyonapp.app` (`mobile/app.json` > `android.package`).
   - SHA-1: 1. adımdaki parmak izi.
3. Oluşan Android **Client ID**'yi de `GOOGLE_CLIENT_IDS`'e virgülle ekle:

   ```
   GOOGLE_CLIENT_IDS=<WEB_CLIENT_ID>,<ANDROID_CLIENT_ID>
   ```

4. Railway değişikliği kaydedince `backend` yeniden açılır. Doğrulama: deploy "Active" ve `scripts/smoke.sh https://<alan>.up.railway.app` → `OK`.

## 7. APK

**APK:** Android'e Play Store olmadan doğrudan kurulan uygulama paketi. `preview` profili APK üretir (`mobile/eas.json` > `build.preview.android.buildType: apk`).

1. Ön kontrol: Bölüm 5'teki iki EAS değişkeni ve Bölüm 5 adım 5'teki commit hazır.
2. `mobile/` içinde:

   ```bash
   npx eas build -p android --profile preview
   ```

   İlk seferde keystore oluşturmayı sorarsa evet de. Derleme bulutta 10-20 dakika sürebilir.
3. Bitince terminalde ve expo.dev > proje > **Builds** sayfasında bir **indirme bağlantısı** ve QR kod çıkar.
4. Önce **kendi telefonuna** kur:
   - Bağlantıyı telefonda Chrome ile aç, APK'yı indir, dosyaya dokun.
   - Android "bilinmeyen kaynaklar" uyarısı verir: Chrome için **Bu kaynaktan izin ver**'i aç, geri dön, **Yükle**.
   - Play Protect "tanınmayan uygulama" derse **Yine de yükle**.
5. İlk giriş: uygulamayı aç, **Google ile giriş**. Sonra README'deki ["Babanın pansiyonunu deneme"](../README.md#babanın-pansiyonunu-deneme) adımlarını izle; tek fark, 1. adımdaki test girişi yerine Google girişi kullanılır (APK'da test girişi yoktur). Senin hesabında pansiyonun adı **"Deneme"** olsun.
6. Doğrulama: Ayarlar > Kişisel'in altında `Sürüm 1.0.0 · yerleşik` yazar ("yerleşik": APK'nın içindeki kod çalışıyor, henüz güncelleme gelmedi).
7. Şimdi Bölüm 4'teki geri yükleme denemesini yap.
8. Deneme `OK` ise aynı bağlantıyla **babanın telefonuna** kur (4. adımdaki gibi). Babanın Google hesabıyla giriş yap ve babanın pansiyonunu README adımlarıyla kur (örneğin 101-121 odalar).
9. `ILERLEME.md`'ye APK sürümünü (`1.0.0`) yaz.

## 8. Güncelleme gönderme (EAS Update)

**EAS Update:** Sadece JavaScript kodu ve metinler değiştiyse yeni APK kurmadan telefona güncelleme gönderir.

**runtimeVersion:** Bir güncellemenin hangi APK'larla uyumlu olduğunu belirleyen etiket. `mobile/app.json`'da `"runtimeVersion": { "policy": "appVersion" }` var; yani etiket `version` alanıdır (`1.0.0`). Güncelleme sadece aynı `version` ile derlenmiş APK'lara gider.

1. Değişikliği `main`e birleştir, sonra `mobile/` içinde önce ortam değişkenlerini kontrol et:

   ```bash
   npx eas env:list --environment preview
   ```

   Listede hem `EXPO_PUBLIC_API_URL` hem `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` görünmeli. Biri eksikse güncellemeye yerel `mobile/.env.local` dosyasındaki değer (README'deki geliştirme kurulumundan kalan yerel ağ `http://` adresi) gömülebilir ve telefonlar sunucuya ulaşamaz. En güvenlisi: güncelleme gönderirken `.env.local`'ın adını geçici olarak değiştir (örneğin `.env.local.bak`), bitince geri al. Sonra:

   ```bash
   npx eas update --channel preview --environment preview --message "<kısa açıklama>"
   ```

   `--environment preview` zorunludur: `EXPO_PUBLIC_API_URL` ve `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` bu ortamdan alınıp güncellemeye gömülür.
2. Telefonda uygulamayı tamamen kapat ve aç (güncellemeyi indirir), sonra bir kez daha kapat ve aç (güncellemeyi uygular).
3. Doğrulama: Ayarlar > Kişisel'in altında `Sürüm 1.0.0 · a1b2c3d` gibi 7 karakterlik bir güncelleme kimliği görünür (`yerleşik` yerine). Yeni her güncellemede bu kimlik değişir.

**Yerel (native) değişiklik olursa güncelleme yetmez:**

- Native değişiklik örnekleri: yerel kod içeren bir paket eklemek ya da güncellemek (`npx expo install ...`), `app.json`'da eklenti, izin, ikon ya da paket ayarı değiştirmek, Expo SDK yükseltmek.
- Bu durumda `mobile/app.json`'daki `version`'ı artır (örneğin `1.0.0` → `1.0.1`), yeni APK derle (Bölüm 7, adım 2) ve telefonlara kur. Aynı keystore ile imzalandığı için eski uygulamanın üstüne kurulur.
- Eski sürümlü APK'lar yeni sürüme gönderilen güncellemeleri almaz (çökmesinler diye). Eski uygulamayı kullanmayı engellemek gerekirse backend'de `app.min-supported-version` yükseltilir; eski uygulama "Güncelleme gerekli" ekranını gösterir.

## 9. Sorun giderme

**Healthcheck başarısız, deploy "Failed":**

- `backend` > **Deployments** > başarısız deploy > **View logs**. Backend eksik ya da tehlikeli ayarla bilerek açılmaz ve logda ayarın adını yazar (değerini asla yazmaz):
  - `Could not resolve placeholder 'JWT_SECRET'` (ya da `'PGHOST'` gibi bir `PG*` adı) → değişken hiç tanımlı değil. Railway > `backend` > **Variables**'a ekle.
  - `JWT_SECRET must be at least 32 bytes` → anahtar kısa ya da yok. `openssl rand -base64 48` ile yenisini üret.
  - `JWT_SECRET must not be the development secret` → geliştirme anahtarı girilmiş. Yenisini üret.
  - `GOOGLE_CLIENT_IDS must not be empty` → değişken boş. En az web istemci kimliğini (ya da geçici `henuz-yok`) yaz.
  - `The dev profile must not be active together with prod` → `SPRING_PROFILES_ACTIVE` sadece `prod` olmalı.
  - Veritabanı bağlantı hatası → `PG*` referanslarını ve Postgres servisinin adının `Postgres` olduğunu kontrol et.

**`scripts/smoke.sh` başarısız:**

- `HTTP 000`: adrese ulaşılamadı. Adresi ve deploy durumunu kontrol et.
- `POST /api/auth/dev ... (HTTP 200)`: test girişi açık, yani `dev` profili çalışıyor. Hemen `SPRING_PROFILES_ACTIVE=prod` yap.

**Google girişi `DEVELOPER_ERROR` veriyor:**

- Android istemcisindeki SHA-1 ya da paket adı yanlış. `npx eas credentials -p android` çıktısındaki SHA-1 ile Google Cloud'daki Android istemcisini karşılaştır; paket adı `com.pansiyonapp.app` olmalı.
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` web istemcisinin kimliği olmalı (Android'inki değil). Değiştirdiysen yeni bir `eas update` ya da APK gerekir.

**Giriş "Google'a şu an ulaşılamıyor" diyor:** Backend, Google'ın anahtar adresine (JWKS) ulaşamadı. Genelde geçicidir; biraz sonra tekrar dene. Sürüyorsa `backend` loglarına bak.

**Uygulama "bağlantı yok" gösteriyor:** Bir istek 20 saniye içinde cevap almazsa iptal edilir ve bağlantı hatası olarak görünür. Köyde zayıf çekimde normaldir; tekrar dene. Herkeste sürüyorsa `scripts/smoke.sh` çalıştır.

**Geri yüklemeden sonra eski diske dönmek:**

- Henüz **Deploy**'a basmadıysan: üstteki staged değişiklik çubuğundan değişikliği at (Discard). Hiçbir şey değişmez.
- Deploy ettiysen: eski disk projede bağlantısız duruyor (asıl adıyla). Railway CLI ile yeni diski ayır, eskisini bağla:

  ```bash
  railway login
  railway link
  railway volume list
  railway volume detach --volume <yeni-disk>
  railway volume attach --volume <eski-disk> --service Postgres
  ```

  Bağlama yolu sorulursa panelde diskin üzerinde yazan yolu yaz. Sonra `Postgres` yeniden deploy olur. Doğrulama: `scripts/smoke.sh` → `OK` ve uygulamadaki veriler beklendiği gibi. Hiçbir diski silme.

**Railway kredi uyarısı:**

- Railway > **Usage** sayfasında aylık tahmini kullanımı gör. Hobby'nin 5 $'lık kredisini aşan kısım karta yansır.
- Sert limit (hard limit) koyarsan limit aşılınca servisler durur ve babanın uygulaması çalışmaz; bunun yerine sadece e-posta uyarı eşiği koy.
- Kullanım beklenmedik yükseldiyse `backend` loglarında hata döngüsü (sürekli yeniden başlama) olup olmadığına bak.
