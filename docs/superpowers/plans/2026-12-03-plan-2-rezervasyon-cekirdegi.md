# Plan 2: Rezervasyon Çekirdeği: Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Misafirleri telefonla tanıyan, tek ya da çok odalı rezervasyonu çakışmasız kaydeden, opsiyon akışını, durum geçişlerini, iptal ve geri almayı yöneten, doluluk tablosu, boş oda araması ve Bugün ekranı için veri veren, testlerle doğrulanmış backend API'si.

**Architecture:** Plan 1'in Spring Boot uygulamasına iki özellik paketi eklenir: `guest` (misafir, telefon biçimi, arama, birleştirme) ve `booking` (rezervasyon, kalış, çakışma, okuma sorguları). Yazma işleri JPA entity'leriyle, liste ve tablo sorguları `JdbcTemplate` ile yapılır (RoomService'teki kalıp). Çift rezervasyonu son noktada veritabanı engeller; servis önce çakışmayı sorgulayıp anlamlı bir 409 üretir, yarış durumunda da exclusion hatasını aynı 409'a çevirir. Plan 1'den kalan sertleştirmeler (şema V2, değişiklik kaydında izin listesi, 500/403 gövdeleri, arşivden geri açma) ilk task'larda yapılır.

**Tech Stack:** Java 25, Spring Boot 4.2.0, PostgreSQL 18, Flyway, JPA + JdbcTemplate, libphonenumber (yeni), JUnit 5, Testcontainers, springdoc 3.2.1.

**Spec:** `docs/superpowers/specs/2026-12-03-pansiyon-rezervasyon-design.md` (özellikle 5.3–5.6, 5.8, 5.10, 6.3, 6.4). Plan 1: `docs/superpowers/plans/2026-12-03-plan-1-backend-temeli.md`.

## Global Constraints

- Plan 1'in Global Constraints bölümü aynen geçerlidir: `/api` önekli yollar, `ProblemDetail` + `code`, başka pansiyonun kaynağı **404**, rol yetersizse **403 `INSUFFICIENT_ROLE`**, telefon ve misafir adı loglara yazılmaz, her task sonunda `cd backend && ./mvnw verify` yeşil.
- Kütüphane sürümleri (libphonenumber dahil) Context7 ya da Maven Central ile doğrulanır (CLAUDE.md, Kural 2). Şema işlerinde `supabase-postgres-best-practices` skill'i yüklenir.
- Kod içindeki durum adları Plan 1'deki gibidir: `OPTION`=OPSIYONLU, `CONFIRMED`=BEKLENIYOR, `CHECKED_IN`=GELDI, `CHECKED_OUT`=CIKTI, `CANCELLED`=IPTAL. İptal nedenleri: `CANCELLED`, `NO_SHOW`, `OPTION_RELEASED`, `OPTION_OVERRIDDEN`.
- Yetki: bütün okuma uç noktaları `VIEWER`, bütün yazma uç noktaları (rezervasyon, kalış, misafir) `EDITOR`. Oda arşivden geri açma `OWNER`.
- "Bugün" her zaman pansiyonun saat dilimindeki gündür (`PensionTime.today`, Task 6). Tarih aralıkları yarı açıktır: `[checkIn, checkOut)`.
- Telefon ve misafir adı içeren istekler **POST gövdesinde** gönderilir, URL'de (query string) asla taşınmaz. Sebep: erişim logları URL'yi yazar.
- Yanıtlarda misafir adı ve telefonu bulunabilir (ekranda gösterilecek), loglarda ve `audit_log`'da bulunamaz.
- Saati kuran testler saati **gerçek zamandan ileriye** kurar (`IntegrationTest.clock`). Geriye kurulan saat, `TokenService` aynı saatle token ürettiği için JWT'nin süresini geçmişe atar ve 401 verir. Test tarihleri sabit takvim günleri değil, `today()` ve ondan türetilen günlerdir.

## Bu planda Claude'un verdiği kararlar (kullanıcı itiraz edebilir)

1. Rezervasyon formundaki tek "Kapora" alanı, çok odalı kayıtta **ilk odanın** kalışına yazılır. Sonra her oda ayrı düzenlenebilir.
2. Kayıtlı bir telefonla yeni rezervasyon girilirken formdaki ad ya da not değiştirildiyse misafir kaydı da güncellenir (form bu alanları önceden doldurduğu için değişiklik bilinçlidir).
3. Birleştirmede (misafir A'ya B'nin telefonu yazılınca) A kalır, B'nin bütün rezervasyonları A'ya geçer, A'nın telefonu B'nin telefonu olur, B kaydı silinir. Not: A'nın notu boşsa B'nin notu alınır.
4. "Geldi" `OPTION` durumundan da yapılabilir (opsiyon kendiliğinden kesinleşir), ama geliş günü bugünden sonraysa yapılamaz.
5. Bir kalış en fazla 365 gece, bir rezervasyon en fazla 30 oda olabilir. Geçmiş tarihli kayıt opsiyonlu olamaz.
6. "Kaç kez geldi" sayısı: misafirin irtibat kişisi olduğu ve en az bir kalışı `CHECKED_IN` ya da `CHECKED_OUT` olan rezervasyon sayısı.
7. Geri al (iptali geri alma) backend'de süreyle sınırlı değildir. "Birkaç saniye" sınırı mobil arayüzündedir. Opsiyonu ezilmiş (`OPTION_OVERRIDDEN`) kalış geri alınamaz.
8. Kişi sayısının yatak sayısını aşması backend'de engellenmez ve uyarı da üretilmez. Mobil, yatak sayısını `/structure`'dan bildiği için uyarıyı kendisi gösterir.

## Review Focus

1. **Aynı anda aynı oda:** İki düzenleyen aynı oda ve tarihler için aynı anda kayıt girerse biri 201, diğeri 500 değil **409 `STAY_CONFLICT`** almalı (Task 7 testi `concurrentCreatesOneWins`).
2. **Telefonun farklı yazılışları:** `0532 123 45 67`, `+90 (532) 123-45-67`, `5321234567` aynı misafiri bulmalı. Yabancı numara `+44 20 7946 0958` kendi ülkesiyle saklanmalı (Task 4 ve Task 5 testleri).
3. **Türkçe harfler aramada:** "sahin", "ŞAHİN", "Şahin" aynı misafiri bulmalı; "isik" "Işık"ı, "ismail" "İsmail"i bulmalı (Task 4 ve Task 5 testleri).
4. **Gece yarısı ve saat dilimi:** UTC'de 22:30 iken İstanbul'da ertesi gün 01:30'dur. Bugün ekranı, geçmiş tarihli kayıt kuralları ve "Geldi" kontrolü İstanbul gününü kullanmalı (Task 7 ve Task 12 testleri).
5. **Başka pansiyonun id'si gövdede:** `rooms[].roomId`, `sourceGuestId`, `stayIds[]` içinde başka pansiyonun kaydı gönderilirse 404 dönmeli, hiçbir şey değişmemeli. Veritabanı da bileşik foreign key'lerle reddetmeli (Task 1, 5, 7, 11 testleri).

---

### Task 1: Şema V2

**Files:**
- Create: `backend/src/main/resources/db/migration/V2__booking_hardening.sql`
- Modify: `backend/src/test/java/com/pansiyonapp/schema/SchemaConstraintsTest.java`, `backend/src/test/java/com/pansiyonapp/testsupport/TestDb.java`

**Interfaces:**
- Produces (sonraki task'lar bu kolonları kullanır):
  - `stay.status_before_cancel text`: değerleri `OPTION, CONFIRMED, CHECKED_IN, CHECKED_OUT`. Kural: `(status = 'CANCELLED') = (cancel_reason is not null)` ve `(status = 'CANCELLED') = (status_before_cancel is not null)`.
  - `guest.name_search text not null`: adın Türkçe katlanmış biçimi (Task 4'teki `TextFold.fold`). Migration mevcut satırları SQL ile doldurur: `lower(translate(name, 'ÇĞİIÖŞÜçğıöşü', 'cgiiosucgiosu'))`.
  - Pansiyon sahipliği bileşik foreign key'lerle zorlanır: `room`, `guest`, `booking` tablolarına `unique (id, pension_id)` eklenir. `stay (room_id, pension_id) → room (id, pension_id)`, `stay (booking_id, pension_id) → booking (id, pension_id)`, `booking (contact_guest_id, pension_id) → guest (id, pension_id)`. Yerini alan tek kolonlu FK'ler kaldırılır.
  - `audit_log (entity_type, entity_id, created_at desc)` index'i ("son değişiklik" sorgusu için).
  - `create extension if not exists pg_trgm;` ve `guest using gin (name_search gin_trgm_ops)` index'i.
  - `TestDb` yeni bir yardımcı kazanır: `insertCancelledStay(pensionId, bookingId, roomId, checkIn, checkOut, String reason, String before): UUID`. `insertGuest` artık `name_search` kolonunu da yazar (migration'daki SQL ifadesiyle; `TextFold` Task 4'te gelir).

- [ ] **Step 1: Başarısız testleri `SchemaConstraintsTest`'e ekle.** `CANCELLED` satırı ekleyen bütün Plan 1 testleri (`cancelledStayDoesNotBlock` ve `grep -rn CANCELLED backend/src/test` ile bulunan diğerleri) `insertCancelledStay`'e geçirilir.

```java
@Test void cancelledRequiresReasonAndPreviousStatus()  // CANCELLED + cancel_reason null → 23514
@Test void reasonOnlyWhenCancelled()                   // CONFIRMED + cancel_reason 'NO_SHOW' → 23514
@Test void stayRoomMustBelongToSamePension()           // pansiyon A'nın booking'i + pansiyon B'nin odası → 23503
@Test void bookingGuestMustBelongToSamePension()       // A'nın booking'i, B'nin misafiri → 23503
@Test void existingGuestNameSearchBackfilled()         // name_search kolonu not null; 'ŞAHİN Işık' için 'sahin isik'
```

`existingGuestNameSearchBackfilled` testi doğrudan migration'ın SQL ifadesini `select lower(translate(...))` ile çalıştırıp sonucu karşılaştırır (tablo zaten V2 ile oluşur).

- [ ] **Step 2:** `./mvnw verify -Dtest=SchemaConstraintsTest` çalıştır. Beklenen: yeni testler FAIL.
- [ ] **Step 3:** `V2__booking_hardening.sql` dosyasını yaz. Kısıt adları: `stay_cancel_reason_check`, `stay_status_before_cancel_check`, `stay_room_pension_fk`, `stay_booking_pension_fk`, `booking_guest_pension_fk`. Plan 1'deki satır içi `cancel_reason in (...)` kontrolü kalır.
- [ ] **Step 4:** `./mvnw verify` çalıştır. Beklenen: PASS (Plan 1'in 140 testi dahil).
- [ ] **Step 5: Commit** `feat(db): V2 cancel rules, pension-scoped FKs, guest search column`

---

### Task 2: Hata gövdeleri ve değişiklik kaydında izin listesi

**Files:**
- Modify: `common/ApiErrors.java`, `common/SecurityConfig.java`, `audit/AuditLogger.java`
- Create: `common/ProblemAccessDeniedHandler.java`
- Test: `common/ErrorShapeTest.java`, `audit/AuditLoggerTest.java`

**Interfaces:**
- Produces:
  - `ApiErrors` içinde `@ExceptionHandler(Exception.class)`: `500`, `code=INTERNAL_ERROR`, `detail` yok. Log satırı sadece istisna sınıf adını ve ilk stack frame'i yazar, mesajı yazmaz (mesaj SQL değerleri, yani telefon içerebilir).
  - `ProblemAccessDeniedHandler implements AccessDeniedHandler`: `403`, `application/problem+json`, gövde `{"type":"about:blank","title":"Forbidden","status":403,"code":"FORBIDDEN"}`. `SecurityConfig`'te `exceptionHandling(e -> e.accessDeniedHandler(...))` ile bağlanır.
  - `AuditLogger` engelleme listesinden **izin listesine** geçer. Değeri saklanan alanlar (diğer her alan `"<redacted>"`):
    - `pension`: name, countryCode, timezone, locationUrl, morningTime, eveningTime, depositTracking
    - `room_group`: name, sortOrder
    - `room`: name, beds, groupId, sortOrder, archivedAt
    - `membership`: role, notificationsEnabled
    - `booking`: contactGuestId
    - `stay`: roomId, checkIn, checkOut, guestCount, status, cancelReason, optionExpiresAt, paymentReceived, depositReceived, depositAmountMinor
    - `guest`: mergedGuestId
    - Listede olmayan entity türünün bütün alanları gizlenir.

- [ ] **Step 1: Başarısız testleri yaz.** `ErrorShapeTest` içinde `@Hidden` bir test controller'ı `GET /api/test/boom` ile `new IllegalStateException("+905321234567")` fırlatır. Plan 1'deki `nameAndPhoneRedactedForAnyEntityType` testi silinir, yerine aşağıdakiler gelir.

```java
@Test void unexpectedErrorIs500WithCodeAndNoLeak(CapturedOutput out) // 500, code INTERNAL_ERROR, gövde ve out "+905321234567" içermez
@Test void accessDeniedHandlerWritesProblem()                        // handler'ı MockHttpServletResponse ile çağır: 403, code FORBIDDEN
@Test void roomAndPensionNamesKept()                                 // record("room", {name: 101→102}) → from "101", to "102"
@Test void unknownFieldRedacted()                                    // record("stay", {phone: ...}) → "<redacted>"
@Test void unknownEntityTypeFullyRedacted()                          // record("widget", {beds: 1→2}) → "<redacted>"
```

`CapturedOutput` için test sınıfına `@ExtendWith(OutputCaptureExtension.class)` eklenir.

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula. İzin listesi `AuditLogger` içinde `Map<String, Set<String>> ALLOWED` sabitidir.
- [ ] **Step 4:** `./mvnw verify` çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(api): 500/403 problem bodies, audit allowlist`

---

### Task 3: Arşivlenmiş odayı geri açma

**Files:**
- Modify: `room/RoomService.java`, `room/RoomController.java`
- Test: `room/RoomManagementTest.java`

**Interfaces:**
- Consumes: `PensionAccess.require/requireOwned`, `AuditLogger.record`
- Produces: `POST /api/pensions/{pid}/rooms/{rid}/unarchive` → `200 RoomDto` (OWNER). `archived_at` null yapılır, sıra (`sort_order`) ve grup korunur. Zaten aktif odada değişiklik yapmaz ve kayıt yazmaz (idempotent). Audit: `room`, `UNARCHIVE`, `{archivedAt: {from, to: null}}`. `operationId = "unarchiveRoom"`.

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void unarchivedRoomBackInStructure()     // arşivle → unarchive → structure'da aynı grupta, beds aynı
@Test void unarchiveActiveRoomIsNoop()         // 200, audit_log'a satır eklenmez
@Test void editorCannotUnarchive()             // 403 INSUFFICIENT_ROLE
@Test void otherPensionsRoomUnarchiveIs404()
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `./mvnw verify`. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(room): unarchive room`

---

### Task 4: Telefon biçimi ve Türkçe metin katlama

**Files:**
- Modify: `backend/pom.xml` (`com.googlecode.libphonenumber:libphonenumber`, güncel sürüm)
- Create: `guest/PhoneNumbers.java`, `common/TextFold.java`
- Test: `guest/PhoneNumbersTest.java`, `common/TextFoldTest.java` (düz JUnit, Spring yok)

**Interfaces:**
- Produces:
  - `PhoneNumbers.toE164(String raw, String countryCode): String`: `PhoneNumberUtil.parse(raw, countryCode)`, ardından `isValidNumber`. Geçersizse ya da boşsa `ApiException(400, "INVALID_PHONE")`. Sonuç `E164` biçimi. Statik yardımcı sınıf.
  - `TextFold.fold(String s): String`: `Locale.forLanguageTag("tr")` ile küçük harf, `ç→c ğ→g ı→i ö→o ş→s ü→u`, ardından NFD + birleşik işaretleri silme (`â→a` gibi), baş/son boşluk silme, iç boşlukları teke indirme. `null` için `""`.

- [ ] **Step 1: Başarısız testleri yaz**

```java
@ParameterizedTest @ValueSource(strings = {"0532 123 45 67", "+90 (532) 123-45-67", "5321234567", "0090 532 123 4567"})
void turkishFormatsNormalize(String raw)       // toE164(raw, "TR") == "+905321234567"
@Test void foreignNumberKeepsCountry()         // toE164("+44 20 7946 0958", "TR") == "+442079460958"
@Test void garbageRejected()                   // "123", "", "abc" → ApiException code INVALID_PHONE

@Test void foldsTurkishLetters()               // fold("ŞAHİN Işık") == "sahin isik"; fold("İsmail") == "ismail"
@Test void foldsCircumflexAndSpaces()          // fold("  Kâzım   Çelik ") == "kazim celik"
@Test void nullFoldsToEmpty()
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL (derleme hatası).
- [ ] **Step 3:** Uygula. Bağımlılık sürümünü doğrula.
- [ ] **Step 4:** Testleri çalıştır. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(guest): phone normalization and Turkish text folding`

---

### Task 5: Misafirler

**Files:**
- Create: `guest/Guest.java`, `guest/GuestRepository.java`, `guest/GuestService.java`, `guest/GuestController.java`, `guest/GuestDtos.java`
- Create: `backend/src/test/java/com/pansiyonapp/ApiTestBase.java`
- Test: `guest/GuestLookupAndSearchTest.java`, `guest/GuestEditAndMergeTest.java`

**Interfaces:**
- Consumes: `PensionAccess`, `AuditLogger`, `PhoneNumbers.toE164`, `TextFold.fold`, `PensionRepository`
- Produces:
  - `Guest` entity: `name` değiştiğinde `nameSearch = TextFold.fold(name)` aynı setter içinde ayarlanır.
  - `GuestService.findOrCreate(UUID pensionId, UUID userId, String phoneE164, String name, String note): Guest`: Task 7 bunu kullanır. Telefonla bulur. Varsa ve ad ya da not farklıysa günceller (audit `guest UPDATE`). Yoksa oluşturur (audit `guest CREATE`). Eşzamanlı oluşturmada benzersizlik hatası alınırsa kaydı yeniden okuyup onu döner. Çağıran zaten `EDITOR` kontrolü yapmıştır, bu metot yetki kontrolü yapmaz.
  - `GuestSummary {id, name, phone, note, visitCount}` (`visitCount` için bkz. Claude'un kararı 6)
  - `GuestStay {stayId, bookingId, roomId, roomName, checkIn, checkOut, guestCount, status, cancelReason}`
  - HTTP (yol öneki `/api/pensions/{pid}/guests`):
    - `POST /lookup {phone}` → `200 {guest: GuestSummary | null}` (VIEWER). Telefon geçersizse `400 INVALID_PHONE`.
    - `POST /search {query (1–50)}` → `200 [GuestSummary]`, en fazla 20, ada göre sıralı (VIEWER). `name_search like '%' || fold(query) || '%'`. Sorgudaki rakamlar 3 ya da daha fazlaysa telefonla da eşleşir: rakamlar alınır, baştaki `0` atılır, `phone_e164` bu rakamları içeriyorsa eşleşir. `anonymized_at` dolu misafirler çıkmaz. `like` özel karakterleri (`%`, `_`, `\`) kaçışlanır.
    - `GET /{gid}` → `200 {guest: GuestSummary, stays: [GuestStay]}`. Kalışlar misafirin irtibat kişisi olduğu rezervasyonlardan gelir, iptaller dahil, `check_in desc` sıralı (VIEWER).
    - `PATCH /{gid} {name?, phone?, note?}` → `200 GuestSummary` (EDITOR). Yeni telefon başka misafirdeyse `409 PHONE_TAKEN`, `properties: {otherGuestId, otherGuestName}`.
    - `POST /{gid}/merge {sourceGuestId, name?, note?}` → `200 GuestSummary` (EDITOR). Kurallar için bkz. Claude'un kararı 3. `sourceGuestId == gid` ise `400 SAME_GUEST`. Kaynak başka pansiyondaysa 404. Tek işlemde: kaynağın `booking.contact_guest_id` değerleri hedefe geçer, kaynak silinir, hedef kaynağın telefonunu alır. Audit: `guest MERGE {mergedGuestId: {from: null, to: sourceId}}`.
  - Alan sınırları: ad 1–80 karakter, not en fazla 200 karakter. Aşılırsa `400 VALIDATION_FAILED`.
  - `ApiTestBase extends IntegrationTest` (public, `com.pansiyonapp` paketi). Plan 2'nin bütün testleri bundan türer. Plan 1 testlerine dokunulmaz. Yardımcılar:
    - `Setup newPension()`: `record Setup(UUID pensionId, UUID ownerId, String token)`, API ile oluşturulur.
    - `String memberToken(UUID pensionId, String role)`
    - `Map<String, UUID> rooms(Setup s, String... nameColonBeds)`: `rooms(s, "101:2", "102:3")` gibi, API ile oluşturur.
    - `postJson / patchJson / getJson(String token, String url, String json?)`
    - `LocalDate today()`: İstanbul günü, `clock`'tan.
    - `void setUtc(LocalDate date, LocalTime time)`: saati kurar (sadece ileriye, bkz. Global Constraints).
    - `UUID insertGuest(Setup s, String name, String phoneE164)` (TestDb ile, `name_search` dahil)

- [ ] **Step 1: Başarısız testleri yaz**

```java
// GuestLookupAndSearchTest
@Test void lookupFindsByAnyFormat()             // misafir +905321234567; lookup "0532 123 45 67" → guest.id eşit
@Test void lookupUnknownReturnsNull()           // 200, $.guest null
@Test void visitCountCountsArrivedBookings()    // 2 booking CHECKED_OUT, 1 CONFIRMED, 1 CANCELLED → visitCount 2
@Test void searchIsTurkishInsensitive()         // "Mehmet Şahin"; "sahin", "ŞAHİN", "Şah" → bulur
@Test void searchDottedAndDotlessI()            // "Işık Kaya" → "isik"; "İsmail Er" → "ismail"
@Test void searchByPhoneDigits()                // "0532 12" → +905321234567 bulunur
@Test void searchEscapesLikeWildcards()         // "%" → boş liste
@Test void searchOnlyOwnPension()               // B'deki aynı ad A'nın aramasında çıkmaz
@Test void detailListsStaysNewestFirst()        // iptal edilen dahil, check_in desc
// GuestEditAndMergeTest
@Test void editUpdatesNameAndSearch()           // ad "Ali" → "Ayşe"; search "ayse" bulur
@Test void phoneTakenIsExplicit()               // 409 PHONE_TAKEN, otherGuestId dolu
@Test void mergeMovesBookingsAndPhone()         // A'ya B birleşir; B'nin booking'i A'da; A.phone == eski B.phone; B satırı yok
@Test void mergeWithOtherPensionsGuestIs404()   // hiçbir şey değişmez
@Test void viewerCannotEdit()                   // 403
@Test void guestAuditHasNoPersonalData()        // PATCH sonrası audit_log.changes::text "Ayşe" içermez
```

Kalışlar bu task'ta `TestDb` ile eklenir (Task 7 henüz yok).

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `./mvnw verify`. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(guest): lookup, Turkish search, edit, merge`

---

### Task 6: Kalış modeli, doluluk tablosu ve boş oda araması

**Files:**
- Create: `booking/Booking.java`, `booking/BookingRepository.java`, `booking/Stay.java`, `booking/StayRepository.java`, `booking/StayStatus.java`, `booking/CancelReason.java`, `booking/StayQueries.java`, `booking/OccupancyController.java`, `booking/BookingDtos.java`, `pension/PensionTime.java`
- Test: `booking/OccupancyTest.java`, `booking/AvailabilityTest.java`

**Interfaces:**
- Consumes: `PensionAccess`, `Clock`, `PensionRepository`
- Produces:
  - `enum StayStatus { OPTION, CONFIRMED, CHECKED_IN, CHECKED_OUT, CANCELLED }`, `enum CancelReason { CANCELLED, NO_SHOW, OPTION_RELEASED, OPTION_OVERRIDDEN }`. Entity'de `@Enumerated(STRING)` kullanılır.
  - `Stay` entity'si V1 + V2 kolonlarını eşler (`statusBeforeCancel` dahil).
  - `PensionTime.zone(UUID pensionId): ZoneId`, `PensionTime.today(UUID pensionId): LocalDate`, `PensionTime.defaultOptionExpiry(UUID pensionId): Instant` (yarın 18:00, pansiyon saatinde).
  - `StayDto {id, bookingId, roomId, checkIn, checkOut, guestCount, status, cancelReason, optionExpiresAt, paymentReceived, depositReceived, depositAmountMinor, currency}` (`BookingDtos` içinde).
  - `record FreeRoom(UUID roomId, String name, int beds, UUID groupId)`
  - `StayQueries.freeRooms(UUID pensionId, LocalDate checkIn, LocalDate checkOut, int minBeds, Set<UUID> excludeRoomIds, Set<UUID> ignoreStayIds): List<FreeRoom>`: Aktif (arşivlenmemiş), `bed_count >= minBeds` olan, aralıkta `ignoreStayIds` dışında iptal edilmemiş kalışı olmayan odalar. Opsiyonlar odayı dolu tutar. Sıralama: `bed_count asc`, grup `sort_order`, oda `sort_order`, ad.
  - HTTP:
    - `GET /api/pensions/{pid}/occupancy?from=YYYY-MM-DD&days=7` → `200 {from, to, stays: [OccupancyStay]}` (VIEWER). `days` 1–31, varsayılan 7. `to = from + days` (hariç). Aralıkla kesişen, iptal edilmemiş, aktif odalardaki kalışlar.
      - `OccupancyStay {stayId, bookingId, roomId, checkIn, checkOut, status, guestName, guestCount, paymentReceived, optionExpiresAt}`. Kısa adı ("Fatma Y.") mobil üretir.
    - `GET /api/pensions/{pid}/availability?checkIn&checkOut&guests` → `200 {nights, rooms: [FreeRoom]}` (VIEWER). `checkOut <= checkIn` → `400 INVALID_DATES`. `guests` 1–50.
  - `operationId`: `getOccupancy`, `searchAvailability`.

- [ ] **Step 1: Başarısız testleri yaz.** Kalışlar `TestDb` ile eklenir, `D = today()`.

```java
// OccupancyTest
@Test void weekShowsOverlappingStays()          // D-2..D+1, D+3..D+5, D+9..D+10; from D, 7 gün → ilk ikisi
@Test void cancelledAndArchivedHidden()
@Test void checkoutDayNotIncluded()             // D-3..D (from D) → listede yok
@Test void daysOutOfRangeRejected()             // days=0 ve days=32 → 400 VALIDATION_FAILED
// AvailabilityTest
@Test void bestFitFirst()                       // 3 kişi; odalar 101:2, 102:3, 103:5, 104:3 → [102, 104, 103]
@Test void optionBlocksRoom()                   // OPTION kalışı olan oda listede yok
@Test void halfOpenRange()                      // D..D+3 dolu; D+3..D+5 aranınca oda boş
@Test void partialOverlapExcludes()             // D+2..D+4 dolu; D..D+3 aranınca yok
@Test void invalidDatesRejected()               // checkOut == checkIn → 400 INVALID_DATES
@Test void nightsReturned()                     // D..D+3 → nights 3
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula. Sorgular `JdbcTemplate` ile yazılır. Çakışma için `daterange(check_in, check_out, '[)') && daterange(?, ?, '[)')` ve `status <> 'CANCELLED'` birlikte kullanılır. Böylece exclusion constraint'in kısmi gist index'i işe yarar.
- [ ] **Step 4:** `./mvnw verify`. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(booking): stay model, occupancy grid, availability search`

---

### Task 7: Rezervasyon oluşturma ve çakışma

**Files:**
- Create: `booking/StayConflicts.java`, `booking/BookingService.java`, `booking/BookingController.java`
- Modify: `booking/BookingDtos.java`
- Test: `booking/CreateBookingTest.java`, `booking/BookingConflictTest.java`

**Interfaces:**
- Consumes: `GuestService.findOrCreate`, `PhoneNumbers.toE164`, `StayQueries.freeRooms`, `PensionTime`, `PensionAccess`, `AuditLogger`
- Produces:
  - `record RoomRange(UUID roomId, LocalDate checkIn, LocalDate checkOut, int guestCount)`
  - `StayConflicts.resolve(UUID pensionId, UUID userId, List<RoomRange> wanted, Set<UUID> ignoreStayIds, boolean overrideOptions): List<UUID>`. Akış:
    - İstenen aralıklarla çakışan, iptal edilmemiş kalışları (`ignoreStayIds` hariç) bulur.
    - `OPTION` olmayan engel varsa `409 STAY_CONFLICT` atar. `properties`:
      - `conflicts: [{roomId, roomName, stayId, guestName, checkIn, checkOut, status}]`
      - `freeRooms: [FreeRoom]`: istenen en erken gelişten en geç çıkışa kadar, istenen odalar hariç, `minBeds` = çakışan satırların en büyük `guestCount` değeri.
    - Bu task'ta `OPTION` engeller de `STAY_CONFLICT` sayılır ve metot her zaman boş liste döner. Opsiyon dalı (`OPTION_HELD`, `overrideOptions`) Task 8'de eklenir. İmza şimdiden son halindedir.
    - Task 8, 10 ve 11 de bu metodu kullanır.
  - `StayConflicts.flushOrConflict(Runnable flush)`: `DataIntegrityViolationException` kökü SQLState `23P01` ise `ApiException(409, "STAY_CONFLICT", {conflicts: [], freeRooms: []})` atar. Diğer durumlarda hatayı olduğu gibi bırakır.
  - `CreateBookingRequest`:
    - `phone`, `name (1–80)`, `note? (≤200)`
    - `checkIn`, `checkOut`
    - `rooms: [{roomId, guestCount (1–50)}] (1–30)`
    - `option: boolean`, `optionExpiresAt?: Instant`
    - `guestPresent?: Boolean`
    - `depositReceived: boolean`, `depositAmountMinor?: Long (≥0)`
    - `overrideOptions: boolean`
  - `POST /api/pensions/{pid}/bookings` → `201 {bookingId, guestId, stays: [StayDto], overriddenStayIds: [UUID]}` (EDITOR). `operationId = "createBooking"`.
  - Kontrol sırası:
    1. Bean Validation → `400 VALIDATION_FAILED`
    2. `checkOut <= checkIn` → `400 INVALID_DATES`; 365 geceden fazla → `400 STAY_TOO_LONG`
    3. Aynı oda iki kez → `400 DUPLICATE_ROOM`
    4. Oda yok ya da başka pansiyonun → `404 NOT_FOUND`; arşivli → `409 ROOM_ARCHIVED`
    5. Telefon → `400 INVALID_PHONE`
    6. Durum belirleme (aşağıda)
    7. `StayConflicts.resolve`
  - Durum belirleme (`T = PensionTime.today`):
    - `checkOut <= T` → `CHECKED_OUT`. `option=true` ise `400 OPTION_IN_PAST`.
    - `checkIn < T < checkOut` → `option=true` ise `400 OPTION_IN_PAST`. `guestPresent` null ise `400 GUEST_PRESENT_REQUIRED`, true ise `CHECKED_IN`, false ise `CONFIRMED`.
    - `checkIn >= T` → `option` ise `OPTION`, değilse `CONFIRMED`.
    - `OPTION` için `optionExpiresAt` yoksa `PensionTime.defaultOptionExpiry`. `<= now` ise `400 OPTION_EXPIRY_IN_PAST`.
  - Kapora ilk odanın kalışına yazılır (Claude'un kararı 1). `depositAmountMinor` doluysa `currency = pension.default_currency`.
  - Hepsi tek işlemde yapılır: misafir, booking, kalışlar, ezilen opsiyonlar, audit (`booking CREATE`, her kalış için `stay CREATE`). Bir hata olursa hiçbir kayıt oluşmaz.

- [ ] **Step 1: Başarısız testleri yaz**

```java
// CreateBookingTest
@Test void singleRoomBooking()                  // 201, status CONFIRMED, guest oluştu, booking 1, stay 1
@Test void multiRoomSharesDatesPerRoomGuests()  // 101 (2 kişi), 102 (3 kişi) → 2 stay, aynı bookingId
@Test void knownPhoneReusesGuestAndUpdatesName()// var olan +905321234567 "Ali" → istek "Ali Veli" → aynı guestId, ad güncel
@Test void optionDefaultsToTomorrow18Istanbul() // option=true, expiry yok → yarın 18:00 Europe/Istanbul
@Test void pastOptionExpiryRejected()           // 400 OPTION_EXPIRY_IN_PAST
@Test void depositOnFirstRoomOnly()             // depositAmountMinor 50000 → ilk stay 50000 TRY, ikinci null
@Test void ongoingStayAsksPresence()            // D-2..D+2, guestPresent yok → 400 GUEST_PRESENT_REQUIRED; true → CHECKED_IN; false → CONFIRMED
@Test void finishedStayIsCheckedOut()           // D-5..D-2 → CHECKED_OUT
@Test void pastOptionRejected()                 // D-2..D+2 option → 400 OPTION_IN_PAST
@Test void istanbulDateAtUtcLateEvening()       // saat yarın 22:30 UTC (İstanbul ertesi gün 01:30): checkIn = İstanbul günü-1 → GUEST_PRESENT_REQUIRED
@Test void duplicateRoomRejected()              // 400 DUPLICATE_ROOM
@Test void archivedRoomRejected()               // 409 ROOM_ARCHIVED
@Test void otherPensionsRoomIs404()             // B'nin odası A'nın isteğinde → 404, A'da guest/booking yok
@Test void viewerCannotBook()                   // 403
@Test void auditHasNoGuestName()                // audit_log.changes::text misafir adını ve telefonu içermez
// BookingConflictTest
@Test void conflictListsBlockerAndFreeRooms()   // 105 D+1..D+4 "Fatma Yılmaz"; 105 D+2..D+3 iste → 409 STAY_CONFLICT; conflicts[0].guestName "Fatma Yılmaz"; freeRooms [103, 106]
@Test void multiRoomAllOrNothing()              // 101 boş, 102 dolu → 409; 101'de kalış yok, guest oluşmadı
@Test void sameDayTurnoverAllowed()             // D..D+3 sonra D+3..D+5 → 201
@Test void concurrentCreatesOneWins()           // 8 thread aynı oda/tarih → tam 1 tane 201, diğerleri 409 STAY_CONFLICT, hiç 5xx yok
```

`concurrentCreatesOneWins` testi `ExecutorService` ve `CountDownLatch` ile istekleri aynı anda başlatır.

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `./mvnw verify`. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(booking): create single and multi-room bookings with conflict checks`

---

### Task 8: Opsiyonlu odaya kayıt (opsiyonu ezme)

**Files:**
- Modify: `booking/StayConflicts.java`
- Test: `booking/OptionOverrideTest.java`

**Interfaces:**
- Consumes: `StayConflicts.resolve` (Task 7)
- Produces: `StayConflicts.resolve` için opsiyon dalı (spec 5.4 "Opsiyonlu odaya kayıt"):
  - `OPTION` olmayan bir engel varsa sonuç her zaman `409 STAY_CONFLICT` olur, `overrideOptions` ne olursa olsun.
  - Sadece `OPTION` engeller varsa ve `overrideOptions=false` ise `409 OPTION_HELD` atar, `properties.options: [{roomId, roomName, stayId, guestName, optionExpiresAt}]`.
  - `overrideOptions=true` ise o opsiyonlar `CANCELLED` / `OPTION_OVERRIDDEN` / `statusBeforeCancel=OPTION` olur, her biri için `stay CANCEL` audit'i yazılır ve id'leri döner. Hepsi çağıranın işleminde olur: yeni kayıt başarısız olursa opsiyonlar da geri döner.

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void optionHeldWarnsWithHolder()          // 103 OPTION "Mustafa Uçar" → 409 OPTION_HELD; options[0].guestName, optionExpiresAt dolu
@Test void overrideCancelsOptionAndBooks()      // overrideOptions=true → 201; eski kalış CANCELLED/OPTION_OVERRIDDEN, status_before_cancel OPTION; overriddenStayIds içinde
@Test void expiredOptionStillHeld()             // süresi dolmuş opsiyon da 409 OPTION_HELD
@Test void realConflictBeatsOverride()          // bir oda OPTION, diğeri CONFIRMED dolu, overrideOptions=true → 409 STAY_CONFLICT, opsiyon iptal edilmedi
@Test void overrideIsAudited()                  // audit_log: stay CANCEL, cancelReason OPTION_OVERRIDDEN
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: `realConflictBeatsOverride` dışındakiler FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `./mvnw verify`. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(booking): override held options on booking`

---

### Task 9: Kalış detayı ve durum işlemleri

**Files:**
- Create: `booking/StayService.java`, `booking/StayController.java`
- Modify: `booking/BookingDtos.java`
- Test: `booking/StayDetailTest.java`, `booking/StayActionsTest.java`

**Interfaces:**
- Consumes: `PensionAccess`, `AuditLogger`, `PensionTime`, `StayRepository`
- Produces (yol öneki `/api/pensions/{pid}/stays/{sid}`):
  - `GET` → `200 StayDetail` (VIEWER). `StayDetail` içeriği:
    - `StayDto`'nun bütün alanları
    - `roomName`
    - `guest {id, name, phone, note}`
    - `siblings: [{stayId, roomId, roomName, checkIn, checkOut, guestCount, status}]`: aynı booking'deki diğer kalışlar, iptaller dahil.
    - `lastChange: {userName, at} | null`: bu kalışın en son `audit_log` satırı ve kullanıcının adı.
  - `POST /check-in` → `StayDto` (EDITOR). `CONFIRMED` ya da `OPTION` durumundan ve `checkIn <= today` ise `CHECKED_IN` olur, `option_expires_at` temizlenir. Aksi halde `409 INVALID_TRANSITION`.
  - `POST /payment {received: boolean}` → `StayDto` (EDITOR). İptal edilmiş kalışta `409 STAY_CANCELLED`.
  - `POST /confirm` → `StayDto` (EDITOR). `OPTION → CONFIRMED`, `option_expires_at` temizlenir. Diğer durumlarda `409 INVALID_TRANSITION`.
  - `POST /option-expiry {optionExpiresAt}` → `StayDto` (EDITOR). Sadece `OPTION` (aksi halde `409 INVALID_TRANSITION`). Yeni zaman `<= now` ise `400 OPTION_EXPIRY_IN_PAST`.
  - Her işlem `updated_at`/`updated_by` alanlarını ayarlar ve `stay` audit'i yazar. Action adları: `CHECK_IN`, `PAYMENT`, `CONFIRM`, `OPTION_EXPIRY`. Değişen alanlar izin listesindeki adlarla yazılır.
  - Ortak yardımcı: `StayService.load(UUID pensionId, UUID stayId): Stay`. Bulunamazsa ya da başka pansiyonunsa 404. Task 10 ve 11 de bunu kullanır.
  - `operationId`: `getStay`, `checkInStay`, `setStayPayment`, `confirmOption`, `extendOption`.

- [ ] **Step 1: Başarısız testleri yaz**

```java
// StayDetailTest
@Test void detailHasGuestRoomAndSiblings()      // 2 odalı booking; detay siblings'te diğer oda
@Test void lastChangeShowsWhoAndWhen()          // payment işleminden sonra lastChange.userName == işlemi yapanın adı
@Test void otherPensionsStayIs404()
@Test void viewerCanReadDetail()
// StayActionsTest
@Test void checkInToday()                       // CONFIRMED, checkIn D → CHECKED_IN
@Test void checkInFutureRejected()              // checkIn D+1 → 409 INVALID_TRANSITION
@Test void checkInFromOptionConfirms()          // OPTION, checkIn D → CHECKED_IN, optionExpiresAt null
@Test void checkInUsesIstanbulDay()             // saat yarın 22:30 UTC; checkIn = İstanbul günü → 200
@Test void paymentToggles()                     // true sonra false
@Test void confirmOption()                      // OPTION → CONFIRMED; CONFIRMED'a confirm → 409
@Test void extendOptionExpiry()                 // yeni zaman kaydedilir; geçmiş zaman → 400 OPTION_EXPIRY_IN_PAST
@Test void viewerCannotAct()                    // 403
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `./mvnw verify`. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(booking): stay detail, check-in, payment, option actions`

---

### Task 10: Düzenleme, uzatma ve oda değiştirme

**Files:**
- Modify: `booking/StayService.java`, `booking/StayController.java`, `booking/BookingDtos.java`
- Test: `booking/EditStayTest.java`

**Interfaces:**
- Consumes: `StayService.load`, `StayConflicts.resolve/flushOrConflict`
- Produces: `PATCH /api/pensions/{pid}/stays/{sid}` (EDITOR, `operationId = "updateStay"`) → `200 {stay: StayDto, overriddenStayIds: [UUID]}`.
  - İstek: `{roomId?, checkIn?, checkOut?, guestCount? (1–50), depositReceived?, depositAmountMinor? (≥0), overrideOptions: boolean}`
  - Kurallar:
    - İptal edilmiş kalışta `409 STAY_CANCELLED`.
    - Yeni tarihler `checkOut > checkIn` olmalı, aksi halde `400 INVALID_DATES`. 365 geceden fazlası `400 STAY_TOO_LONG`.
    - Yeni oda aktif ve aynı pansiyonun olmalı: başka pansiyonunsa 404, arşivliyse `409 ROOM_ARCHIVED`.
    - Oda ya da tarih değiştiyse `StayConflicts.resolve(..., ignoreStayIds = {sid}, overrideOptions)` çağrılır.
    - Oda değişikliği bütün kalışı taşır (spec 5.6).
  - "Uzat" ayrı bir uç nokta değildir: mobil `checkOut`'u gönderir (+1 gece = eski `checkOut + 1`).
  - Değişen alanlar tek audit satırında `stay UPDATE` olarak yazılır.

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void extendOneNight()                     // D..D+2 → checkOut D+3, 200
@Test void extendIntoNextGuestConflicts()       // D..D+2 ve aynı odada D+2..D+4 → checkOut D+3 → 409 STAY_CONFLICT, kalış değişmedi
@Test void moveRoomMovesWholeStay()             // 101 → 102; tarihler aynı
@Test void moveIntoOptionNeedsOverride()        // 102'de OPTION → 409 OPTION_HELD; overrideOptions=true → 200
@Test void shrinkDoesNotConflictWithSelf()      // D..D+5 → D+1..D+3, 200
@Test void editCancelledRejected()              // 409 STAY_CANCELLED
@Test void moveToArchivedRoomRejected()         // 409 ROOM_ARCHIVED
@Test void moveToOtherPensionsRoomIs404()
@Test void editAuditsChangedFieldsOnly()        // checkOut değişti → changes yalnız checkOut içerir
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `./mvnw verify`. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(booking): edit, extend and move stays`

---

### Task 11: İptal ve geri alma

**Files:**
- Modify: `booking/StayService.java`, `booking/StayController.java`, `booking/BookingDtos.java`
- Test: `booking/CancelAndRestoreTest.java`

**Interfaces:**
- Consumes: `StayService.load`, `StayConflicts.resolve/flushOrConflict`
- Produces:
  - `POST /api/pensions/{pid}/stays/{sid}/cancel {reason: CANCELLED|NO_SHOW|OPTION_RELEASED, scope: STAY|BOOKING}` → `200 {cancelledStayIds: [UUID]}` (EDITOR, `operationId = "cancelStay"`).
    - `OPTION_OVERRIDDEN` gönderilirse `400 VALIDATION_FAILED`.
    - Hangi neden hangi durumdan seçilebilir:
      - `CANCELLED`: iptal edilmemiş her durum
      - `NO_SHOW`: sadece `CONFIRMED`
      - `OPTION_RELEASED`: sadece `OPTION`
      - Uymazsa `409 INVALID_TRANSITION`.
    - `scope=BOOKING`: booking'in iptal edilmemiş bütün kalışlarına uygulanır. Biri bile nedene uymazsa hiçbiri iptal edilmez.
    - Zaten iptal edilmiş kalışa `scope=STAY` ile istek gelirse `409 STAY_CANCELLED`.
    - Her kalış için `status_before_cancel` = eski durum. Audit: `stay CANCEL {status, cancelReason}`.
  - `POST /api/pensions/{pid}/stays/restore {stayIds: [UUID] (1–30)}` → `200 [StayDto]` (EDITOR, `operationId = "restoreStays"`).
    - Hepsi ya da hiçbiri: her kalış bu pansiyonun olmalı (aksi halde 404) ve `CANCELLED` olmalı.
    - `cancel_reason = OPTION_OVERRIDDEN` ya da iptal edilmemiş kalış `409 NOT_RESTORABLE` verir.
    - Durum `status_before_cancel`'a döner, `cancel_reason` ve `status_before_cancel` temizlenir.
    - Çakışma kontrolü `overrideOptions=false` ile yapılır: oda bu arada başkasına verildiyse `409 STAY_CONFLICT` ya da `409 OPTION_HELD`.
    - Audit: `stay RESTORE`.

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void cancelFreesRoom()                    // iptal → availability'de oda boş, occupancy'de yok
@Test void cancelWholeBooking()                 // 3 odalı, scope BOOKING → 3 id döner
@Test void cancelOnlyThisRoom()                 // scope STAY → diğer 2 oda CONFIRMED kalır
@Test void noShowOnlyFromConfirmed()            // CHECKED_IN'e NO_SHOW → 409 INVALID_TRANSITION
@Test void releaseOnlyOptions()                 // CONFIRMED'a OPTION_RELEASED → 409
@Test void bookingScopeAllOrNothing()           // OPTION + CONFIRMED booking'e scope BOOKING, OPTION_RELEASED → 409, ikisi de iptal edilmedi
@Test void restoreBringsBackPreviousStatus()    // CHECKED_IN iptal → restore → CHECKED_IN
@Test void restoreFailsWhenRoomTaken()          // iptal, aynı odaya yeni kayıt, restore → 409 STAY_CONFLICT
@Test void overriddenOptionNotRestorable()      // 409 NOT_RESTORABLE
@Test void restoreWithOtherPensionsStayIs404()  // [kendi stay, B'nin stay] → 404, kendi stay hâlâ CANCELLED
@Test void cancelledStayStaysInGuestHistory()   // GET guest detail → status CANCELLED, cancelReason CANCELLED
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `./mvnw verify`. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(booking): cancel with reasons, booking-wide cancel, restore`

---

### Task 12: Bugün ekranı verisi

**Files:**
- Create: `booking/TodayService.java`, `booking/TodayController.java`
- Modify: `booking/BookingDtos.java`
- Test: `booking/TodayTest.java`

**Interfaces:**
- Consumes: `PensionTime`, `PensionAccess`, `Clock`, `JdbcTemplate`
- Produces: `GET /api/pensions/{pid}/today` → `200 Today` (VIEWER, `operationId = "getToday"`).
  - `Today {date, arrivals: [TodayItem], departuresTomorrow: [TodayItem], attention: {overdueArrivals: [TodayItem], expiredOptions: [TodayItem]}}`
  - `TodayItem {stayId, bookingId, roomId, roomName, guestName, guestPhone, guestCount, checkIn, checkOut, nights, status, paymentReceived, optionExpiresAt}`
  - Listeler (`T = today`, `now = clock.instant()`):
    - `arrivals`: `check_in = T`, durum `CONFIRMED` ya da `OPTION`. Oda sırasına göre.
    - `departuresTomorrow`: `check_out = T+1`, durum `CHECKED_IN` ya da `CONFIRMED`. Önce ödenmemişler, sonra oda sırası.
    - `overdueArrivals`: `check_in < T`, durum `CONFIRMED`.
    - `expiredOptions`: durum `OPTION`, `option_expires_at <= now`.
  - Arşivli odalardaki kalışlar da listelenir (arşivlemeden önce gelecek kalışlar taşınmak zorunda olduğu için zaten olmamalı).

- [ ] **Step 1: Başarısız testleri yaz**

```java
@Test void arrivalsTodayIncludeOptions()        // check_in D: CONFIRMED + OPTION listede; CHECKED_IN ve CANCELLED yok
@Test void departuresUnpaidFirst()              // check_out D+1: 105 ödenmemiş, 101 ödenmiş → [105, 101]
@Test void overdueAndExpiredInAttention()       // CONFIRMED check_in D-1 → overdue; OPTION expiry 1 saat önce → expiredOptions
@Test void dayFollowsPensionTimezone()          // saat yarın 22:30 UTC: date == İstanbul günü (UTC gününün ertesi)
@Test void emptyListsWhenNothing()              // hepsi [] (null değil)
```

- [ ] **Step 2:** Testleri çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `./mvnw verify`. Beklenen: PASS.
- [ ] **Step 5: Commit** `feat(booking): today screen data`

---

### Task 13: OpenAPI sözleşmesi ve uçtan uca doğrulama

**Files:**
- Modify: `backend/src/test/java/com/pansiyonapp/OpenApiContractTest.java`, `backend/openapi.json` (test üretir), `README.md`

**Interfaces:**
- Produces: `backend/openapi.json` Plan 2'nin bütün uç noktalarını içerir. Plan 4'te mobil istemci bu dosyadan üretilecek.

- [ ] **Step 1: Testi genişlet.** `openApiContainsCoreOperations` testine şu yollar eklenir: `/api/pensions/{pid}/bookings`, `/api/pensions/{pid}/stays/{sid}`, `/api/pensions/{pid}/stays/restore`, `/api/pensions/{pid}/occupancy`, `/api/pensions/{pid}/availability`, `/api/pensions/{pid}/today`, `/api/pensions/{pid}/guests/search`, `/api/pensions/{pid}/rooms/{rid}/unarchive`. Her operasyonun benzersiz `operationId` taşıdığı Plan 1 testi zaten kontrol ediyor.
- [ ] **Step 2:** `./mvnw verify` çalıştır. Beklenen: PASS ve `openapi.json` güncellenmiş olur. `git diff backend/openapi.json` yeni yolları gösterir.
- [ ] **Step 3:** `README.md`'ye "Rezervasyon denemesi" bölümünü ekle: dev girişi → pansiyon → grup (101–105) → `POST .../bookings` → `GET .../occupancy` → `GET .../today` için `curl` örnekleri. Telefon örneği olarak `+905000000000` gibi açıkça sahte bir numara kullanılır.
- [ ] **Step 4: Elle doğrula.** `docker compose up -d`, ardından uygulamayı dev profiliyle başlat ve README'deki sırayı uygula. Ek olarak aynı odaya çakışan ikinci kaydı dene. Beklenen sonuç:
  - `occupancy` kalışı gösterir.
  - `today` geliş günü bugünse onu `arrivals` içinde gösterir.
  - Çakışan ikinci kayıt `409 STAY_CONFLICT` ve `freeRooms` döner.
- [ ] **Step 5: Commit** `feat(api): OpenAPI contract for booking core, README walkthrough`
