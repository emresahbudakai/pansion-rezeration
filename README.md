# Pansiyon Rezervasyon Uygulaması

Küçük pansiyonlar için telefonla alınan rezervasyonları yöneten mobil uygulama. Bu depoda şu an backend (Spring Boot 4, Java 25, PostgreSQL 18) var.

## Gereksinimler

- Java 25
- Docker (yerel veritabanı ve testler için)

## Yerelde çalıştırma

```bash
# 1. Veritabanını başlat (postgres:18-alpine, port 5432)
docker compose up -d

# 2. Uygulamayı dev profiliyle başlat
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

Windows (cmd/PowerShell) için: `mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"`

Uygulama `http://localhost:8080` adresinde açılır. Swagger arayüzü: <http://localhost:8080/swagger-ui.html>

## Test girişi (yalnızca dev profili)

`dev` profilinde gerçek Google girişi olmadan token alabilirsin. Bu uç nokta (`/api/auth/dev`) başka profillerde yoktur ve bu yüzden `backend/openapi.json` içinde de görünmez. Mobil uygulama bunu yalnızca geliştirmede çağırır.

```bash
curl -s -X POST http://localhost:8080/api/auth/dev \
  -H "Content-Type: application/json" \
  -d '{"email":"baba@example.com","name":"Baba"}'
```

Dönen `accessToken` ile korumalı bir uç noktayı çağır:

```bash
curl -s http://localhost:8080/api/me \
  -H "Authorization: Bearer <accessToken>"
```

## Rezervasyon denemesi

Uygulama dev profiliyle çalışırken (yukarıdaki "Yerelde çalıştırma") sırayla şunları dene. Yanıtlardaki `id` değerlerini bir sonraki adıma elle yaz (`<...>` yerleri). Telefon numarası sahte bir örnektir. Tarihleri kendi bugününe göre değiştir.

```bash
# 1. Dev girişi: dönen accessToken'ı sonraki isteklerde kullan
curl -s -X POST http://localhost:8080/api/auth/dev \
  -H "Content-Type: application/json" \
  -d '{"email":"baba@example.com","name":"Baba"}'

# 2. Pansiyon oluştur: dönen id = <pensionId>
curl -s -X POST http://localhost:8080/api/pensions \
  -H "Authorization: Bearer <accessToken>" -H "Content-Type: application/json" \
  -d '{"name":"Deneme Pansiyon","countryCode":"TR","timezone":"Europe/Istanbul"}'

# 3. 101-105 numaralı odalardan oluşan bir grup ekle (her oda 3 yataklı)
#    Yanıttaki rooms listesinden 101 numaralı odanın id'sini al = <roomId>
curl -s -X POST http://localhost:8080/api/pensions/<pensionId>/groups \
  -H "Authorization: Bearer <accessToken>" -H "Content-Type: application/json" \
  -d '{"name":"Alt kat","rangeStart":101,"rangeEnd":105,"defaultBeds":3,"bedOverrides":{}}'

# 4. Rezervasyon gir (101 numaralı oda, 2 gece, 2 kişi)
curl -s -X POST http://localhost:8080/api/pensions/<pensionId>/bookings \
  -H "Authorization: Bearer <accessToken>" -H "Content-Type: application/json" \
  -d '{"phone":"+905000000000","name":"Deneme Misafir","note":"Deniz manzarası ister","checkIn":"2026-12-03","checkOut":"2026-12-05","rooms":[{"roomId":"<roomId>","guestCount":2}],"option":false,"depositReceived":false,"overrideOptions":false}'

# 5. Doluluk tablosu (from tarihinden itibaren 7 gün)
curl -s "http://localhost:8080/api/pensions/<pensionId>/occupancy?from=2026-12-03&days=7" \
  -H "Authorization: Bearer <accessToken>"

# 6. Bugün ekranı: geliş günü bugünse kayıt "arrivals" içinde görünür
curl -s http://localhost:8080/api/pensions/<pensionId>/today \
  -H "Authorization: Bearer <accessToken>"
```

