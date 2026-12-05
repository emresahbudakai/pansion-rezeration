# Plan 6: Canlıya Çıkış (Aşama 1 teslimi): Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aşama 1 babanın telefonuna gider. Backend ve veritabanı Railway'de HTTPS ile çalışır, veritabanı Railway'in disk yedekleriyle her gün yedeklenir ve geri yükleme bir kez denenir. Babanın Android telefonuna EAS ile APK kurulur ve sonraki JavaScript düzeltmeleri EAS Update ile gönderilir. Kod tarafı canlı ortama hazırlanır: canlı yapılandırması, sağlık kontrolü, Docker imajı, zayıf internete karşı mobil sertleştirme. Plan 4 ve Plan 5'ten kalan küçük işlerin Aşama 1'i etkileyenleri de bu planda kapatılır.

**Architecture:**
- **Railway projesi** iki servisten oluşur:
  1. `backend`: bu depodan, kök dizini `/backend`, `backend/Dockerfile` ile derlenir.
  2. `Postgres`: Railway'in Postgres şablonu. Backend'e özel ağ (`*.railway.internal`) üzerinden bağlanır. Diski için Railway'in günlük ve haftalık yedekleri açılır (kullanıcının kararı, 2026-12-06: yedek sadece Railway'de, ayrı depolama yok).
- Backend `prod` profiliyle açılır. Ayarlar eksik ya da tehlikeliyse hiç açılmaz.
- Mobil `preview` profili babanın APK'sıdır: `channel: preview`, `environment: preview`. API adresi ve Google istemci kimliği EAS ortam değişkenlerinden gelir.
- Kurulum adımları (hesaplar, panel ayarları, gizli değerler) koda değil `docs/canliya-cikis.md` rehberine yazılır. Gerçek canlıya çıkış, kod task'ları bittikten sonra kullanıcıyla birlikte bu rehberle yapılır.

**Tech Stack:** Plan 4 ve 5'tekilere ek olarak:
- Backend: `spring-boot-starter-actuator` (sadece health).
- Altyapı: Docker (`eclipse-temurin:25`), Railway (Hobby; Postgres ve disk yedekleri).
- Mobil: `expo-updates`, `npx expo install` ile.

**Spec:** `docs/superpowers/specs/2026-12-03-pansiyon-rezervasyon-design.md`, özellikle 3 (teslim sırası, Aşama 1), 5.1 (test girişi canlıda yok), 5.13, 6.5 (ortamlar, yedek, HTTPS) ve 6.6 (yedek saklama 30 gün, loglarda kişisel veri yok). Önceki planlar: Plan 4 ve Plan 5. Onların Global Constraints'i aynen geçerli.

## Global Constraints

- Plan 4 ve Plan 5 Global Constraints aynen geçerlidir:
  - Türkçe metinler `tr.json`'da.
  - ESLint kuralları, `allowFontScaling={false}` yasak.
  - Sadece çevrimiçi.
  - `npx expo install`.
  - Context7 zorunlu.
