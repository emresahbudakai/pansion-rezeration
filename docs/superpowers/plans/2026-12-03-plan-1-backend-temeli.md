# Plan 1: Backend Temeli: Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kullanıcının Google ile (geliştirmede test girişiyle) giriş yapabildiği, pansiyonunu, gruplarını ve odalarını kurabildiği, ayarlarını yönetebildiği ve ekibini davet koduyla çağırabildiği, testlerle doğrulanmış bir Spring Boot API'si.

**Architecture:** `backend/` altında tek bir Spring Boot 4 uygulaması bulunur. Paketler katmana göre değil, özelliğe göre ayrılır (`auth`, `pension`, `room`, `team`, `audit`, `common`). Veritabanı şeması Flyway ile en baştan spec'in bütün veri modelini kapsar, sonraki planlar sadece kullanır. Kimlik doğrulama şöyle çalışır: Sağlayıcının kimlik belgesi Nimbus ile doğrulanır, ardından kendi HMAC imzalı JWT'miz ve veritabanında hash'lenmiş olarak saklanan yenileme token'ı üretilir.

**Tech Stack:** Java 25, Spring Boot 4 (Web MVC, Security + OAuth2 Resource Server, Data JPA, Validation, Flyway), PostgreSQL 18, Maven, JUnit 5, Testcontainers, springdoc-openapi, libphonenumber (Plan 2'de), Docker Compose, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-03-pansiyon-rezervasyon-design.md`

## Plan serisi (Aşama 1)

Bu plan, babanın kullanacağı Aşama 1 sürümünü oluşturan altı plandan ilkidir. Her plan kendi başına çalışan ve test edilebilen bir sonuç verir:

1. **Backend temeli** (bu plan): Repo, şema, giriş, pansiyon kurulumu, odalar, ayarlar, ekip.
2. **Rezervasyon çekirdeği** (backend): Misafirler, çok odalı rezervasyon, çakışma, opsiyon, durumlar, arama, değişiklik kaydı.
3. **Zamanlayıcı ve bildirimler** (backend): Cihaz token'ları, Expo push, dakikalık iş, otomatik `CIKTI`.
4. **Mobil temel**: Expo uygulaması, giriş, API istemcisi, i18n, tema, kurulum sihirbazı, ayarlar, ekip.
5. **Mobil rezervasyon ekranları**: Doluluk (iki görünüm), form, detay, Bugün, misafir arama, Paylaş, bildirim yönlendirme.
6. **Canlıya çıkış**: Ücretsiz sunucu, HTTPS, günlük yedek, babanın telefonuna APK.

## Global Constraints

- Java 25, Spring Boot 4.x (en güncel kararlı sürüm), Maven. PostgreSQL 18 (`postgres:18-alpine`, hem docker-compose'da hem testlerde).
- Kütüphane sürümleri ve Spring Boot 4 import yolları kod yazılmadan önce Context7 ile doğrulanır (CLAUDE.md, Kural 2). Spring Boot 4'te Flyway için `spring-boot-starter-flyway` ile `org.flywaydb:flyway-database-postgresql`, Testcontainers bağlantısı için `spring-boot-testcontainers` gerekir.
- Kök Java paketi: `com.pansiyonapp`. Tablo ve kolon adları İngilizce, küçük harf, `snake_case`.
- Tarihler `date`, zamanlar `timestamptz` (UTC). Para kuruş cinsinden `bigint` ve `char(3)` para birimi.
- Şema ve SQL işlerinde `supabase-postgres-best-practices` skill'i yüklenir: foreign key'lerde index, uygun veri tipleri, kısıtlar.
- Bütün API yolları `/api` ile başlar. Hatalar RFC 7807 `ProblemDetail` biçiminde döner ve makinece okunabilir bir `code` alanı taşır (ör. `ROOM_NAME_TAKEN`).
- Üyesi olunmayan bir pansiyona ait her kaynak **404** döner. 403 dönülmez, çünkü 403 kaynağın var olduğunu sızdırır. Rol yetersizse **403 `INSUFFICIENT_ROLE`** döner.
- Telefon numaraları ve misafir adları loglara yazılmaz.
- `dev` profili dışında test girişi bean'i ve uç noktası **bulunmaz**.
- Her task'ın sonunda `cd backend && ./mvnw verify` yeşil olmalıdır.

## Review Focus

1. **Başka pansiyonun kaynağına erişim:** Kullanıcı kendi pansiyon yolunu kullanıp başka pansiyonun `roomId`/`groupId` değerini gönderirse 404 almalı (Task 7, Task 8 testleri).
2. **Sahte ya da yanlış hedefli Google belgesi:** Süresi dolmuş, başka uygulamanın client ID'sine (audience) verilmiş ya da issuer'ı yanlış belge 401 almalı (Task 4 testleri).
3. **Bozuk numara aralığı:** "110 → 101", "A1 → A9", 100'den fazla oda, var olan odalarla çakışan aralık. Hiçbir oda oluşmamalı, net bir hata kodu dönmeli (Task 8 testleri).
4. **Davet kodu kötüye kullanımı:** Süresi dolmuş, kullanılmış, büyük/küçük harf farklı yazılmış, tahminle denenen kodlar (Task 10 testleri).
5. **Canlıda test girişi:** `dev` profili kapalıyken `/api/auth/dev` 404 olmalı (Task 5 testi).

---

### Task 1: Repo ve backend iskeleti

**Files:**
- Create: `.gitignore`, `docker-compose.yml`, `.github/workflows/backend.yml`
- Create: `backend/pom.xml`, `backend/mvnw` (+ `.mvn/`), `backend/src/main/java/com/pansiyonapp/PansiyonApplication.java`
- Create: `backend/src/main/resources/application.yml`, `application-dev.yml`
- Create: `backend/src/test/java/com/pansiyonapp/IntegrationTest.java`, `ApplicationStartsTest.java`

**Interfaces:**
- Produces: `abstract class IntegrationTest`. `@SpringBootTest` + `@AutoConfigureMockMvc` + Testcontainers `postgres:18-alpine` + `@ServiceConnection` ile tanımlanır, container tek ve paylaşımlıdır (static). Alt sınıflara `protected MockMvc mvc` verir. Bütün entegrasyon testleri bundan türer.

- [ ] **Step 1:** Proje kökünde `git init` çalıştır. `.gitignore` dosyası şunları dışlar: `target/`, `node_modules/`, `.env*`, `.idea/`, `*.iml`, `.superpowers/`.
- [ ] **Step 2:** `backend/pom.xml` oluştur. İçerik: Spring Boot 4 parent, `java.version=25`, şu starter'lar: `webmvc`, `security`, `oauth2-resource-server`, `data-jpa`, `validation`, `flyway` + `flyway-database-postgresql`, `postgresql` (runtime), `springdoc-openapi-starter-webmvc-ui` (Boot 4 uyumlu sürüm). Test bağımlılıkları: Boot 4'ün test starter'ları, `spring-boot-testcontainers`, Testcontainers PostgreSQL modülü. Sürümleri Context7 ile doğrula. Maven Wrapper ekle.
- [ ] **Step 3:** `docker-compose.yml` oluştur: `postgres:18-alpine`, veritabanı/kullanıcı/şifre `pansiyon`/`pansiyon`/`pansiyon` (sadece yerel geliştirme için), port `5432`, adlandırılmış volume.
- [ ] **Step 4:** `application.yml` oluştur: `spring.jpa.hibernate.ddl-auto=validate`, `spring.jpa.open-in-view=false`, `app.jwt.secret=${JWT_SECRET}`, `app.min-supported-version=1.0.0`. `application-dev.yml`: yerel datasource, `app.jwt.secret` için sabit bir geliştirme değeri (en az 32 bayt).
- [ ] **Step 5: Başarısız testi yaz**

```java
class ApplicationStartsTest extends IntegrationTest {
    @Test void contextLoadsAndFlywayRan(@Autowired DataSource ds) throws Exception {
        try (var c = ds.getConnection(); var rs = c.createStatement()
                .executeQuery("select count(*) from flyway_schema_history")) {
            rs.next();
            assertThat(rs.getInt(1)).isGreaterThanOrEqualTo(1);
        }
    }
}
```

- [ ] **Step 6:** `./mvnw verify` çalıştır. Beklenen: FAIL, çünkü henüz bir migration yok. Flyway geçmiş tablosu boş kalır ya da oluşmaz.
- [ ] **Step 7:** `backend/src/main/resources/db/migration/V1__init.sql` dosyasını geçici olarak boş bir yorumla oluştur. Task 2 bu dosyayı dolduracak.
- [ ] **Step 8:** `./mvnw verify` çalıştır. Beklenen: PASS.
- [ ] **Step 9:** `.github/workflows/backend.yml` oluştur: `push`/`pull_request` olaylarında `backend/**` yolu için çalışır, `ubuntu-latest`, Temurin 25 kurar, `cd backend && ./mvnw -B verify` çalıştırır (Testcontainers Docker'ı runner'da hazır bulur).
- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "chore: repo and Spring Boot backend skeleton"
```

---

### Task 2: Veritabanı şeması (spec 6.4'ün tamamı)

**Files:**
- Modify: `backend/src/main/resources/db/migration/V1__init.sql`
- Test: `backend/src/test/java/com/pansiyonapp/schema/SchemaConstraintsTest.java`

**Interfaces:**
- Produces: Tablolar `app_user`, `auth_identity`, `refresh_token`, `pension`, `membership`, `invite_code`, `invite_attempt`, `room_group`, `room`, `guest`, `booking`, `stay`, `audit_log`, `device_token`, `notification_log`. Bütün id'ler `uuid` (`gen_random_uuid()`).
  - Enum'lar `text` + `check` kısıtıyla tutulur:
    - `membership.role ∈ (OWNER, EDITOR, VIEWER)`
    - `stay.status ∈ (OPTION, CONFIRMED, CHECKED_IN, CHECKED_OUT, CANCELLED)`
    - `stay.cancel_reason ∈ (CANCELLED, NO_SHOW, OPTION_RELEASED, OPTION_OVERRIDDEN)`
    - `auth_identity.provider ∈ (GOOGLE, APPLE, DEV)`
  - Koddaki karşılıkları spec'teki Türkçe adlarla eşleşir: OWNER=SAHIP, EDITOR=DUZENLEYEN, VIEWER=GORUNTULEYEN, OPTION=OPSIYONLU, CONFIRMED=BEKLENIYOR, CHECKED_IN=GELDI, CHECKED_OUT=CIKTI, CANCELLED=IPTAL. Arayüz metinleri Türkçe kalır.

Spec 6.4'teki kolonlara ek olarak:
- Her tabloya `created_at timestamptz not null default now()`.
- `app_user`: `deleted_at`, `purge_after`.
- `pension`: `deleted_at`, `purge_after`, `default_currency char(3) not null default 'TRY'`, `morning_time time not null default '08:00'`, `evening_time time not null default '21:00'`, `deposit_tracking boolean not null default false`.
- `membership`: `notifications_enabled boolean not null`.
- `refresh_token`: `user_id`, `token_hash text unique`, `expires_at`, `revoked_at`.
- `invite_attempt`: `user_id`, `attempted_at`, `success boolean`.
- `stay` kolonları (Plan 2 ve 3 bu adları kullanır): `id`, `pension_id`, `booking_id`, `room_id`, `check_in date`, `check_out date`, `guest_count int`, `status text`, `cancel_reason text`, `option_expires_at timestamptz` (`status='OPTION'` iken zorunlu, `check` kısıtı ile), `payment_received boolean not null default false`, `deposit_received boolean not null default false`, `deposit_amount_minor bigint`, `currency char(3)`, `updated_at`, `updated_by`.
- `guest` kolonları: `id`, `pension_id`, `name`, `phone_e164`, `note`, `anonymized_at`.
- `booking` kolonları: `id`, `pension_id`, `contact_guest_id`, `created_by`.
- `room_group`: `is_default boolean`. Bir pansiyonda en fazla bir varsayılan grup olur (partial unique index).
- `room`: `archived_at`. `(pension_id, lower(name))` benzersiz index'i.
- `guest`: `(pension_id, phone_e164)` benzersiz.
- `notification_log`: `(pension_id, kind, ref_key)` benzersiz.
- `audit_log.changes jsonb`.
- Foreign key kolonlarının hepsine index.

- [ ] **Step 1: Başarısız testleri yaz.** JDBC ile doğrudan insert yapılır. Ortak test verisi için bir yardımcı yaz: `insertPension()`, `insertRoom(pensionId, name)`, `insertGuest(...)`, `insertBooking(...)`.

```java
@Test void overlappingStaysInSameRoomRejected()      // 5–8 ve 7–9 Aralık → 23P01 (exclusion_violation)
@Test void checkoutDayCanBeNextCheckinDay()          // 5–8 ve 8–10 Aralık → ikisi de kaydedilir
@Test void cancelledStayDoesNotBlock()               // 5–8 CANCELLED + 5–8 CONFIRMED → kaydedilir
@Test void expiredOptionStillBlocks()                // option_expires_at geçmişte, OPTION 5–8 + CONFIRMED 6–7 → 23P01
@Test void differentRoomsSameDatesAllowed()
@Test void checkoutMustBeAfterCheckin()              // 8–8 → 23514 (check_violation)
@Test void optionRequiresExpiry()                    // OPTION + option_expires_at null → 23514
@Test void roomNameUniquePerPensionCaseInsensitive() // "A3" ve "a3" → 23505
@Test void guestPhoneUniquePerPension()              // aynı pansiyon aynı numara → 23505; farklı pansiyon → kaydedilir
```

- [ ] **Step 2:** `./mvnw verify -Dtest=SchemaConstraintsTest` çalıştır. Beklenen: FAIL (tablolar yok).
- [ ] **Step 3:** `V1__init.sql` dosyasını yaz. Önce `create extension if not exists btree_gist;`, ardından tablolar. Exclusion constraint:

```sql
alter table stay add constraint stay_no_overlap
  exclude using gist (room_id with =, daterange(check_in, check_out, '[)') with &&)
  where (status <> 'CANCELLED');
```

- [ ] **Step 4:** `./mvnw verify` çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(db): initial schema with overlap constraint`

---

### Task 3: Kendi JWT'miz ve yenileme token'ları

**Files:**
- Create: `backend/src/main/java/com/pansiyonapp/auth/TokenService.java`, `auth/RefreshToken.java` (entity), `auth/RefreshTokenRepository.java`, `common/SecurityConfig.java`, `common/ApiErrors.java`, `common/ApiException.java`
- Test: `backend/src/test/java/com/pansiyonapp/auth/TokenServiceTest.java`, `auth/SecuredEndpointTest.java`

**Interfaces:**
- Produces:
  - `record TokenPair(String accessToken, String refreshToken, Instant accessExpiresAt)`
  - `TokenService.issue(UUID userId): TokenPair`: Erişim JWT'si HS256, `sub=userId`, ömrü 15 dakika. Yenileme token'ı 32 bayt rastgele değer, base64url, veritabanına SHA-256 hash'i yazılır, ömrü 60 gün.
  - `TokenService.refresh(String refreshToken): TokenPair`: Rotasyon yapar: eski token iptal edilir, yenisi verilir. İptal edilmiş bir token tekrar kullanılırsa o kullanıcının bütün yenileme token'ları iptal edilir ve `ApiException(401, "REFRESH_REUSED")` atılır. Bilinmeyen ya da süresi dolmuş token için `ApiException(401, "REFRESH_INVALID")`.
  - `TokenService.revokeAll(UUID userId): void`
  - `class ApiException extends RuntimeException { int status; String code; }`. `ApiErrors` (`@RestControllerAdvice`) bunu `ProblemDetail` biçimine çevirir, `properties.code` alanını ekler. Bean Validation hataları `code=VALIDATION_FAILED` olarak döner.
  - `CurrentUser.id(): UUID`: SecurityContext'teki JWT'nin `sub` değerini okuyan statik yardımcı. `common/CurrentUser.java` dosyasında bulunur.
  - Güvenlik kuralları: `/api/auth/**`, `/api/config`, `/v3/api-docs/**`, `/swagger-ui/**` herkese açık. Diğer `/api/**` yolları kimlik doğrulama ister. Oturum durumu tutulmaz (stateless), CSRF kapalıdır. JWT doğrulaması Resource Server + `NimbusJwtDecoder.withSecretKey` ile yapılır.

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void issuedAccessTokenIsAccepted()   // test sınıfındaki @TestConfiguration ile tanımlı GET /api/test/whoami → 200, gövde == userId
@Test void missingTokenGives401()                            // GET /api/test/whoami → 401
@Test void refreshRotates()                                  // refresh(r1) → r2; refresh(r1) tekrar → 401 REFRESH_REUSED; sonra refresh(r2) → 401 (hepsi iptal)
@Test void expiredRefreshRejected()                          // expires_at geçmiş → 401 REFRESH_INVALID
@Test void refreshTokenStoredHashed()                        // DB'deki token_hash != düz token
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Yukarıdaki imzaları uygula. Saat bağımlılığı için bir `Clock` bean'i kullan, testlerde sabit saatle değiştirilebilsin.
- [ ] **Step 4:** Testleri çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(auth): access JWT and rotating refresh tokens`

---

### Task 4: Google ile giriş

**Files:**
- Create: `auth/ExternalIdentityVerifier.java`, `auth/GoogleIdentityVerifier.java`, `auth/AuthService.java`, `auth/AuthController.java`, `user/AppUser.java`, `user/AppUserRepository.java`, `auth/AuthIdentity.java`, `auth/AuthIdentityRepository.java`
- Test: `auth/GoogleIdentityVerifierTest.java`, `auth/AuthControllerTest.java`

**Interfaces:**
- Consumes: `TokenService.issue/refresh/revokeAll`
- Produces:
  - `record VerifiedIdentity(Provider provider, String subject, String email, String name)`
  - `interface ExternalIdentityVerifier { Provider provider(); VerifiedIdentity verify(String idToken); }`. Geçersiz belgede `ApiException(401, "ID_TOKEN_INVALID")` atar.
  - `GoogleIdentityVerifier`: JWKS adresi `https://www.googleapis.com/oauth2/v3/certs`. Issuer `accounts.google.com` ya da `https://accounts.google.com` olmalı. Audience `app.google.client-ids` listesinden biri olmalı (Android, iOS ve web client ID'leri). `exp` kontrol edilir.
  - `AuthService.login(Provider, String idToken): TokenPair`: `auth_identity` kaydını `(provider, subject)` ile bulur. Yoksa `app_user` ve `auth_identity` oluşturur. Kullanıcının `deleted_at` değeri doluysa `ApiException(409, "ACCOUNT_PENDING_DELETION")` atar (geri yükleme Aşama 2'de yapılacak).
  - HTTP:
    - `POST /api/auth/google {idToken}` → `200 {accessToken, refreshToken, accessExpiresAt}`
    - `POST /api/auth/refresh {refreshToken}` → `200 TokenPair`
    - `POST /api/auth/logout` (kimlik gerekir) → `204`, `revokeAll` çağrılır.

- [ ] **Step 1: Başarısız testleri yaz.** Verifier testi kendi ürettiği RSA anahtarıyla imzalanmış belgeler kullanır. Decoder'a test JWKS'i verilir: `GoogleIdentityVerifier` bir `JwtDecoder` alacak şekilde kurulur, üretimde JWKS adresinden oluşturulur.

```java
@Test void validTokenReturnsIdentity()     // sub, email, name doğru döner
@Test void wrongAudienceRejected()         // aud = "baska-uygulama" → ID_TOKEN_INVALID
@Test void wrongIssuerRejected()
@Test void expiredRejected()
// AuthControllerTest (verifier @MockitoBean ile sahtelenir)
@Test void firstLoginCreatesUser()         // app_user 1 satır, auth_identity 1 satır
@Test void secondLoginSameSubjectReusesUser()
@Test void logoutRevokesRefreshTokens()    // logout sonrası refresh → 401
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula. `app.google.client-ids` değeri ortam değişkeninden virgülle ayrılmış liste olarak okunur.
- [ ] **Step 4:** Testleri çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(auth): Google sign-in`

---

### Task 5: Geliştirme ortamına özel test girişi

**Files:**
- Create: `auth/DevLoginController.java` (`@Profile("dev")`)
- Test: `auth/DevLoginEnabledTest.java` (`@ActiveProfiles("dev")`), `auth/DevLoginDisabledTest.java`

**Interfaces:**
- Consumes: `AuthService`
- Produces: `POST /api/auth/dev {email, name}` → `200 TokenPair`. Kullanıcıyı `provider=DEV`, `subject=email` ile bulur ya da oluşturur. `AuthService` içine `loginDev(String email, String name): TokenPair` metodu eklenir. Bu metodu sadece `DevLoginController` çağırır.

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void devProfileLoginWorks()          // dev profili açık: 200, accessToken dolu
@Test void withoutDevProfileEndpointIs404() // varsayılan profil: POST /api/auth/dev → 404
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** Testleri çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(auth): dev-only test login`

---

### Task 6: Ben ve pansiyon oluşturma

**Files:**
- Create: `user/MeController.java`, `pension/Pension.java`, `pension/PensionRepository.java`, `pension/PensionService.java`, `pension/PensionController.java`, `team/Membership.java`, `team/MembershipRepository.java`, `team/Role.java`, `common/ConfigController.java`
- Test: `pension/CreatePensionTest.java`, `user/MeTest.java`, `common/ConfigTest.java`

**Interfaces:**
- Consumes: `CurrentUser.id()`
- Produces:
  - `enum Role { OWNER, EDITOR, VIEWER; boolean atLeast(Role r) }`. Sıralama: OWNER > EDITOR > VIEWER.
  - `PensionService.create(UUID userId, CreatePensionRequest r): PensionDto`
    - `CreatePensionRequest {name (1–80 karakter), countryCode (ISO 3166-1 alpha-2), timezone (IANA)}`
    - Mobil uygulama `timezone` değerini cihazdan gönderir. Sunucu `ZoneId.of` ile doğrular, geçersizse `400 INVALID_TIMEZONE` döner.
    - Oluşturan kullanıcı `OWNER` olur, `notifications_enabled=true`.
    - Pansiyonun varsayılan grubu (`is_default=true`, adı boş) aynı işlemde oluşturulur.
  - `PensionDto {id, name, countryCode, timezone, locationUrl, morningTime "HH:mm", eveningTime "HH:mm", depositTracking, myRole}`
  - HTTP:
    - `POST /api/pensions` → `201 PensionDto`
    - `GET /api/me` → `{id, name, email, memberships: [{pensionId, pensionName, role, notificationsEnabled}]}`
    - `GET /api/config` → `{minSupportedVersion}`

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void createPensionMakesCallerOwner()       // me.memberships[0].role == "OWNER", notificationsEnabled true
@Test void defaultsApplied()                     // morningTime "08:00", eveningTime "21:00", depositTracking false
@Test void invalidTimezoneRejected()             // "Mars/Olympus" → 400 INVALID_TIMEZONE
@Test void blankNameRejected()                   // 400 VALIDATION_FAILED
@Test void defaultGroupCreated()                 // room_group: is_default=true, 1 satır
@Test void configIsPublic()                      // tokensız GET /api/config → 200, minSupportedVersion "1.0.0"
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** Testleri çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(pension): create pension, me, public config`

---

### Task 7: Pansiyon erişim kontrolü ve değişiklik kaydı altyapısı

**Files:**
- Create: `team/PensionAccess.java`, `audit/AuditLog.java`, `audit/AuditLogRepository.java`, `audit/AuditLogger.java`
- Test: `team/PensionAccessTest.java`, `audit/AuditLoggerTest.java`

**Interfaces:**
- Produces:
  - `PensionAccess.require(UUID pensionId, Role minimum): Membership`: Üyelik yoksa ya da pansiyon silinmek üzereyse `ApiException(404, "NOT_FOUND")`, rol yetersizse `ApiException(403, "INSUFFICIENT_ROLE")` atar. Pansiyona bağlı her servis metodu ilk iş olarak bunu çağırır.
  - `PensionAccess.requireOwned(UUID pensionId, UUID entityPensionId)`: Path'teki pansiyon ile kaydın pansiyonu farklıysa 404 atar. Bu kontrol, servislerin bir id ile kayıt bulduktan sonra yaptığı ikinci kontroldür.
  - `AuditLogger.record(UUID pensionId, UUID userId, String entityType, UUID entityId, String action, Map<String, Object> changes): void`: Aynı işlemde (transaction) yazar. `changes` sadece alan adı → `{from, to}` içerir. Kişisel veri değerleri yazılmaz: `entityType` `guest` ise ya da alan adı `name`/`phone` ise `from`/`to` yerine `"<redacted>"` yazılır.

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void nonMemberGets404()
@Test void viewerCannotDoEditorThings()   // require(p, EDITOR) as VIEWER → 403 INSUFFICIENT_ROLE
@Test void ownerPassesAnyMinimum()
@Test void auditRedactsGuestFields()      // record("guest", ..., {name: {from:"Ali", to:"Veli"}}) → changes.name.from == "<redacted>"
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** Testleri çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(team): pension access checks and audit logger`

---

### Task 8: Gruplar ve odalar (kurulum ve yönetim)

**Files:**
- Create: `room/RoomGroup.java`, `room/RoomGroupRepository.java`, `room/Room.java`, `room/RoomRepository.java`, `room/RoomService.java`, `room/RoomController.java`
- Test: `room/CreateGroupWithRangeTest.java`, `room/RoomManagementTest.java`

**Interfaces:**
- Consumes: `PensionAccess.require/requireOwned`, `AuditLogger.record`
- Produces (hepsi `OWNER` ister, `GET` istekleri `VIEWER` ile yapılabilir):
  - `POST /api/pensions/{pid}/groups`
    - İstek: `{name (1–40), rangeStart: int, rangeEnd: int, defaultBeds: int (1–50), bedOverrides: {"103": 3, "211": 5}}`
    - Yanıt: `201 {group, rooms[]}`
    - Kurallar:
      - `rangeStart ≤ rangeEnd`, aksi halde `400 INVALID_RANGE`.
      - `rangeEnd - rangeStart + 1 ≤ 100`, aksi halde `400 RANGE_TOO_LARGE`.
      - Aralıktaki bir ad (büyük/küçük harf duyarsız) pansiyonda zaten varsa `409 ROOM_NAME_TAKEN`. Yanıt `properties.names` alanında çakışan adları listeler.
      - `bedOverrides` içindeki bir anahtar aralıkta değilse `400 OVERRIDE_OUT_OF_RANGE`.
      - Bir hata olursa hiçbir oda oluşmaz.
      - Odaların sırası (`sort_order`) aralık sırasıdır.
  - `POST /api/pensions/{pid}/rooms {name (1–40), beds, groupId?}` → `201 RoomDto`. `groupId` yoksa varsayılan gruba eklenir.
  - `GET /api/pensions/{pid}/structure` → `{groups: [{id, name, isDefault, sortOrder, rooms: [RoomDto]}]}`. Arşivlenmiş odalar listede yer almaz.
  - `PATCH /api/pensions/{pid}/groups/{gid} {name?, sortOrder?}`
  - `PATCH /api/pensions/{pid}/rooms/{rid}?confirm=false {name?, beds?, groupId?, sortOrder?}`
    - `beds`, odanın bugünden sonraki (pansiyon saat diliminde, `check_out > bugün`, `status <> CANCELLED`) bir kalışındaki `guest_count` değerinden küçükse ve `confirm=false` ise `409 BEDS_BELOW_GUEST_COUNT` döner. Yanıt `properties.stays` alanında `[{stayId, checkIn, guestCount}]` içerir. `confirm=true` ile değişiklik kaydedilir.
  - `POST /api/pensions/{pid}/rooms/{rid}/archive`: Odanın bugünden sonraki iptal edilmemiş bir kalışı varsa `409 ROOM_HAS_FUTURE_STAYS` döner, `properties.stays` alanında bu kalışlar listelenir.
  - `RoomDto {id, name, beds, groupId, sortOrder}`
  - Her değişiklik `AuditLogger` ile kaydedilir.

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void rangeCreatesTenRoomsWithOverrides()   // 101–110, default 2, {103:3,106:3,110:3} → 10 oda, 103.beds==3, 104.beds==2
@Test void babaPansiyonuKurulumu()              // 101–110 ve 201–211 (211:5) → toplam 21 oda; 211.beds==5
@Test void reversedRangeRejected()              // 110 → 101 → 400 INVALID_RANGE, oda sayısı 0
@Test void tooLargeRangeRejected()              // 1 → 101 → 400 RANGE_TOO_LARGE
@Test void overlappingExistingNamesRejected()   // önce 101–110, sonra 105–115 → 409 ROOM_NAME_TAKEN, names == [105..110], yeni oda yok
@Test void overrideOutsideRangeRejected()       // {"999": 3} → 400 OVERRIDE_OUT_OF_RANGE
@Test void singleRoomGoesToDefaultGroup()       // "Bahçe evi" → groupId == default grup
@Test void editorCannotCreateRooms()            // 403
@Test void otherPensionsRoomIs404()             // A pansiyonunun sahibi, B'nin rid'ini kendi pid'iyle PATCH eder → 404
@Test void bedReductionBelowFutureStayWarns()   // gelecekte 3 kişilik kalış var, beds 3→2 → 409 BEDS_BELOW_GUEST_COUNT; confirm=true → 200
@Test void archiveBlockedByFutureStay()         // 409 ROOM_HAS_FUTURE_STAYS; geçmiş kalış varsa arşivlenir
@Test void archivedRoomHiddenFromStructure()
```

Kalış kurulumu için Plan 2'nin servisleri henüz olmadığından testler `stay` tablosuna JDBC ile doğrudan satır ekler (Task 2'deki yardımcılar).

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula. Grup ve oda oluşturma `@Transactional` olmalı. "Bugün" değeri `LocalDate.now(clock.withZone(pension.timezone))` ile hesaplanır.
- [ ] **Step 4:** Testleri çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(room): groups, range setup, room management rules`

---

### Task 9: Pansiyon ayarları ve kişisel bildirim ayarı

**Files:**
- Modify: `pension/PensionService.java`, `pension/PensionController.java`
- Create: `team/MyMembershipController.java`
- Test: `pension/PensionSettingsTest.java`

**Interfaces:**
- Consumes: `PensionAccess.require`, `AuditLogger.record`
- Produces:
  - `GET /api/pensions/{pid}` → `PensionDto` (VIEWER yeterli)
  - `PATCH /api/pensions/{pid} {name?, countryCode?, timezone?, locationUrl?, morningTime?, eveningTime?, depositTracking?}` → `PensionDto` (OWNER)
    - `locationUrl` boş olabilir. Doluysa `https://` ile başlamalı, en fazla 500 karakter olmalı, aksi halde `400 INVALID_URL`.
    - Saatler `HH:mm` biçiminde, aksi halde `400 VALIDATION_FAILED`.
  - `PATCH /api/pensions/{pid}/me {notificationsEnabled: boolean}` → `204` (her rol)

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void ownerUpdatesTimesAndDeposit()       // morningTime "07:30", depositTracking true → GET ile aynısı
@Test void editorCannotChangeSettings()        // 403
@Test void httpLocationUrlRejected()           // "http://..." → 400 INVALID_URL
@Test void emptyLocationUrlClears()            // "" → locationUrl null
@Test void viewerCanToggleOwnNotifications()   // 204, me.memberships[].notificationsEnabled false
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** Testleri çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(pension): settings and personal notification toggle`

---

### Task 10: Ekip ve davet kodları

**Files:**
- Create: `team/InviteCode.java`, `team/InviteCodeRepository.java`, `team/InviteAttemptRepository.java`, `team/TeamService.java`, `team/TeamController.java`, `team/InviteCodeGenerator.java`
- Test: `team/InviteFlowTest.java`, `team/TeamManagementTest.java`, `team/InviteCodeGeneratorTest.java`

**Interfaces:**
- Consumes: `PensionAccess.require`, `AuditLogger.record`, `Clock`
- Produces:
  - `InviteCodeGenerator.next(): String`: 6 karakter, alfabesi `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (O, 0, I, 1 yok). `SecureRandom` kullanır.
  - `POST /api/pensions/{pid}/invites {role: EDITOR|VIEWER}` → `201 {code, role, expiresAt}` (OWNER). Ömrü 48 saat. `role=OWNER` gönderilirse `400 INVALID_ROLE`.
  - `POST /api/invites/accept {code}` → `200 {pensionId, pensionName, role}`
    - Kod büyük harfe çevrilir, boşluklar atılır.
    - Bilinmeyen, süresi dolmuş ya da kullanılmış kod için `400 INVITE_INVALID` döner. Üç durum ayırt edilmez.
    - Kullanıcı zaten üyeyse `409 ALREADY_MEMBER`.
    - Başarılı katılımda `notifications_enabled` şöyle ayarlanır: EDITOR için true, VIEWER için false. Kod kullanılmış olarak işaretlenir.
    - Kullanıcı son 1 saatte 10 başarısız deneme yaptıysa `429 TOO_MANY_ATTEMPTS` döner. Her deneme `invite_attempt` tablosuna yazılır.
  - `GET /api/pensions/{pid}/members` → `[{userId, name, role, notificationsEnabled}]` (VIEWER)
  - `PATCH /api/pensions/{pid}/members/{uid} {role: EDITOR|VIEWER}` (OWNER). Sahibin rolü değiştirilmek istenirse `400 CANNOT_CHANGE_OWNER`.
  - `DELETE /api/pensions/{pid}/members/{uid}` (OWNER; sahibe uygulanırsa `400 CANNOT_REMOVE_OWNER`)
  - `DELETE /api/pensions/{pid}/members/me`: Üye ayrılır. Sahip için `400 OWNER_CANNOT_LEAVE`.

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void codeAlphabetHasNoLookalikes()     // 1000 kod üret; hiçbirinde O,0,I,1 yok, hepsi 6 karakter
@Test void editorInviteFlow()                // sahip EDITOR kodu üretir; başka kullanıcı " ab3 k9z " biçiminde girer → üye, role EDITOR, notifications true
@Test void viewerDefaultsNotificationsOff()
@Test void codeIsSingleUse()                 // ikinci kullanıcı aynı kod → 400 INVITE_INVALID
@Test void expiredCodeRejected()             // Clock 49 saat ileri → 400 INVITE_INVALID
@Test void bruteForceLimited()               // 10 yanlış deneme sonra 11. → 429 TOO_MANY_ATTEMPTS (doğru kod olsa bile)
@Test void ownerInviteRoleRejected()         // 400 INVALID_ROLE
@Test void ownerCannotLeaveOrBeRemoved()
@Test void removedMemberLosesAccess()        // DELETE member → o kullanıcı GET /api/pensions/{pid} → 404
@Test void editorCannotInvite()              // 403
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** Testleri çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(team): invite codes and member management`

---

### Task 11: OpenAPI sözleşmesi ve yerel çalıştırma

**Files:**
- Create: `backend/src/test/java/com/pansiyonapp/OpenApiContractTest.java`, `README.md` (kök)
- Modify: `common/SecurityConfig.java` (gerekirse), controller'lara `@Operation`/`@Tag` ekle (sadece okunabilirlik için)

**Interfaces:**
- Produces: `GET /v3/api-docs` geçerli bir OpenAPI 3 belgesi döner. Plan 4'te mobil istemci bu belgeden üretilecek. Test, belgeyi `backend/openapi.json` dosyasına yazar. Dosya repoya eklenir, böylece sözleşmedeki değişiklikler diff'te görünür.

- [ ] **Step 1: Başarısız testi yaz**

```java
@Test void openApiContainsCoreOperations()
// GET /v3/api-docs → 200; paths içinde "/api/auth/google", "/api/pensions", "/api/pensions/{pid}/groups",
// "/api/invites/accept" var; components.securitySchemes "bearerAuth" tanımlı; belge backend/openapi.json'a yazılır
```

- [ ] **Step 2:** Testi çalıştır. Beklenen: FAIL (bearerAuth şeması tanımlı değil).
- [ ] **Step 3:** springdoc için `bearerAuth` (HTTP bearer, JWT) güvenlik şemasını tanımla.
- [ ] **Step 4:** Testi çalıştır. Beklenen: PASS, `backend/openapi.json` oluşur.
- [ ] **Step 5:** `README.md` dosyasını yaz. İçerik: `docker compose up -d`, `cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev`, Swagger adresi `http://localhost:8080/swagger-ui.html`, test girişi örneği (`curl`).
- [ ] **Step 6:** Elle doğrula: Uygulamayı dev profiliyle başlat. Şu sırayla istek at: `POST /api/auth/dev` → `POST /api/pensions` → `POST .../groups` (101–110) → `GET .../structure`. Beklenen: 10 oda listelenir.
- [ ] **Step 7: Commit** `feat(api): OpenAPI contract and local run docs`