Aynı odaya aynı tarihlerle 4. adımı tekrarlarsan `409` ve `"code":"STAY_CONFLICT"` döner. Yanıttaki `conflicts` çakışan kalışı, `freeRooms` o tarihlerde boş olan odaları listeler.

Misafir notu (`note`) her rezervasyon girişinde tamamen yenisiyle değişir. Kayıtlı bir telefonla yeni rezervasyon girerken `note` gönderilmezse, `null` ya da boş gönderilirse misafirin kayıtlı notu silinir. Notu korumak için mevcut notu (`/guests/lookup` yanıtındaki `note`) aynen gönder.

## Testler

```bash
cd backend
./mvnw verify
```

Docker çalışıyor olmalı: testler Testcontainers ile geçici bir PostgreSQL 18 başlatır.

## Mobil

Expo (React Native) uygulaması `mobile/` klasöründe. Backend'in dev profiliyle çalışıyor olması gerekir.

```bash
cd mobile
npm install
```

`mobile/.env.local` dosyası oluştur. Telefon bilgisayarın `localhost`'una ulaşamaz, bu yüzden bilgisayarın yerel ağ IP'sini yaz:

```
EXPO_PUBLIC_API_URL=http://<bilgisayar-ip>:8080
```

Üç çalıştırma yolu var:

- **Expo Go:** Mağazadan indirilen hazır bir uygulama. `npx expo start` çıktısındaki QR kodu okutursun, kendi derlemene gerek kalmaz. Google ile giriş burada çalışmaz; dev profilindeki test girişini (`baba@example.com`) kullan.
- **Development build:** Kendi uygulamanın, geliştirme araçlarını içeren özel bir derlemesi. Google girişi gibi yerel (native) modüller için gerekir: `npx eas build -p android --profile development`
- **APK:** Android'e doğrudan kurulan, mağazasız paket: `npx eas build -p android --profile preview`. API adresi EAS'ın `preview` ortamından gelir ve canlı HTTPS adresi olmalıdır (sürüm Android şifresiz `http` adreslerini engeller). Kurulum için [Canlıya çıkış rehberi](docs/canliya-cikis.md).

Backend API'si (`backend/openapi.json`) değişince istemci tiplerini yeniden üret: `npm run gen:api`

Kontroller: `npm run typecheck && npm run lint && npm test`

Sürüm numaraları (`versionCode`, `buildNumber`) EAS tarafından uzaktan yönetilir (`eas.json` içinde `appVersionSource: remote`). Sunucu `minSupportedVersion` değerini yükseltirse eski uygulama "Güncelleme gerekli" ekranını gösterir.

### Mobil ekranlar

Alttaki dört sekme ve onlardan açılan ekranlar:

- **Doluluk:** oda x gün tablosu ve arama (tarih aralığı ve kişi sayısına göre uygun odalar). Boş bir hücreye basınca yeni rezervasyon açılır.
- **Yeni rezervasyon:** telefon, ad, tarihler, odalar ve kişi sayısı; opsiyon ve kapora.
- **Rezervasyon detayı:** misafir, odalar, ödeme ve kapora durumu; geldi işaretleme, iptal.
- **Düzenle ve uzat:** tarih, oda ve kişi sayısı değişikliği; konaklamayı uzatma.
- **Bugün:** bugün gelecekler (Geldi, ödeme alındı) ve yarın çıkacaklar.
- **Misafirler:** arama, geçmiş konaklamalar ve aynı kişinin iki kaydını birleştirme.
- **Ayarlar / Odalar ve gruplar:** oda ve grup düzenleme; sahip için "Arşivlenmiş odalar" (arşivden geri açma).

### Babanın pansiyonunu deneme

1. **Kurulum:** Backend'i dev profilinde çalıştır, uygulamayı aç ve `baba@example.com` test girişiyle gir. Pansiyonu oluştur, oda gruplarını ekle (örneğin 101-121).
2. **Tablodan rezervasyon:** Doluluk sekmesinde boş bir hücreye bas, telefon ve adı yaz, kaydet. Rezervasyon tabloda görünür.
3. **Detay:** Tablodaki rezervasyona bas. Detayda "Geldi" ve ödeme durumunu dene; Düzenle ile bir gece uzat.
4. **Bugün:** Bugüne rezervasyon girdiysen Bugün sekmesinde "Bugün gelecekler" altında görünür.