- Backend'e dokunan her task sonunda `cd backend && ./mvnw verify` yeşil olmalı. API değiştiyse `backend/openapi.json` ve `mobile/src/api/schema.d.ts` (`npm run gen:api`) güncel hâlde commit'lenmiş olmalı.
- Mobil her task sonunda `cd mobile && npm run typecheck && npm run lint && npm test` yeşil olmalı.
- **Gizli değerler** (JWT anahtarı, veritabanı şifresi, Expo erişim token'ı) depoya, `ILERLEME.md`'ye, loglara ve test çıktılarına asla yazılmaz. Depoda sadece değişken adları ve örnek yer tutucular (`<JWT_SECRET>`) bulunur.
- **Test girişi canlıda yok** (spec 5.1):
  - Backend'de `DevLoginController` yalnızca `dev` profilinde var. `prod` ile `dev` aynı anda açılamaz.
  - Mobilde test girişi `__DEV__` dalında. APK'da `__DEV__` false olduğu için görünmez.
- **Maliyet:**
  - Railway Hobby (ayda $5 kredi, aşan kullanım ücretli; yedekler disk fiyatıyla, sadece değişen kısım; kullanıcının kararı).
  - EAS Build ve Update ücretsiz katman.
  - Özel alan adı yok: Railway'in `*.up.railway.app` HTTPS adresi kullanılır.
- **Yedek:**
  - Günlük yedek (6 gün saklanır) ve haftalık yedek (27 gün saklanır) birlikte açılır. Böylece son 6 gün günlük, 27 güne kadar haftalık geri dönülebilir ve hiçbir yedek 30 günden uzun kalmaz (spec 6.6).
  - Aylık yedek (89 gün) açılmaz: silinen kişisel veri 30 günden uzun kalırdı.
  - Babanın verisinin kaybolması tek başına başarısızlıktır (spec 6.5).
  - Railway'de bir diski silmek o diskin bütün yedeklerini de siler. Postgres servisi ve diski asla silinmez; rehber bunu uyarır.
- Telefon numaraları ve misafir adları loglara yazılmaz. Yedek ve sağlık kontrolü logları da buna dahil.

## Review Focus

1. **Canlı ortam eksik ya da tehlikeli ayarla açılırsa:**
   - Durumlar: `JWT_SECRET` yok, kısa ya da geliştirme anahtarıyla aynı; `GOOGLE_CLIENT_IDS` boş; `dev` profili de açık.
   - Beklenen: Backend hiç açılmamalı ve logda hangi ayarın eksik olduğu (değeri değil, adı) yazmalı. Sessizce açılıp herkesin giriş yapamadığı ya da test girişinin açık kaldığı bir sunucu olmamalı.
   - Test: Task 1 `ProdConfigCheckTest`.
2. **Yedek alınıyor görünüp geri dönülemezse:**
   - Beklenen: Geri yüklemeden sonra yedekten önceki kayıt geri gelmeli, yedekten sonraki kayıt gitmeli. Backend yeni diskle sorunsuz açılmalı (Flyway migration'ları "zaten uygulanmış" görmeli).
   - Test: Birim testi yok. Canlıya çıkışta, baba kullanmaya başlamadan önce, bir kez gerçek geri yükleme yapılır (Canlıya çıkış adım 2). `scripts/smoke.sh` sonrasında "OK" vermeli.
   - Backend imajının boş veritabanında migration'larla açılması Task 3'ün CI testinde sınanır.
3. **Google'ın anahtar adresine (JWKS) ulaşılamazsa:**
   - Beklenen: Giriş `401 ID_TOKEN_INVALID` ("oturum geçersiz") yerine `503 IDENTITY_PROVIDER_UNAVAILABLE` dönmeli. Mobil "Google'a şu an ulaşılamıyor" demeli.
   - Test: Task 2 `jwksOutageIs503`, Task 4 hata metni testi.
4. **Köyde istek askıda kalırsa (yanıt hiç gelmez):**
   - Beklenen: İstek 20 saniyede zaman aşımına uğramalı ve bağlantı hatası olarak görünmeli. Düğme sonsuza kadar dönmemeli, form içeriği kaybolmamalı.
   - Yeni rezervasyonda kayıt öncesi telefon araması beklenirken Kaydet yükleniyor göstermeli ve ekrandan çıkılırsa kayıt sessizce gönderilmemeli.
   - Test: Task 4 `timesOutHungRequest`, Task 5 testleri.
5. **Yerel (native) kodu değiştiren bir değişiklik EAS Update ile eski APK'ya gönderilirse:**
   - Beklenen: Uygulama çökmemeli. `runtimeVersion` politikası `appVersion` olduğundan güncelleme sadece aynı sürümlü APK'lara gider.
   - Rehber, native bağımlılık değişince `version` artırılıp yeni APK kurulacağını söyler.
   - Test: Task 4 `app config pins runtime version to app version`.

## Bu planda Claude'un verdiği kararlar (kullanıcı itiraz edebilir)

1. **Railway kurulumu panelden yapılır:**
   - Railway'in `railway.json`/`railway.toml` (config as code) desteği kullanımdan kalkıyor; 2027-01-01'e kadar çalışıyor.
   - Servis ayarları (kök dizin, healthcheck yolu, yedek zamanlaması, değişkenler) panelden girilir ve `docs/canliya-cikis.md`'de adım adım yazılıdır.
   - Backend `Dockerfile` ile derlenir. Railway bir Dockerfile bulursa onu kullanır.
2. **Sağlık kontrolü:**
   - `spring-boot-starter-actuator` eklenir. Sadece `/actuator/health` açılır; veritabanı bağlantısını da kontrol eder.
   - Ayrıntı gösterilmez (`show-details: never`), kimlik doğrulaması istemez.
   - Railway healthcheck yolu budur.
3. **Canlı profili `prod`:**
   - `SPRING_PROFILES_ACTIVE=prod` ile açılır.
   - `application-prod.yml` veritabanı adresini Railway'in `PGHOST`/`PGPORT`/`PGDATABASE`/`PGUSER`/`PGPASSWORD` değişkenlerinden kurar.
   - Swagger UI ve `/v3/api-docs` kapalıdır.
   - `server.port` `PORT` değişkeninden gelir (varsayılan 8080).
4. **Açılış kontrolü (fail fast):**
   - `prod` profilinde şunlardan biri varsa uygulama açılmaz:
     - `JWT_SECRET` 32 bayttan kısa ya da geliştirme anahtarıyla aynı.
     - `GOOGLE_CLIENT_IDS` boş.
     - `dev` profili de açık.
   - Log sadece ayarın adını yazar.
5. **Yenileme token toleransı 5 dakika** (kullanıcının kararı, 2026-12-06):
   - Plan 5 karar 12'deki 60 saniye 5 dakika olur.
   - `app.auth.refresh-reuse-grace` ayarı ile değiştirilebilir. Varsayılan `PT5M`.
6. **Google JWKS'e ulaşılamazsa** (Plan 4'ten kalan):
   - `503 IDENTITY_PROVIDER_UNAVAILABLE` döner.
   - Mobil metin: "Google'a şu an ulaşılamıyor. Biraz sonra tekrar deneyin."
7. **Yedek** (kullanıcının kararı: sadece Railway):
   - Postgres servisinin diski için Railway panelinde (Backups sekmesi) **günlük** ve **haftalık** yedek zamanlaması açılır.
   - Yedek kodu, betik ya da ayrı depolama yoktur.
   - Kalan risk: Railway hesabı ya da Postgres diski kaybolursa yedekler de gider. Bunu kullanıcı bilerek seçti.
8. **Geri yükleme denemesi:**
   - Canlıya çıkışta, baba kullanmaya başlamadan önce gerçek veritabanında bir kez yapılır:
     1. Deneme pansiyonunda kayıt A girilir.
     2. Elle yedek alınır.
     3. Kayıt B girilir.
     4. Yedek geri yüklenir (Railway yeni disk açar, eskisini bağlantısız saklar).
     5. A var ve B yok olmalı. `scripts/smoke.sh` "OK" vermeli.
   - Deneme, kullanıcının kendi hesabıyla açtığı "Deneme" adlı ayrı bir pansiyonda yapılır. Babanın pansiyonuna dokunulmaz.
   - Eski disk birkaç gün sonra panelden silinebilir. Yeni diskin yedekleri sürer.
9. **Mobil derleme ve güncelleme:**
   - Babanın APK'sı `preview` profilidir: `channel: preview`, `environment: preview`.
   - `runtimeVersion: { policy: "appVersion" }`.
   - JavaScript düzeltmeleri `eas update --channel preview --environment preview` ile gönderilir.
   - Native bağımlılık değişirse `version` artırılır ve yeni APK kurulur.
   - API adresi (`EXPO_PUBLIC_API_URL`) ve Google web istemci kimliği (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`) EAS ortam değişkenleridir (`eas env:set --environment preview`). `eas.json`'daki boş `EXPO_PUBLIC_API_URL` kaldırılır.
10. **İstek zaman aşımı:**
    - Her API isteği en fazla 20 saniye bekler.
    - Zaman aşımı mevcut bağlantı hatası (`networkError`) gibi davranır; "İnternet bağlantısı yok" bandı mantığı değişmez.
11. **Sürüm bilgisi:**
    - Ayarlar > Kişisel ekranının altında "Sürüm 1.0.0 · güncelleme a1b2c3d" ya da "Sürüm 1.0.0 · yerleşik" yazar.
    - Babanın telefonunda hangi güncellemenin çalıştığını görmek için kullanılır.
12. **Bu plana alınmayan kalanlar** (Aşama 1'i etkilemiyor, sonraya):
    - Oda yatak sayısı düşürülürken yapılan kontrolün kilitsiz olması (zaten sadece uyarı).
    - Kapora tutarının boşaltılamaması.
    - Hesap silme ile ilgili işler, Apple girişi, iOS istemcisi (Aşama 2).
    - Saat seçici.
    - ConflictNotice'in ekran okuyucuda duyurulması.
    - `formatRange`'te yıl.
    - Misafir ekranında süresi dolmuş opsiyon.
    - Opsiyon alanlarının iki ekranda tekrar etmesi.

## Kullanıcının yapacakları (hesap ve para işleri; Claude adım adım rehberlik eder)

Bunlar kod task'larını beklemez; canlıya çıkış bölümünde sırayla yapılır. Ayrıntılar `docs/canliya-cikis.md`'dedir (Task 6).

1. **Railway hesabı ve Hobby planı.** Kart gerekir. Para kararı kullanıcınındır; fiyat hesabı açarken birlikte kontrol edilir.
2. **Ücretsiz Expo hesabı.** Ardından `cd mobile && npx eas login && npx eas init`.
3. **Google Cloud'da OAuth istemcileri:**
   - Web istemcisi: backend bunu kitle (`aud`) olarak doğrular, mobil `webClientId` olarak kullanır.
   - Android istemcisi: paket `com.pansiyonapp.app`, SHA-1 EAS'taki imza anahtarından alınır (`npx eas credentials`).
   - iOS istemcisi Aşama 2'ye kalır.
4. **Babanın telefonuna APK kurulumu:** EAS'ın verdiği bağlantıdan indirilir, "bilinmeyen kaynaklara izin" verilir.

---

### Task 1: Backend: canlı ortam yapılandırması ve sağlık kontrolü

**Files:**
- Create: `backend/src/main/resources/application-prod.yml`, `backend/src/main/java/com/pansiyonapp/common/ProdConfigCheck.java`
- Modify: `backend/pom.xml` (`spring-boot-starter-actuator`), `backend/src/main/resources/application.yml` (actuator ayarları, `server.port: ${PORT:8080}`), `backend/src/main/java/com/pansiyonapp/common/SecurityConfig.java` (`/actuator/health` kimliksiz izinli)
- Test: `backend/src/test/java/com/pansiyonapp/common/ProdConfigCheckTest.java`, `HealthEndpointTest.java`

**Interfaces:**
- Produces:
  - `GET /actuator/health` → `200 {"status":"UP"}`. Kimlik istemez, ayrıntı göstermez, veritabanına ulaşılamazsa `503`.
  - Başka hiçbir actuator uç noktası açık değildir. `openapi.json` değişmez: actuator springdoc'ta görünmemeli, görünürse `springdoc.show-actuator: false`.
  - `ProdConfigCheck`: `@Profile("prod")` bileşeni, uygulama açılırken (bağlam kurulurken) çalışır. Aşağıdaki durumların her birinde `IllegalStateException` fırlatır; mesaj ayarın adını içerir, değerini içermez:
    - `app.jwt.secret` 32 bayttan kısa → mesaj `"JWT_SECRET"` içerir.
    - `app.jwt.secret` geliştirme anahtarı `dev-only-secret-change-me-0123456789abcdef` ile aynı → mesaj `"JWT_SECRET"` içerir.
    - `app.google.client-ids` boş → mesaj `"GOOGLE_CLIENT_IDS"` içerir.
    - `dev` profili de etkin → mesaj `"dev"` içerir.
  - `application-prod.yml`:
    - `spring.datasource.url: jdbc:postgresql://${PGHOST}:${PGPORT}/${PGDATABASE}`, `username: ${PGUSER}`, `password: ${PGPASSWORD}`.
    - `springdoc.api-docs.enabled: false`, `springdoc.swagger-ui.enabled: false`.

- [ ] **Step 1: Başarısız testleri yaz.**

```java
// ProdConfigCheckTest: ApplicationContextRunner ya da doğrudan sınıf testi, profil + özelliklerle
@Test void shortSecretFailsNamingTheVariable()     // secret "kisa" → mesaj "JWT_SECRET" içerir, "kisa" içermez
@Test void devSecretFails()
@Test void missingGoogleClientIdsFails()
@Test void devProfileTogetherWithProdFails()
@Test void validProdConfigStarts()                 // 48 baytlık secret + client id → hata yok
@Test void checkIsInactiveWithoutProdProfile()     // dev/test profilinde kısa secret → hata yok
// HealthEndpointTest (mevcut entegrasyon test tabanı, Testcontainers)
@Test void healthIsPublicAndUp()                   // kimliksiz GET /actuator/health → 200, gövde {"status":"UP"} (ayrıntı yok)
@Test void otherActuatorEndpointsAreClosed()       // GET /actuator/env, /actuator/beans → 401/404 (200 değil)
@Test void swaggerIsOffInProd()                    // prod profiliyle /v3/api-docs → 404 (OpenApiContractTest dev/test profilinde çalışmaya devam eder)
```

- [ ] **Step 2:** `./mvnw verify` → FAIL. Uygula. Actuator ve Spring Boot 4.2 ayar adları için Context7'ye bak.
- [ ] **Step 3:** `cd backend && ./mvnw verify` → PASS. `git diff --exit-code backend/openapi.json` → değişiklik yok.
- [ ] **Step 4: Commit** `feat(backend): prod profile, startup config check, health endpoint`

---

### Task 2: Backend: kimlik ve bildirim sertleştirme (Plan 4/5 kalanları)

**Files:**
- Modify:
  - `backend/src/main/java/com/pansiyonapp/auth/TokenService.java`: `REUSE_GRACE` → ayar.
  - `auth/GoogleIdentityVerifier.java`: JWKS hatası.
  - `common/ProblemSchema.java` ya da hata kodu listesi; yeni kod belgelenecekse.
  - `team/TeamDtos.java`: `AcceptRequest.code` için `@Size`.
  - `notification/PushDispatcher.java`: `push_ticket.created_at` uygulama saatinden.
  - `notification/ExpoPushClient.java`: makbuz sorgusu 1000'lik.
  - `booking/TodayService.java`: tek salt-okunur işlem.
  - `backend/openapi.json`, `mobile/src/api/schema.d.ts`: değiştiyse.
- Test: mevcut test sınıflarının yanına.
  - `TokenServiceTest`.
  - Google doğrulayıcı testi.
  - `InviteFlowTest`.
  - Push testleri.
  - Today testleri: 404 ve görüntüleyen.
  - Stay POST testleri: 404 ve görüntüleyen.

**Interfaces:**
- Produces:
  - **Token toleransı:** `app.auth.refresh-reuse-grace` (`Duration`, varsayılan `PT5M`). Davranış Plan 5 karar 12 ve Ruling N ile aynı, sadece süre değişir.
  - **JWKS hatası:** `GoogleIdentityVerifier.verify` içinde, `JwtException`'ın neden zincirinde Nimbus `KeySourceException` varsa (JWKS alınamadı) `ApiException(503, "IDENTITY_PROVIDER_UNAVAILABLE")` fırlatılır. Diğer `JwtException`'lar `401 ID_TOKEN_INVALID` olarak kalır. Spring Security 7'de JWKS hatasının hangi sınıfla geldiğini Context7 ile doğrula.
  - **Davet kodu:** `AcceptRequest.code` `@Size(max = 16)` taşır (kod 6 haneli, kısa bir pay bırakılır). Fazlası `400 VALIDATION_FAILED`.
  - **Push bileti zamanı:** `push_ticket` eklenirken `created_at` uygulamanın `Clock`'undan verilir (veritabanı `now()` değil). Böylece makbuz sorgusundaki `created_at <= now - MIN_AGE` karşılaştırması aynı saatle yapılır.
  - **Makbuzlar:** Expo makbuz isteği 1000 bilet kimliğiyle gruplanır, gönderim 100'lük kalır. `BATCH_SIZE` ikiye ayrılır: `SEND_BATCH = 100`, `RECEIPT_BATCH = 1000`.
  - **Bugün ekranı:** `TodayService.today` `@Transactional(readOnly = true)` olur, dört sorgu aynı anlık görüntüyü okur.

- [ ] **Step 1: Başarısız testleri yaz.**

```java
@Test void lostResponseWithinFiveMinutesReissues()      // A → B; A 4 dk 59 sn sonra → yeni çift
@Test void reuseAfterFiveMinutesRevokesAll()            // A → B; A 5 dk 1 sn sonra → 401 REFRESH_REUSED
@Test void jwksOutageIs503()                            // decoder new JwtException("x", new RemoteKeySourceException(...)) fırlatır → 503 IDENTITY_PROVIDER_UNAVAILABLE
@Test void badSignatureStays401()                       // düz JwtException → 401 ID_TOKEN_INVALID
@Test void overlongInviteCodeIs400()                    // 17 karakter → 400 VALIDATION_FAILED
@Test void pushTicketCreatedAtUsesAppClock()            // sabit Clock 2026-12-06T10:00Z → push_ticket.created_at = o an
@Test void receiptsAreRequestedInBatchesOf1000()        // 1500 bilet → 2 istek (1000 + 500)
@Test void todayOtherPensionIs404()                     // PensionAccess kuralı: üye olmayan → 404 NOT_FOUND
@Test void todayViewerCanRead()                         // VIEWER → 200
@Test void stayActionsViewerIs403()                     // VIEWER POST /stays/{id}/check-in, /payment → 403 INSUFFICIENT_ROLE
@Test void stayActionsOtherPensionIs404()
```

- [ ] **Step 2:** `./mvnw verify` → FAIL. Uygula.
- [ ] **Step 3:** `./mvnw verify` → PASS. `openapi.json` değiştiyse yeniden üret ve `npm run gen:api` çalıştır.
- [ ] **Step 4: Commit** `fix(backend): 5 min refresh grace, JWKS outage 503, push and today hardening`

---

### Task 3: Backend Docker imajı ve CI'da açılış testi

**Files:**
- Create: `backend/Dockerfile`, `backend/.dockerignore`
- Modify: `.github/workflows/backend.yml` (imaj derleme ve açılış testi işi; `permissions: contents: read`)

**Interfaces:**
- Produces:
  - **İmaj** çok aşamalıdır:
    - Derleme aşaması `eclipse-temurin:25-jdk`, `./mvnw -B -DskipTests package` (testler CI'ın `verify` işinde çalışır).
    - Çalışma aşaması `eclipse-temurin:25-jre`, root olmayan kullanıcıyla.
    - Komut `java -XX:MaxRAMPercentage=75 -jar /app/app.jar`.
    - `EXPOSE 8080`. Port `PORT` değişkeninden gelir (Task 1).
  - **`.dockerignore`:** `target/`, `.idea/` vb.
  - **CI işi `image`:**
    - `docker build backend`.
    - Bir `postgres:18-alpine` servis konteyneri.
    - İmaj `SPRING_PROFILES_ACTIVE=prod`, test amaçlı geçici `JWT_SECRET` (CI içinde `openssl rand` ile üretilir, loga basılmaz) ve sahte `GOOGLE_CLIENT_IDS=ci-test` ile çalıştırılır.
    - `/actuator/health` 120 saniye içinde `200` dönmeli. Flyway migration'ları boş veritabanına uygulanmış olur.
    - Ardından `JWT_SECRET` boş verilerek ikinci bir çalıştırma yapılır: konteyner sıfırdan farklı kodla çıkmalı (Review Focus 1).
  - **Mevcut iş:** `mobile.yml`'deki gibi `permissions: contents: read`.

- [ ] **Step 1:** Dockerfile'ı yaz. Yerelde `docker build -t pansiyon-backend backend` → başarılı.
- [ ] **Step 2:** Yerelde dene:
  - `docker compose up -d postgres` (repo kökündeki compose).
  - İmajı `--network host` ya da compose ağıyla, `SPRING_PROFILES_ACTIVE=prod`, `PGHOST`… değişkenleri ve güçlü bir `JWT_SECRET` ile çalıştır.
  - `curl -fsS localhost:8080/actuator/health` → `{"status":"UP"}`.
  - `JWT_SECRET=kisa` ile → konteyner çıkar, logda `JWT_SECRET` adı geçer, değer geçmez.
- [ ] **Step 3:** CI işini ekle. Workflow sözdizimi için `actionlint` varsa çalıştır, yoksa YAML'ı dikkatle kontrol et. İş, push'tan sonra GitHub'da yeşil olmalı (controller push sonrası `gh run watch` ile kontrol eder).
- [ ] **Step 4: Commit** `build(backend): Dockerfile and CI image smoke test`

---

### Task 4: Mobil: canlı derleme ayarları, zaman aşımı, sürüm bilgisi

**Files:**
- Modify:
  - `mobile/package.json`: `expo-updates`, `npx expo install expo-updates` ile.
  - `mobile/app.json`: `runtimeVersion: { "policy": "appVersion" }`; `updates.url` `eas update:configure` ile gelir. Task'ta `eas init` yapılmadığı için `projectId` yoksa alan eklenmez, rehbere yazılır.
  - `mobile/eas.json`:
    - `preview`: `channel: "preview"`, `environment: "preview"`; boş `env` kaldırılır.
    - `production`: `channel: "production"`, `environment: "production"`.
    - `development`: `environment: "development"`.
  - `mobile/src/api/client.ts`: istek zaman aşımı.
  - Kişisel ayarlar ekranı (`app/(app)/settings/` altında; Plan 4'teki dosya): sürüm satırı.
  - `mobile/src/i18n/tr.json`: `errors.IDENTITY_PROVIDER_UNAVAILABLE`, `settings.version`, `settings.updateBuiltIn`.
  - `mobile/src/api/schema.d.ts`: Task 2'de değiştiyse.
- Test:
  - `mobile/src/api/client.test.ts` ya da mevcut istemci testinin yanı.
  - `mobile/src/__tests__/app-config.test.ts`.
  - Kişisel ayarlar ekran testi.

**Interfaces:**
- Consumes: Task 2 `503 IDENTITY_PROVIDER_UNAVAILABLE`.
- Produces:
  - **Zaman aşımı:** Her API isteği (openapi-fetch istemcisi ve token yenileme isteği) `REQUEST_TIMEOUT_MS = 20000` sonra iptal edilir ve `networkError()` ile aynı hata olur. Hermes'te `AbortSignal.timeout` yoksa `AbortController` + `setTimeout`; Context7 ile kontrol et. Kullanıcının kendi iptali yoktur.
  - **Sürüm satırı:** `expo-application` ya da `expo-constants` ile `version`; `expo-updates` ile `Updates.updateId` (ilk 7 karakter) ya da `Updates.isEmbeddedLaunch` → "yerleşik". Metin: `settings.version` = "Sürüm {{version}} · {{update}}", `settings.updateBuiltIn` = "yerleşik". Jest'te `expo-updates` mock'lanır.
  - **Hata metni:** `errors.IDENTITY_PROVIDER_UNAVAILABLE` = "Google'a şu an ulaşılamıyor. Biraz sonra tekrar deneyin."

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
test('timesOutHungRequest')                         // sahte fetch hiç dönmez; jest fake timers 20 sn → ApiError kind 'network'
test('fast request is not affected by the timeout')
test('app config pins runtime version to app version')   // app.json expo.runtimeVersion.policy === 'appVersion'
test('eas preview profile uses the preview channel and environment') // eas.json build.preview.channel/environment === 'preview', env.EXPO_PUBLIC_API_URL yok
test('settings shows version and update id')        // Updates.updateId 'a1b2c3d4…' → "Sürüm 1.0.0 · a1b2c3d"
test('settings shows built-in when running the embedded bundle')
test('identity provider outage message')            // errorMessage(ApiError 503 IDENTITY_PROVIDER_UNAVAILABLE) → tr metni
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula. `expo-updates` kurulumu ve `runtimeVersion` için Context7'ye bak (Expo SDK 58).
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS. `npx expo config --type public` hatasız çalışmalı.
- [ ] **Step 4: Commit** `feat(mobile): EAS update setup, request timeout, version in settings`

---

### Task 5: Mobil: zayıf internette kalan Plan 5 küçükleri

**Files:**
- Modify:
  - `mobile/app/(app)/stays/new.tsx`: kayıt öncesi aramada bekleme durumu ve ekran kapandıysa göndermeme.
  - `mobile/app/(app)/guests/[gid].tsx`: birleştirme yenilemeyi beklemesin.
  - `mobile/app/(app)/stays/[sid]/index.tsx`: "Yeni çıkış tarihi" `DateField` işlem sürerken kapalı.
- Test: `booking-new.test.tsx`, `guest-detail.test.tsx`, `stay-detail.test.tsx`

**Interfaces:**
- Produces:
  - **Kayıt öncesi arama (yeni rezervasyon):**
    - Telefon araması beklenirken `waiting` durumu Kaydet ve "Opsiyonlu kaydet" düğmelerinde `loading` ve `disabled` olarak görünür.
    - Ekran bu sırada kapanırsa (unmount) `save.mutate` çağrılmaz.
    - `sending` kilidi her yolda bırakılır.
  - **Misafir birleştirme:** `onSuccess` içinde `invalidateStays(...)` beklenmez (`void`); `onDone()` hemen çalışır.
  - **Detay:** "Uzat" altındaki `DateField` `disabled={busy}` alır.

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
test('save shows loading while the phone lookup is pending')      // ertelenmiş lookup → Kaydet busy/disabled; çözülünce POST
test('leaving the form while the lookup is pending sends nothing') // ertelenmiş lookup, Kaydet, unmount, lookup çözülür → booking POST yok
test('merge returns to view without waiting for refreshes')      // asılı kalan bir refetch varken onDone/görünüm modu hemen
test('new checkout picker is disabled while a write is pending')
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `fix(mobile): lookup wait state, unmount guard, merge and extend busy states`

---

### Task 6: Canlıya çıkış rehberi ve duman testi betiği

**Files:**
- Create: `docs/canliya-cikis.md` (Türkçe, adım adım), `scripts/smoke.sh`
- Modify: `README.md` (rehbere bağlantı; "Canlı ortam" kısa bölümü), `.gitignore` (gerekirse)

**Interfaces:**
- Consumes: Task 1–4'ün değişken adları, yolları ve komutları. Rehber bunları birebir kullanır.
- Produces:
  - **`scripts/smoke.sh <BASE_URL>`:** `set -euo pipefail`, `curl` ile:
    1. `GET /actuator/health` → 200 ve `"UP"`.
    2. `GET /api/config` → 200 ve `minSupportedVersion` içerir.
    3. Kimliksiz `GET /api/me` → 401.
    4. `POST /api/auth/dev` → 404 ya da 401, asla 200 (canlıda test girişi yok).
    5. `/v3/api-docs` → 404.

    Hepsi geçerse "OK" yazar ve 0 ile çıkar; biri başarısızsa hangi kontrol olduğunu yazar ve 1 ile çıkar.
  - **`docs/canliya-cikis.md` bölümleri** (her adımda: nerede tıklanır, hangi değer nereye yazılır, nasıl doğrulanır; gizli değerler yer tutucuyla):
    1. Ön koşullar ve maliyet notu (Railway Hobby, EAS ücretsiz).
    2. Railway:
       - Proje.
       - Postgres servisi.
       - `backend` servisi: GitHub bağlantısı, kök dizin `/backend`, watch paths `backend/**`.
       - Değişkenler: `SPRING_PROFILES_ACTIVE=prod`, `JWT_SECRET` (`openssl rand -base64 48` ile üretilir), `GOOGLE_CLIENT_IDS`, `EXPO_ACCESS_TOKEN` isteğe bağlı, `PG*` için `${{Postgres.PGHOST}}` gibi referanslar.
       - Healthcheck yolu `/actuator/health`.
       - Herkese açık alan adı üretme.
       - `scripts/smoke.sh https://<alan>.up.railway.app`.
    3. Yedek:
       - Postgres servisi > Backups sekmesi: günlük ve haftalık zamanlama (aylık değil; neden: 30 gün kuralı).
       - "Back up now" ile ilk yedeğin görülmesi.
       - **Uyarı kutusu:** Postgres servisi ya da diski silinirse bütün yedekler de silinir; asla silme.
    4. Geri yükleme denemesi (zorunlu, bir kez, baba kullanmadan önce; APK adımından sonra yapılır):
       - "Deneme" pansiyonunda kayıt A.
       - Back up now.
       - Kayıt B.
       - Backups > Restore → staged değişiklik → Deploy.
       - Uygulamada A var, B yok.
       - `scripts/smoke.sh` "OK".
       - Eski diskin birkaç gün sonra silinebileceği.
    5. Expo ve EAS:
       - `npx eas login`, `npx eas init`, `npx eas update:configure`.
       - `eas env:set` ile `EXPO_PUBLIC_API_URL` ve `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (`--environment preview --visibility plaintext`).
    6. Google Cloud:
       - OAuth onay ekranı.
       - Web istemcisi; kimliği hem `GOOGLE_CLIENT_IDS`'e hem `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`'ye yazılır.
       - Android istemcisi, SHA-1 `npx eas credentials -p android`'den.
       - Android istemci kimliği de `GOOGLE_CLIENT_IDS`'e virgülle eklenir.
    7. APK:
       - `npx eas build -p android --profile preview`.
       - İndirme bağlantısı.
       - Babanın telefonuna kurulum (bilinmeyen kaynaklar).
       - İlk giriş, pansiyon kurulumu (README "Babanın pansiyonunu deneme" adımları).
    8. Güncelleme gönderme:
       - `npx eas update --channel preview --environment preview --message "..."`.
       - Telefonda uygulama iki kez açılınca yeni sürüm, Ayarlar > Kişisel'de güncelleme kimliği.
       - Native değişiklikte `version` artırma ve yeni APK.
    9. Sorun giderme:
       - Healthcheck başarısız (loglarda `JWT_SECRET`/`GOOGLE_CLIENT_IDS` mesajı).
       - Google girişi `DEVELOPER_ERROR` (SHA-1 ya da paket adı yanlış).
       - Geri yüklemeden sonra eski diske nasıl dönülür.
       - Railway kredi uyarısı.

- [ ] **Step 1:** `scripts/smoke.sh`'ı yaz.
- [ ] **Step 2:** Yerelde dene: Task 3'teki gibi imajı `prod` profiliyle çalıştır → `scripts/smoke.sh http://localhost:8080` → "OK". Backend'i `dev` profiliyle çalıştır → betik test girişi kontrolünde başarısız olmalı (betiğin gerçekten yakaladığını gösterir).
- [ ] **Step 3:** Rehberi yaz. Her komut ve değişken adı koddakiyle aynı olmalı: Task 1–4 dosyalarından kopyala, uydurma.
- [ ] **Step 4: Commit** `docs: go-live guide and smoke test script`

---

## Canlıya çıkış (kod task'larından sonra, kullanıcıyla birlikte)

Bu bölüm subagent task'ı değildir. Controller, Task 1–6 `main`e birleşip push edildikten sonra kullanıcıyla `docs/canliya-cikis.md`'yi adım adım yürütür. Her adımın sonunda doğrulama yapılır. Hesap açma, kart girme ve şifreler kullanıcıdadır; Claude bunları yapmaz, ekranda ne yapılacağını söyler.

1. Railway hesabı → Postgres → `backend` → değişkenler → alan adı → `scripts/smoke.sh` "OK".
2. Postgres yedekleri: günlük + haftalık açılır, ilk elle yedek görülür.
3. Expo hesabı → `eas init` → `eas update:configure` → ortam değişkenleri. `app.json`/`eas.json` değişikliği commit ve push edilir.
4. Google OAuth istemcileri → `GOOGLE_CLIENT_IDS` Railway'de güncellenir → backend yeniden açılır.
5. APK derlenir → kullanıcının kendi telefonunda Google girişi ve "Deneme" pansiyonu kurulur.
6. Geri yükleme denemesi (karar 8): A var, B yok, smoke "OK".
7. Babanın telefonuna APK kurulur, babanın pansiyonu kurulur.
8. Küçük bir JS değişikliğiyle EAS Update denenir. Ayarlar > Kişisel'de güncelleme kimliği değişir.
9. `ILERLEME.md`: canlı adresi (gizli değer değil), servis adları, yedek zamanlaması, geri yükleme denemesinin tarihi, APK sürümü yazılır.
