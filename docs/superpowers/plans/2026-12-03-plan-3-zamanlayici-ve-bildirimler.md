# Plan 3: Zamanlayıcı ve Bildirimler: Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Her dakika çalışan, `GELDI` kalışları çıkış gününde kendiliğinden `CIKTI` yapan, sabah, akşam, ücret alınmadı ve opsiyon doldu bildirimlerini Expo push servisiyle tekrarsız gönderen, cihaz token'larını kaydeden ve geçersizleri temizleyen, testlerle doğrulanmış backend. Plan 2'den kalan "tarih değişince durum" düzeltmeleri de bu planda yapılır.

**Architecture:** Yeni bir `notification` paketi: cihaz kaydı, Expo istemcisi (`PushSender` arayüzünün arkasında), bildirim içeriği ve tekrar engeli. Zamanlayıcı tek bir giriş noktasıdır: `MinuteJob.tick()`. Spring `@Scheduled` her dakika onu çağırır, testler doğrudan çağırır. Her adım (otomatik çıkış, günlük bildirimler, opsiyon bildirimleri, makbuz kontrolü) ve her pansiyon ayrı işlemde (transaction) çalışır; biri hata verirse diğerleri devam eder. Tekrar engeli `notification_log` tablosundaki benzersizlik kuralıdır: önce kayıt "talep edilir" (insert), başarılıysa gönderilir. HTTP çağrıları veritabanı işleminin dışında yapılır.

**Tech Stack:** Java 25, Spring Boot 4.2.0 (`@Scheduled`, `RestClient`, `MessageSource`), PostgreSQL 18, Flyway, JdbcTemplate, JUnit 5, Testcontainers, `MockRestServiceServer`. Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-03-pansiyon-rezervasyon-design.md` (özellikle 5.4, 5.8, 5.9, 6.3, 6.4). Önceki planlar: `docs/superpowers/plans/2026-12-03-plan-1-backend-temeli.md`, `docs/superpowers/plans/2026-12-03-plan-2-rezervasyon-cekirdegi.md`.

## Global Constraints

- Plan 1 ve Plan 2'nin Global Constraints bölümleri aynen geçerlidir (`/api` önekli yollar, `ProblemDetail` + `code`, başka pansiyonun kaynağı 404, 403 `INSUFFICIENT_ROLE`, durum adları `OPTION/CONFIRMED/CHECKED_IN/CHECKED_OUT/CANCELLED`, "bugün" `PensionTime.today`, yarı açık tarih aralığı, saat testlerde sadece ileri kurulur, her task sonunda `cd backend && ./mvnw verify` yeşil).
- Spring ve Expo API'leri Context7 ile doğrulanır (CLAUDE.md, Kural 2). Şema işinde `supabase-postgres-best-practices` skill'i yüklenir.
- Expo push: `POST https://exp.host/--/api/v2/push/send`, bir istekte en fazla **100** mesaj. Makbuz: `POST https://exp.host/--/api/v2/push/getReceipts` gövde `{"ids":[...]}`. Bilet ya da makbuzda `details.error == "DeviceNotRegistered"` olan token silinir.
- Bildirim metinleri `backend/src/main/resources/i18n/notifications.properties` dosyasından gelir (`MessageSource`, yerel `tr`). Koda Türkçe metin gömülmez.
- Bildirim içeriğinde misafir adı olabilir (spec 5.9). **Loglarda olamaz:** log satırları sadece pansiyon id'si, bildirim türü ve mesaj sayısını yazar. Push token'ları da loglanmaz.
- Expo erişim anahtarı (`app.expo.access-token`) isteğe bağlıdır, ortam değişkeninden gelir (`EXPO_ACCESS_TOKEN`), boşsa `Authorization` başlığı gönderilmez. Hiçbir dosyaya yazılmaz.
- Silinmiş pansiyonlar (`pension.deleted_at is not null`) ve silinmiş kullanıcılar (`app_user.deleted_at is not null`) zamanlayıcının hiçbir adımında işlenmez.
- Testler: `IntegrationTest`'e `app.scheduler.enabled=false` özelliği eklenir; gerçek zamanlayıcı testlerde çalışmaz, testler `MinuteJob.tick()` ya da adımın kendi metodunu çağırır. Test veritabanı bütün test sınıflarınca paylaşılır, `tick()` bütün pansiyonları işler; bu yüzden zamanlayıcı testleri **sadece kendi pansiyonlarının** mesajlarını kontrol eder (`FakePushSender.sentFor(pensionId)`).

## Bu planda Claude'un verdiği kararlar (kullanıcı itiraz edebilir)