Senin yapacakların (EAS derlemesi hesap gerektirir, otomatik çalıştırılmaz):

1. Expo hesabı aç, `cd mobile && npx eas init` ile projeyi hesaba bağla.
2. Google Cloud'da OAuth istemcilerini (Android, iOS, web) oluştur; iOS URL şemasını `mobile/app.json` içindeki `REPLACE_WITH_IOS_CLIENT_ID` yerine yaz.

## OpenAPI sözleşmesi

`backend/openapi.json` test paketi tarafından üretilir (`OpenApiContractTest`). API değiştiğinde `./mvnw verify` çalıştırıp dosyayı commit'le; değişiklikler diff'te görünür. Mobil istemci bu dosyadan üretilecek.

## Bildirimler

Zamanlayıcı her dakika çalışır ve vadesi gelen işleri yapar (otomatik çıkış, bildirimler, Expo makbuz kontrolü). Kapatmak için `app.scheduler.enabled=false` (testlerde kapalıdır). Push, Expo servisi üzerinden gider; `EXPO_ACCESS_TOKEN` isteğe bağlıdır (boşsa anahtarsız gönderilir).

Her bildirimin `data` alanında `type` ve `pensionId` vardır. Mobil `type`a göre ekran açar:

| `data.type` | Ne zaman | Mobilde açılan ekran |
|---|---|---|
| `MORNING` | Sabah saatinde, bugün gelecekler | Bugün / Bugün gelecekler |
| `EVENING` | Akşam saatinde, yarın çıkacak odalar | Bugün / Yarın çıkacaklar |
| `UNPAID` | Akşam saatinde, yarın çıkacaklardan ödemesi alınmayanlar | Bugün / Yarın çıkacaklar |
| `OPTION_EXPIRED` | Opsiyonun süresi dolunca | Rezervasyon detayı (`data.stayId`) |

Cihaz kaydı: `PUT /api/me/devices` (Expo token + platform) ve `POST /api/me/devices/unregister`. Her bildirim en fazla bir kez gönderilir; gönderim başarısız olursa tekrar denenmez.

Mobil taraf: giriş yapılınca ve izin verilince Expo push token'ı kaydedilir; çıkışta önce `unregister`, sonra `logout` çağrılır. İzin bir kez sorulur; reddedilirse tekrar sorulmaz, Ayarlar > Kişisel'de "Bildirim izni kapalı" satırı ve sistem ayarlarını açan düğme görünür. Bildirime dokununca ilgili ekran açılır; bildirim başka bir pansiyona aitse önce o pansiyon seçilir, kullanıcı o pansiyonun üyesi değilse bildirim yok sayılır.

**Expo Go push alamaz.** Emülatörde ve EAS `projectId` tanımlı değilken kayıt sessizce atlanır. Gerçek cihazda denemek için önce `eas init` ile `projectId` alınmalı, sonra development build (`eas build --profile development`) kurulmalıdır.

## Canlı ortam

Backend Railway'de `prod` profiliyle, mobil uygulama `preview` profilli APK olarak çalışır. Kurulum, yedek, geri yükleme denemesi ve güncelleme gönderme adım adım [docs/canliya-cikis.md](docs/canliya-cikis.md) içinde.

Canlı backend'i doğrulamak için: `scripts/smoke.sh https://<alan>.up.railway.app` (son satır `OK` olmalı).

### Canlı (prod) ortam değişkenleri

| Değişken | Açıklama |
|---|---|
| `SPRING_PROFILES_ACTIVE` | `prod` |
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | Veritabanı bağlantısı (Railway'de `${{Postgres.PGHOST}}` gibi referanslar) |
| `JWT_SECRET` | Token imzalama anahtarı, en az 32 bayt |
| `GOOGLE_CLIENT_IDS` | Kabul edilen Google client ID'leri, virgülle ayrılmış |
| `EXPO_ACCESS_TOKEN` | İsteğe bağlı. Expo push erişim anahtarı |