1. **Sistem değişiklikleri:** Otomatik çıkış `audit_log`'a `user_id = null` ile yazılır (null = sistem). `stay.updated_by` ve `updated_at` değişmez; "Son değişiklik" satırı son insan değişikliğini göstermeye devam eder (mevcut sorgu `app_user`'a inner join yapıyor, sistem satırlarını zaten atlar).
2. **En fazla bir kez:** Bildirim önce `notification_log`'a yazılır, sonra gönderilir. Gönderim başarısız olursa (Expo'ya ulaşılamazsa) tekrar denenmez. Sebep: aynı bildirimin iki kez gitmesi, bir kez kaçmasından daha rahatsız edici; bildirim zaten Bugün ekranının kısayolu.
3. **Boş gün de kaydedilir:** Sabah saati geldiğinde bugün gelen yoksa `notification_log`'a yine kayıt düşülür ve hiçbir şey gönderilmez. Böylece 10:00'da girilen bugünkü rezervasyon, o gün geç bir "sabah" bildirimi doğurmaz.
4. **Kaçırılan bildirim:** Saat geçmiş ve o günün kaydı yoksa bildirim gönderilir (spec: "o günün kaçırılmış bildirimleri bir kez"). Gün değişince önceki günün kaçırılanı gönderilmez. Yeni kurulan pansiyon için de aynı kural geçerlidir.
5. **Opsiyon doldu:** Tekrar anahtarı `stayId` + bitiş zamanıdır. Süre uzatılırsa yeni bitişte yeniden bildirim gider. Aynı rezervasyonun aynı dakikada dolan odaları tek bildirimde toplanır ("103, 104 opsiyonu doldu: Mustafa Uçar. Son durum ne?"). Sunucu günlerce kapalı kalsa da açılınca hâlâ `OPTION` olan her dolmuş opsiyon için bir kez gönderilir.
6. **Listelerin kısaltılması:** Bildirimde en fazla 5 oda ya da satır yazılır, kalanı "ve N oda daha" olur.
7. **Cihaz kaydı:** Aynı token başka bir kullanıcıdan gelirse token yeni kullanıcıya geçer (telefon el değiştirmiş ya da başka hesapla girilmiş). Platform `IOS` / `ANDROID` olarak saklanır, API büyük/küçük harf fark etmeden kabul eder (`ios` de olur). Token biçimi `ExponentPushToken[...]` ya da `ExpoPushToken[...]` değilse 400 `INVALID_PUSH_TOKEN`.
8. **Makbuzlar:** Başarılı biletler `push_ticket` tablosuna yazılır. 15 dakikadan eski biletlerin makbuzu tek sefer sorulur (en fazla 1000 id), sonra bilet kaydı silinir.
9. **Tarih değişince durum (Plan 2'den kalan):**
   - `OPTION`: yeni geliş günü bugünden önceyse 400 `OPTION_IN_PAST`.
   - `CHECKED_IN`: yeni geliş günü bugünden sonraysa 409 `INVALID_TRANSITION`; yeni çıkış günü bugün ya da önceyse hemen `CHECKED_OUT` (erken çıkış).
   - `CHECKED_OUT`: yeni çıkış günü bugünden sonraysa `CHECKED_IN` olur (uzatma); o durumda geliş günü bugünden sonraysa 409 `INVALID_TRANSITION`.
   - `CONFIRMED`: değişmez (geçmişte kalırsa ekran turuncu uyarıyı gösterir).

## Review Focus

1. **Aynı bildirim iki kez:** Aynı dakikada iki `tick()` ya da sunucunun yeniden başlaması aynı sabah, akşam, ücret ya da opsiyon bildirimini ikinci kez göndermemeli (Task 6 `secondTickSendsNothing`, Task 7 `sameExpiryNotifiedOnce`).
2. **Saat dilimi:** İstanbul 08:00 = UTC 05:00. UTC 05:00'ten bir dakika önce sabah bildirimi gitmemeli, 05:00'te gitmeli. Otomatik çıkış İstanbul gününe göre olmalı: UTC 22:30 (İstanbul 01:30) çıkış günüdür (Task 4 ve Task 6 testleri).
3. **Kime gider:** Bildirimi kapalı üye, silinmiş kullanıcı, başka pansiyonun üyesi almamalı; iki cihazı olan kullanıcı iki mesaj almalı. İptal edilmiş kalış ve başka pansiyonun kalışı içerikte görünmemeli (Task 6 testleri).
4. **Bir pansiyonun hatası:** Expo bir pansiyonun gönderiminde hata verirse (`PushSender` istisna fırlatırsa) diğer pansiyonların bildirimleri ve otomatik çıkış yine yapılmalı (Task 6 `failureInOnePensionDoesNotStopOthers`).
5. **Opsiyon akışıyla etkileşim:** Kesinleşmiş, boşaltılmış ya da ezilmiş opsiyon bildirim almamalı; süresi uzatılan opsiyon yeni bitişte yeniden almalı (Task 7 testleri).

---

### Task 1: Şema V4

**Files:**
- Create: `backend/src/main/resources/db/migration/V4__scheduler_and_push.sql`
- Modify: `backend/src/main/java/com/pansiyonapp/audit/AuditLog.java` (`user_id` nullable), `backend/src/main/java/com/pansiyonapp/audit/AuditLogger.java` (javadoc: `userId` null = sistem), `backend/src/test/java/com/pansiyonapp/schema/SchemaConstraintsTest.java`, `backend/src/test/java/com/pansiyonapp/testsupport/TestDb.java`, `backend/src/test/java/com/pansiyonapp/IntegrationTest.java`

**Interfaces:**
- Produces:
  - `device_token.platform` kontrolü `in ('IOS', 'ANDROID')` olur (tablo henüz kullanılmıyor, satır yok; migration yine de `update ... set platform = upper(platform)` yapar). Kısıt adı `device_token_platform_check`.
  - `audit_log.user_id` null olabilir.
  - `notification_log.kind` kontrolü: `in ('MORNING', 'EVENING', 'UNPAID', 'OPTION_EXPIRED')`, kısıt adı `notification_log_kind_check`. `ref_key` biçimleri: günlükler için `yyyy-MM-dd` (pansiyonun günü), opsiyon için `<stayId>@<bitiş epoch saniyesi>`.
  - Yeni tablo `push_ticket (id text primary key, expo_token text not null, created_at timestamptz not null default now())` ve `push_ticket (created_at)` index'i.
  - Kısmi index'ler: `stay (check_out) where status = 'CHECKED_IN'`, `stay (option_expires_at) where status = 'OPTION'`.
  - `TestDb`: `insertMembership(UUID pensionId, UUID userId, String role, boolean notifications): UUID`, `insertDevice(UUID userId, String expoToken): UUID` (platform `ANDROID`), `insertPension(String timezone): UUID`.
  - `IntegrationTest` `@SpringBootTest` özelliklerine `app.scheduler.enabled=false` eklenir.

- [ ] **Step 1: Başarısız testleri `SchemaConstraintsTest`'e ekle.**

```java
@Test void devicePlatformUppercaseOnly()        // platform 'ios' → 23514; 'IOS' → ok
@Test void auditUserMayBeNull()                 // audit_log insert with user_id null → ok
@Test void notificationKindChecked()            // kind 'FOO' → 23514; 'MORNING' → ok
@Test void notificationLogUniquePerKindAndRef() // aynı (pension, 'MORNING', '2026-12-04') ikinci kez → 23505
```

- [ ] **Step 2:** `./mvnw verify -Dtest=SchemaConstraintsTest` çalıştır. Beklenen: yeni testler FAIL.
- [ ] **Step 3:** Migration'ı yaz, `AuditLog` entity'sindeki `nullable = false`'u kaldır, `TestDb` yardımcılarını ve `IntegrationTest` özelliğini ekle.
- [ ] **Step 4:** `./mvnw verify` çalıştır. Beklenen: PASS (Plan 2'nin 299 testi dahil).
- [ ] **Step 5: Commit** `feat(db): V4 push tickets, notification kinds, system audit rows`

---

### Task 2: Cihaz kaydı API'si

**Files:**
- Create: `backend/src/main/java/com/pansiyonapp/notification/DevicePlatform.java`, `DeviceToken.java`, `DeviceTokenRepository.java`, `DeviceController.java`, `DeviceService.java`, `DeviceDtos.java`
- Modify: `backend/src/test/java/com/pansiyonapp/OpenApiContractTest.java`
- Test: `backend/src/test/java/com/pansiyonapp/notification/DeviceRegistrationTest.java`

**Interfaces:**
- Produces:
  - `enum DevicePlatform { IOS, ANDROID }` ve `@JsonCreator static DevicePlatform of(String)`: büyük/küçük harf fark etmez, bilinmeyen değer 400 (`HttpMessageNotReadable` yolu, mevcut `ApiErrors` davranışı).
  - `PUT /api/me/devices`, gövde `RegisterDeviceRequest(@NotBlank String expoToken, @NotNull DevicePlatform platform)`, yanıt 204. Token yoksa eklenir; varsa `user_id`, `platform`, `last_seen_at` güncellenir (başka kullanıcıdaysa bu kullanıcıya geçer). operationId `registerDevice`.
  - `POST /api/me/devices/unregister`, gövde `UnregisterDeviceRequest(@NotBlank String expoToken)`, yanıt 204. Sadece çağıranın token'ı silinir; başkasının ya da olmayan token'da yine 204 (bilgi sızdırmaz). operationId `unregisterDevice`.
  - `DeviceTokenRepository.deleteByExpoToken(String token)` (Task 5 kullanır).
  - Token URL'de taşınmaz, hep gövdededir.

- [ ] **Step 1: Başarısız testleri yaz.**

```java
@Test void registerStoresToken()                // PUT → 204; device_token satırı: user, 'ANDROID'
@Test void lowercasePlatformAccepted()          // platform "ios" → 204, saklanan 'IOS'
@Test void unknownPlatformRejected()            // platform "web" → 400
@Test void invalidTokenRejected()               // expoToken "abc" → 400 code INVALID_PUSH_TOKEN
@Test void reRegisterUpdatesLastSeen()          // aynı token iki kez, saat ileri → tek satır, last_seen_at yeni
@Test void tokenMovesToNewUser()                // A kaydeder, B aynı token'ı kaydeder → tek satır, user B
@Test void unregisterRemovesOnlyOwnToken()      // B, A'nın token'ını siler → 204, A'nın satırı durur
@Test void unregisterUnknownIs204()
@Test void requiresAuth()                       // token'sız → 401
```

`OpenApiContractTest`'e `$.paths['/api/me/devices']` ve `$.paths['/api/me/devices/unregister']` kontrolleri eklenir.

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula. Token biçimi: `^Expo(nent)?PushToken\[[^\]]+\]$`. Kayıt `insert ... on conflict (expo_token) do update` ile tek sorguda yapılır (iki istek aynı anda gelirse yarış olmasın).
- [ ] **Step 4:** `./mvnw verify` çalıştır. Beklenen: PASS, `openapi.json` güncellenmiş.
- [ ] **Step 5: Commit** `feat(api): register and unregister push devices`

---

### Task 3: Tarih değişince durum

**Files:**
- Modify: `backend/src/main/java/com/pansiyonapp/booking/StayService.java` (`update`)
- Test: `backend/src/test/java/com/pansiyonapp/booking/EditStayStatusTest.java`

**Interfaces:**
- Consumes: `PensionTime.today(UUID)`, mevcut `PATCH /api/pensions/{pid}/stays/{sid}`.
- Produces: `static StayStatus statusAfterDateChange(StayStatus current, LocalDate checkIn, LocalDate checkOut, LocalDate today)` (`StayService` içinde, paket görünürlüğünde). Kurallar "Claude'un kararları" 9. madde. Sadece `checkIn` ya da `checkOut` değiştiyse çağrılır, kontrol sırası: iptal → tarih geçerliliği → **durum kuralı** → oda → çakışma. Durum değişirse audit satırındaki `changes`'e `status` eklenir.

- [ ] **Step 1: Başarısız testleri yaz.** Tarihler `today()`'den türetilir.

```java
@Test void checkedOutExtendedBecomesCheckedIn()   // CHECKED_OUT [t-3, t) → checkOut t+2 → 200, status CHECKED_IN, audit status değişimi var
@Test void checkedInShortenedBecomesCheckedOut()  // CHECKED_IN [t-2, t+3) → checkOut t → CHECKED_OUT
@Test void checkedInMovedToFutureRejected()       // CHECKED_IN → checkIn t+1, checkOut t+3 → 409 INVALID_TRANSITION, hiçbir şey değişmez
@Test void checkedOutMovedFullyToFutureRejected() // CHECKED_OUT → [t+1, t+3) → 409 INVALID_TRANSITION
@Test void optionMovedToPastRejected()            // OPTION [t+2, t+4) → checkIn t-1 → 400 OPTION_IN_PAST
@Test void confirmedMovedToPastKeepsStatus()      // CONFIRMED → [t-3, t-1) → 200, CONFIRMED
@Test void guestCountOnlyKeepsStatus()            // CHECKED_OUT, sadece guestCount → 200, CHECKED_OUT
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `./mvnw verify` çalıştır. Beklenen: PASS (`EditStayTest` dahil).
- [ ] **Step 5: Commit** `fix(booking): stay status follows edited dates`

---

### Task 4: Zamanlayıcı ve otomatik çıkış

**Files:**
- Create: `backend/src/main/java/com/pansiyonapp/scheduler/MinuteJob.java`, `backend/src/main/java/com/pansiyonapp/scheduler/SchedulerConfig.java`, `backend/src/main/java/com/pansiyonapp/booking/AutoCheckout.java`
- Test: `backend/src/test/java/com/pansiyonapp/booking/AutoCheckoutTest.java`, `backend/src/test/java/com/pansiyonapp/scheduler/MinuteJobTest.java`

**Interfaces:**
- Produces:
  - `AutoCheckout.run(Instant now): int` (`@Transactional`). Tek sorgu: `CHECKED_IN` ve `check_out <= (now at time zone pension.timezone)::date` olan, silinmemiş pansiyonlardaki kalışlar `CHECKED_OUT` olur, `version = version + 1`; `updated_at/by` değişmez. Her kalış için `audit.record(pensionId, null, "stay", id, "AUTO_CHECK_OUT", {status: CHECKED_IN→CHECKED_OUT})`. Değişen kalış sayısını döner.
  - `interface MinuteStep { void run(Instant now); }` ve `MinuteJob.tick()`: `clock.instant()`'ı bir kez alır, kayıtlı adımları sırayla çalıştırır: `AutoCheckout`, (Task 6) `DailyNotifications`, (Task 7) `OptionExpiryNotifications`, (Task 5) `PushReceipts`. Sıra, `MinuteJob`'ın kurucusunda açıkça yazılır (`List.of(...)`), `@Order` ile değil. Bir adım istisna fırlatırsa `log.warn("minute step failed: {}", step.getClass().getSimpleName(), e.getClass().getName())` yazılır (mesaj değil) ve sonraki adım çalışır.
  - `SchedulerConfig`: `@EnableScheduling`, `@ConditionalOnProperty(name = "app.scheduler.enabled", havingValue = "true", matchIfMissing = true)`; içinde `@Scheduled(cron = "0 * * * * *")` ile `minuteJob.tick()`.

- [ ] **Step 1: Başarısız testleri yaz.** Saat `clock.set(...)` ile ileriye kurulur.

```java
@Test void checkedInBecomesCheckedOutOnCheckoutDay()  // CHECKED_IN [t-2, t+1); saat İstanbul t+1 00:00 → run → CHECKED_OUT, version +1, audit AUTO_CHECK_OUT user_id null
@Test void usesPensionTimeZone()                      // check_out D; saat D-1 22:30 UTC (İstanbul D 01:30) → CHECKED_OUT; D-1 20:30 UTC (İstanbul 23:30) → hâlâ CHECKED_IN
@Test void otherStatusesUntouched()                   // CONFIRMED ve OPTION geçmiş çıkışlı → değişmez
@Test void lastChangeStillShowsHuman()                // detail().lastChange kullanıcının adı, sistem değil
@Test void deletedPensionSkipped()                    // pension.deleted_at dolu → değişmez
```

`MinuteJobTest` (Spring'siz birim testi, sahte adımlarla):

```java
@Test void runsStepsInOrderWithSameInstant()
@Test void failingStepDoesNotStopNext()
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula. `version` artışı, eski kopyayla yapılan JPA yazımının 409 `STAY_CHANGED` almasını sağlar (Plan 2'deki koruma).
- [ ] **Step 4:** `./mvnw verify` çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(scheduler): minute job with automatic check-out`

---

### Task 5: Expo push gönderimi ve makbuzlar

**Files:**
- Create: `backend/src/main/java/com/pansiyonapp/notification/PushMessage.java`, `PushResult.java`, `PushSender.java`, `ExpoPushClient.java`, `PushDispatcher.java`, `PushReceipts.java`
- Create: `backend/src/test/java/com/pansiyonapp/testsupport/FakePushSender.java`
- Modify: `backend/src/main/resources/application.yml`, `backend/src/test/java/com/pansiyonapp/IntegrationTest.java` (`FakePushSender` `@Primary` bean), `MinuteJob` (adım listesine `PushReceipts`)
- Test: `backend/src/test/java/com/pansiyonapp/notification/ExpoPushClientTest.java`, `PushDispatcherTest.java`

**Interfaces:**
- Produces:
  - `record PushMessage(String to, String title, String body, Map<String, String> data)`. Expo'ya `sound: "default"` ile gider.
  - `record PushResult(String token, boolean ok, String ticketId, String error)` (`error` örn. `"DeviceNotRegistered"`, ok ise null).
  - `interface PushSender { List<PushResult> send(List<PushMessage> messages); Map<String, String> receiptErrors(List<String> ticketIds); }` `receiptErrors`: sadece hatalı makbuzlar, ticketId → `details.error`.
  - `ExpoPushClient implements PushSender`: `RestClient`, mesajları 100'lük parçalarla gönderir; sonuçlar mesaj sırasıyla döner. Ayarlar: `app.expo.base-url` (varsayılan `https://exp.host/--/api/v2/push`), `app.expo.access-token` (`${EXPO_ACCESS_TOKEN:}`). İstek tamamen başarısızsa (HTTP hatası, zaman aşımı) `PushSendException` fırlatır. Bağlantı ve okuma zaman aşımı 10 saniye.
  - `PushDispatcher.dispatch(UUID pensionId, String kind, List<PushMessage> messages)`: `send` çağırır; `DeviceNotRegistered` olan token'ları `DeviceTokenRepository.deleteByExpoToken` ile siler, başarılı biletleri `push_ticket`'a yazar, `log.info("push sent kind={} pension={} messages={} failed={}", ...)` yazar. `PushSendException`'ı yukarı fırlatır (adımı yürüten pansiyon döngüsü yakalar).
  - `PushReceipts implements MinuteStep`: `created_at <= now - 15 dk` olan en fazla 1000 bileti alır, `receiptErrors` sorar, `DeviceNotRegistered` token'larını siler, sorulan biletleri siler.
  - `FakePushSender`: gönderilenleri `pensionId` ile birlikte tutar (`data.pensionId`'den okur); `sentFor(UUID pensionId): List<PushMessage>`, `failFor(String token, String error)`, `throwForPension(UUID pensionId)`, `receiptError(String ticketId, String error)`. Bilet id'leri `"ticket-" + token`.

- [ ] **Step 1: Başarısız testleri yaz.** `ExpoPushClientTest`, `RestClient.Builder` + `MockRestServiceServer` ile Spring'siz çalışır.

```java
@Test void sendsJsonBodyAndParsesTickets()     // istek gövdesinde to/title/body/data/sound; yanıt ok+error → iki PushResult, error "DeviceNotRegistered"
@Test void splitsIntoBatchesOf100()            // 205 mesaj → 3 istek (100, 100, 5), 205 sonuç doğru sırada
@Test void sendsAccessTokenWhenConfigured()    // Authorization: Bearer <token>; boşsa başlık yok
@Test void serverErrorThrows()                 // 500 → PushSendException
@Test void receiptErrorsReturnsOnlyErrors()    // getReceipts yanıtı {a: ok, b: error DeviceNotRegistered} → {b: DeviceNotRegistered}
```

`PushDispatcherTest` (`IntegrationTest`, `FakePushSender` ile):

```java
@Test void deviceNotRegisteredTokenDeleted()   // failFor(tokenA, DeviceNotRegistered) → device_token'da tokenA yok, tokenB duruyor
@Test void okTicketsStored()                   // push_ticket'ta "ticket-" + tokenB
@Test void receiptErrorDeletesToken()          // bilet 16 dk önce; receiptError → token silinir, bilet silinir
@Test void youngTicketsNotChecked()            // bilet 5 dk önce → sorulmaz, durur
@Test void logsNoTokensOrContent(CapturedOutput out) // çıktı token'ı ve mesaj gövdesini içermez
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `./mvnw verify` çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(notification): Expo push client, invalid token cleanup`

---

### Task 6: Sabah, akşam ve ücret alınmadı bildirimleri

**Files:**
- Create: `backend/src/main/java/com/pansiyonapp/notification/NotificationLog.java` (JdbcTemplate), `NotificationQueries.java`, `NotificationTexts.java`, `DailyNotifications.java`
- Create: `backend/src/main/resources/i18n/notifications.properties`
- Modify: `backend/src/main/resources/application.yml` (`spring.messages.basename: i18n/notifications`), `MinuteJob` (adım listesine `DailyNotifications`)
- Test: `backend/src/test/java/com/pansiyonapp/notification/NotificationTextsTest.java`, `DailyNotificationsTest.java`

**Interfaces:**
- Consumes: `PushDispatcher.dispatch` (Task 5), `MinuteStep` (Task 4), `TestDb.insertMembership/insertDevice` (Task 1).
- Produces:
  - `NotificationLog.claim(UUID pensionId, String kind, String refKey, Instant now): boolean`: `insert ... on conflict do nothing`, satır eklendiyse true.
  - `NotificationQueries.recipientTokens(UUID pensionId): List<String>`: `notifications_enabled = true` üyelerin, silinmemiş kullanıcıların token'ları.
  - `NotificationQueries.arrivals(UUID pensionId, LocalDate day)` ve `departures(UUID pensionId, LocalDate day)`: `List<StayLine(String room, String guest, int guestCount, boolean paid)>`, sıralama grup sırası, oda sırası, oda adı. Gelenler: `check_in = day`, durum `CONFIRMED` ya da `OPTION` (Bugün ekranıyla aynı). Çıkacaklar: `check_out = day`, durum `CHECKED_IN` ya da `CONFIRMED`.
  - `NotificationTexts`: `morning(String pension, List<StayLine>)`, `evening(String pension, List<StayLine>)`, `unpaid(String pension, List<StayLine>)` → `PushMessage` için `Title`+`Body` (`record Text(String title, String body)`). Metin anahtarları ve değerleri:

```properties
morning.title={0}: Bugün gelecekler
morning.line={0} {1}, {2} kişi
evening.title={0}: Yarın çıkacaklar
unpaid.title={0}: Ücret alınmadı
unpaid.body=Yarın çıkacak {0} numaralı odalardan ödeme alınmadı.
list.and=ve
list.more=ve {0} oda daha
```

  Sabah gövdesi satırları `"; "` ile birleştirir ("103 Mustafa Uçar, 3 kişi; 105 Ali K., 2 kişi"). Akşam gövdesi oda adlarını `", "` ile birleştirir ("101, 105"). Ücret gövdesi odaları "102 ve 105" / "101, 102 ve 105" biçiminde birleştirir. 5'ten fazla öğe varsa ilk 5'i yazılır, sonuna `" ve N oda daha"` eklenir (ücret gövdesinde de "ve" birleştirmesi yerine bu kullanılır).
  - `DailyNotifications implements MinuteStep`: silinmemiş her pansiyon için ayrı ayrı (biri hata verirse `log.warn` pansiyon id'siyle, diğerleri devam): pansiyonun yerel saati `morning_time` ya da sonrasıysa `claim(MORNING, bugün)`; başarılıysa ve gelen varsa her token'a bir mesaj, `data = {type: MORNING, pensionId}`. Yerel saat `evening_time` ya da sonrasıysa `claim(EVENING, bugün)`, içerik yarın çıkacaklar, `data.type = EVENING`; ardından `claim(UNPAID, bugün)`, içerik yarın çıkacakların ödemesi alınmamışları, `data.type = UNPAID`. `claim` ve sorgular bir işlemde, `dispatch` işlem bittikten sonra.

- [ ] **Step 1: Başarısız testleri yaz.** `NotificationTextsTest` (Spring'siz, `ResourceBundleMessageSource` ile):

```java
@Test void morningLines()        // [103 Mustafa Uçar 3, 105 Ali K. 2] → "103 Mustafa Uçar, 3 kişi; 105 Ali K., 2 kişi"
@Test void eveningRooms()        // → "101, 105"
@Test void unpaidJoinsWithVe()   // [102] → "Yarın çıkacak 102 numaralı ..."; [102,105] → "102 ve 105"; [101,102,105] → "101, 102 ve 105"
@Test void longListTruncated()   // 8 oda → ilk 5 + " ve 3 oda daha"
@Test void titleHasPensionName() // "Çamlık: Bugün gelecekler"
```

`DailyNotificationsTest` (`IntegrationTest`; pansiyon `Europe/Istanbul`, sahip bildirim açık bir cihazla; saat ertesi günün İstanbul saatine ileri kurulur):

```java
@Test void morningSentAtMorningTime()             // İstanbul 07:59 → yok; 08:00 → 1 mesaj, data.type MORNING
@Test void secondTickSendsNothing()               // 08:00 iki kez tick → toplam 1
@Test void noArrivalsSendsNothingAndStaysClaimed() // gelen yok, 08:00 → 0; 10:00'da bugüne kayıt + tick → yine 0
@Test void missedMorningSentLaterSameDay()        // ilk tick 11:30 → sabah gider
@Test void missedMorningNotSentNextDay()          // dün hiç tick yok, bugün 08:00 → sadece bugünün içeriği, tek mesaj
@Test void eveningAndUnpaid()                     // yarın çıkacak 101 (ödendi), 105 (ödenmedi); 21:00 → EVENING "101, 105" + UNPAID "105"
@Test void unpaidSkippedWhenAllPaid()             // hepsi ödendi → sadece EVENING
@Test void cancelledAndOtherPensionExcluded()     // iptal kalış ve başka pansiyonun kalışı gövdede yok
@Test void recipientsRespectSettings()            // bildirim kapalı üye 0, silinmiş kullanıcı 0, iki cihazlı kullanıcı 2 mesaj
@Test void customTimesUsed()                      // morning_time 06:30 → 06:30'da gider
@Test void failureInOnePensionDoesNotStopOthers() // throwForPension(A); tick → B'nin mesajı gitti; A'nın claim'i durur (tekrar denenmez)
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `./mvnw verify` çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(notification): morning, evening and unpaid notifications`

---

### Task 7: Opsiyon doldu bildirimi, README ve ILERLEME

**Files:**
- Create: `backend/src/main/java/com/pansiyonapp/notification/OptionExpiryNotifications.java`
- Modify: `NotificationQueries.java`, `NotificationTexts.java`, `i18n/notifications.properties`, `MinuteJob` (adım listesine `OptionExpiryNotifications`, `DailyNotifications`'tan sonra), `backend/README.md`, `ILERLEME.md`
- Test: `backend/src/test/java/com/pansiyonapp/notification/OptionExpiryNotificationsTest.java`, `NotificationTextsTest.java`

**Interfaces:**
- Consumes: `NotificationLog.claim`, `NotificationQueries.recipientTokens`, `PushDispatcher.dispatch`, `NotificationTexts`.
- Produces:
  - `NotificationQueries.expiredOptions(Instant now): List<ExpiredOption(UUID pensionId, String pensionName, UUID bookingId, UUID stayId, String room, String guest, Instant expiresAt)>`: `status = 'OPTION'` ve `option_expires_at <= now`, silinmemiş pansiyonlarda.
  - `OptionExpiryNotifications implements MinuteStep`: her satır için `claim(OPTION_EXPIRED, stayId + "@" + expiresAt.getEpochSecond())`; talep edilen satırlar `(pensionId, bookingId)` ile gruplanır, her grup için her token'a bir mesaj, `data = {type: OPTION_EXPIRED, pensionId, stayId: <gruptaki ilk kalış>}`. Pansiyonlar birbirinden bağımsız (biri hata verirse diğerleri devam).
  - Metin:

```properties
option.title={0}: Opsiyon doldu
option.body={0} opsiyonu doldu: {1}. Son durum ne?
```

  `{0}` oda adları `", "` ile ("103" ya da "103, 104").

- [ ] **Step 1: Başarısız testleri yaz.**

```java
@Test void sentAtExpiry()                      // bitiş T; T-1dk → yok; T → "103 opsiyonu doldu: Mustafa Uçar. Son durum ne?", data.stayId
@Test void sameExpiryNotifiedOnce()            // T ve T+5dk tick → toplam 1
@Test void extendedOptionNotifiedAgain()       // T'de gider, extendOption(T2), T2'de tekrar gider → toplam 2
@Test void confirmedOrReleasedNotNotified()    // T'den önce confirm; başka kalış OPTION_RELEASED ile iptal → 0
@Test void overriddenOptionNotNotified()       // opsiyonun üstüne kayıt (overrideOptions) → 0
@Test void multiRoomBookingGrouped()           // aynı booking 103 ve 104 → tek mesaj "103, 104 opsiyonu doldu: ..."
@Test void longExpiredSentAfterDowntime()      // bitiş 3 gün önce, hâlâ OPTION → bir kez gider
```

`NotificationTextsTest`'e `optionBody()` eklenir.

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `backend/README.md`'ye kısa bir "Bildirimler" bölümü ekle (Türkçe): zamanlayıcının her dakika çalıştığı, `app.scheduler.enabled`, `EXPO_ACCESS_TOKEN` (isteğe bağlı), bildirim türleri ve `data.type` değerlerinin mobilde hangi ekranı açacağı (`MORNING` → Bugün/Bugün gelecekler, `EVENING` ve `UNPAID` → Bugün/Yarın çıkacaklar, `OPTION_EXPIRED` → rezervasyon detayı `stayId`), cihaz kayıt uç noktaları.
- [ ] **Step 5:** `./mvnw verify` çalıştır. Beklenen: PASS, `openapi.json` güncel.
- [ ] **Step 6:** `ILERLEME.md`'yi güncelle: Plan 3 "Yapılanlar"a, bu plandaki Claude kararları "Plan 3'te Claude'un verdiği kararlar"a, Plan 3 maddeleri "Sonraki planlara kalanlar"dan silinir, sıradaki adım "Plan 4'ü (mobil temel) yaz" olur.
- [ ] **Step 7: Commit** `feat(notification): option expired notification; docs`
