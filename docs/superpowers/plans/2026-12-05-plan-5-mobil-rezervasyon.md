# Plan 5: Mobil Rezervasyon Ekranları: Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Babanın defteri bırakabileceği ekranlar: doluluk (tablo ve arama), yeni rezervasyon formu (tek ve çok oda, opsiyon, kapora, geçmiş tarih), rezervasyon detayı ve işlemleri (Geldi, ödeme, uzat, düzenle, opsiyon işlemleri, iptal + geri al, Paylaş, arama/WhatsApp), Bugün ekranı, misafirler (arama, geçmiş, düzenleme, birleştirme). Ayrıca Plan 4'ten kalan iki backend işi: arşivlenmiş odaları listeleme ve yenileme token'ı için kısa tolerans süresi.

**Architecture:** Plan 4'teki yapı aynen sürer. Ekranlar `mobile/app/(app)/` altındadır. Ekranlar ince bir katmandır; tarih hesabı, çubuk yerleşimi, durum görünümü, çakışma mesajı ve paylaşım metni gibi mantıklar `mobile/src/stays/` altında saf TypeScript fonksiyonlarıdır ve birim testleriyle sınanır. Sunucu verisi TanStack Query ile alınır. Her yazma işleminden sonra ilgili sorgular (doluluk, Bugün, kalış, misafir) tek bir yardımcıyla yenilenir. Backend'de rezervasyon kuralları zaten var (Plan 2); bu plan backend'e sadece arşiv listesi ve token toleransı ekler.

**Tech Stack:** Plan 4'tekiler + `@react-native-community/datetimepicker` (tarih ve saat seçimi, `npx expo install` ile). Backend: Spring Boot 4.2.0, Flyway (V5).

**Spec:** `docs/superpowers/specs/2026-12-03-pansiyon-rezervasyon-design.md` (özellikle 4, 5.3–5.8, 5.10, 5.11 yetki tablosu, 5.12 arşiv, 5.13). Önceki plan: `docs/superpowers/plans/2026-12-04-plan-4-mobil-temel.md` (Global Constraints ve kararlar aynen geçerli).

## Global Constraints

- Plan 4 Global Constraints aynen geçerlidir (Türkçe metinler `tr.json`'da, ESLint kuralları, `allowFontScaling={false}` yasak, renkler temadan, sadece çevrimiçi, token kuralları, `npx expo install`, Context7 zorunlu).
- Backend'e dokunan her task sonunda `cd backend && ./mvnw verify` yeşil, `backend/openapi.json` ve `mobile/src/api/schema.d.ts` (`npm run gen:api`) güncel commit'lenmiş olmalı.
- Mobil her task sonunda `cd mobile && npm run typecheck && npm run lint && npm test` yeşil.
- Ekran testleri `mobile/src/__tests__/` altındadır (`app/` altındaki her dosya bir ekran olur). Saf mantığın testleri modülün yanındadır (`src/stays/dates.test.ts`).
- **Tarihler gün olarak** `YYYY-MM-DD` dizesidir; JavaScript `Date` nesnesine çevrilip cihaz saat dilimiyle hesaplanmaz. "Bugün" ve opsiyon bitiş saati **pansiyonun saat diliminde** hesaplanır (`PensionDto.timezone`), cihazın saat diliminde değil. Kalış aralığı yarı açıktır: geliş dahil, çıkış hariç; gece sayısı = çıkış − geliş.
- **Durumlar (spec 5.3):** API `OPTION`, `CONFIRMED`, `CHECKED_IN`, `CHECKED_OUT`, `CANCELLED`. Görünüm Plan 4'te tanımlanan `colors.status.*` sabitlerinden gelir; her durumun rengi yanında işareti de olur (renk tek başına anlam taşımaz). Turuncu uyarı (`CONFIRMED` ve geliş günü bugünden önce) ve süresi dolmuş opsiyon (`OPTION` ve `optionExpiresAt` geçmiş) ayrı durum değildir, ekranda hesaplanır. İptal edilenler doluluk tablosunda görünmez.
- **Yetki:** Görüntüleyen (`VIEWER`) düzenleme düğmelerini hiç görmez (`useCan().edit`). Arama, WhatsApp ve Paylaş herkeste çalışır. Karar backend'dedir.
- **Kaydetme başarısız olursa form içeriği kaybolmaz.** Çakışma (`409 STAY_CONFLICT`) mesajı engel olan kalışı ve boş odaları gösterir (spec 5.4: "Oda 105, 6 Aralık'ta Fatma Y. için dolu. Boş odalar: 103, 106.").
- Hız ilkesi (spec 4): telefon açıkken boş oda birkaç saniyede görülmeli, yeni rezervasyon birkaç dokunuşla girilmeli. Ekranlar gereksiz onay adımı eklemez; onay sadece iptal, opsiyonu ezme ve birleştirmede sorulur.

## Review Focus

1. **Pansiyonun saat dilimi cihazdan farklıysa:** Telefon UTC'de, pansiyon `Europe/Istanbul`'da ve saat 22:30 UTC ise "bugün" ertesi gündür; Bugün ekranı, doluluk tablosunun bugün sütunu, turuncu uyarı ve varsayılan opsiyon bitişi (yarın 18:00 İstanbul = 15:00Z) buna göre olmalı (Task 3 `todayIn`, `zonedDateTimeToIso` testleri).
2. **Haftanın kenarına taşan kalış:** Haftadan önce başlayan ya da sonra biten kalış yanlış sütunda başlamamalı ya da kaybolmamalı; kesik görünmeli ve dokununca detay açılmalı (Task 4 `layoutBars` testleri).
3. **İki kişi aynı kaydı değiştirirse (`409 STAY_CHANGED`):** Eski veriyle sessizce üstüne yazılmamalı; kayıt yeniden okunmalı, "Bu kayıt az önce değişti" mesajı çıkmalı, kullanıcının girdiği form içeriği kaybolmamalı (Task 3 `useStayMutation`, Task 8 `staleEditShowsChangedMessage`).
4. **İptal → bu arada oda başkasına verildi → Geri al:** Geri alma `409 STAY_CONFLICT` alırsa uygulama çökmemeli, çakışma mesajı görünmeli ve kayıt iptal olarak kalmalı (Task 7 `undoAfterRoomTakenShowsConflict`).
5. **Görüntüleyen kullanıcı:** Detayda, Bugün ekranında ve misafir ekranında hiçbir değiştirme düğmesi görünmemeli; boş hücreye dokunmak form açmamalı; ama arama, WhatsApp ve Paylaş çalışmalı (Task 4, 7, 9, 10 `viewer…` testleri).

## Bu planda Claude'un verdiği kararlar (kullanıcı itiraz edebilir)

1. **Tarih seçici:** `@react-native-community/datetimepicker` (Expo'nun desteklediği yerel seçici). Takvim kütüphanesi kurulmaz.
2. **Hafta:** Tablo bugünden başlayan 7 günü gösterir (pazartesiden değil); oklar 7 gün kaydırır, "Bugün" düğmesi başa döner. Sebep: soru hep "bugünden itibaren ne zaman boş".
3. **Son görünüm** (tablo/arama) `expo-secure-store`'da `occupancyView` anahtarıyla hatırlanır; yeni depolama kütüphanesi kurulmaz.
4. **`409 STAY_CHANGED`:** Otomatik tekrar denenmez. Kayıt yeniden okunur, `errors.STAY_CHANGED` ("Bu kayıt az önce başka biri tarafından değiştirildi. Güncel hali gösteriliyor, lütfen tekrar deneyin.") gösterilir, form içeriği durur. "+1 gece" gibi işlemler mutlak değer gönderir (yeni çıkış tarihi), böylece elle tekrar güvenlidir.
5. **İptalden sonra "Geri al"** 6 saniye görünür; `CancelResponse.cancelledStayIds` ile `restoreStays` çağrılır.
6. **Arama ve WhatsApp:** `tel:<E164>` ve `https://wa.me/<E164 rakamları>` (`+` olmadan). WhatsApp kurulu değilse tarayıcı açılır.
7. **Telefonla misafir bulma:** Telefon alanından çıkınca ya da 10+ rakam girilince (400 ms bekleyerek) `lookupGuest` çağrılır; numara biçimi backend'de çözülür (mobilde telefon kütüphanesi yok). Bulunan misafirin adı ve notu sadece alanlar boşsa doldurulur.
8. **Misafir araması** en az 2 karakterle, 300 ms bekleyerek yapılır.
9. **Veri tazeliği:** Birden fazla kişi aynı pansiyonu kullandığı için ekran öne geldiğinde ve uygulama arka plandan dönünce sorgular yenilenir. Sürekli yoklama (polling) yok.
10. **Yeni rezervasyon kaydedilince** form kapanır ve ilk odanın detayı açılır (`router.replace`).
11. **Arşivlenmiş odalar** sadece sahibe, Ayarlar > Odalar altında "Arşivlenmiş odalar" ekranında listelenir; "Geri aç" ile `unarchiveRoom`.
12. **Yenileme token'ı toleransı:** İptal edilmiş bir yenileme token'ı iptalinden sonraki **60 saniye** içinde tekrar gelirse ve onun yerine verilen token henüz kullanılmadıysa, bütün oturumları kapatmak yerine o yeni token iptal edilip yeni bir çift verilir. 60 saniyeden sonra ya da yeni token kullanılmışsa eski kural (`REFRESH_REUSED`, hepsi kapanır) geçerlidir.
13. **Çok odalı rezervasyonda iptal:** Kalışın kardeşleri (`siblings`, iptal edilmemiş olanlar) varsa "Sadece bu oda / Bütün rezervasyon" sorulur (`scope` `STAY` / `BOOKING`); yoksa sorulmaz.

## Kullanıcının yapacakları (plan bunları beklemez)

- Yok. Expo hesabı ve Google OAuth istemcileri Plan 6'ya kadar bekleyebilir; bu plandaki her şey Expo Go ve test girişiyle denenir.

---

### Task 1: Backend: arşivlenmiş odalar ve PHONE_TAKEN sözleşmesi

**Files:**
- Modify: `backend/src/main/java/com/pansiyonapp/room/RoomController.java`, `RoomService.java`, `RoomDtos.java`, `RoomRepository.java`, `backend/src/main/java/com/pansiyonapp/common/ProblemSchema.java`, `backend/openapi.json`, `mobile/src/api/schema.d.ts`
- Test: room testleri (mevcut room test sınıfının yanına), `OpenApiContractTest` (Plan 4 Task 1'deki sözleşme testi)

**Interfaces:**
- Produces:
  - `GET /api/pensions/{pid}/rooms/archived` → `ArchivedRoomDto[]` (`id`, `name`, `beds`, `groupId`, `archivedAt` — hepsi zorunlu), `archivedAt` yeniden eskiye sıralı. Sadece `OWNER` (diğer roller `403 INSUFFICIENT_ROLE`). operationId `listArchivedRooms`.
  - `Problem` şemasına `otherGuestId` (uuid) ve `otherGuestName` (string), açıklaması "PHONE_TAKEN: the guest who already has this phone." (alanlar backend'de zaten gönderiliyor, sadece şemada yok).

- [ ] **Step 1: Başarısız testleri yaz.**

```java
@Test void archivedRoomsListedNewestFirst()          // 2 oda arşivle → liste [ikinci, birinci], aktif oda listede yok
@Test void archivedRoomsOwnerOnly()                   // EDITOR → 403 INSUFFICIENT_ROLE
@Test void archivedRoomsOtherPensionNotVisible()      // başka pansiyonun arşivi → kendi listende yok, onun pid'i ile 404/403 (mevcut yalıtım kuralı)
@Test void unarchivedRoomLeavesArchivedList()
@Test void problemSchemaDocumentsPhoneTaken()         // openapi Problem.properties içinde otherGuestId, otherGuestName
```

- [ ] **Step 2:** `./mvnw verify` → FAIL. Uygula. `openapi.json`'u yeniden üret, `cd mobile && npm run gen:api`.
- [ ] **Step 3:** `cd backend && ./mvnw verify` → PASS; `cd mobile && npm run typecheck` → PASS.
- [ ] **Step 4: Commit** `feat(room): list archived rooms; document PHONE_TAKEN fields`

---

### Task 2: Backend: yenileme token'ı tolerans süresi

**Files:**
- Create: `backend/src/main/resources/db/migration/V5__refresh_token_successor.sql` (`refresh_token.replaced_by_id uuid null references refresh_token(id)`)
- Modify: `backend/src/main/java/com/pansiyonapp/auth/RefreshToken.java`, `TokenService.java`
- Test: mevcut token/refresh test sınıfı (sabit saat `Clock` ile)

**Interfaces:**
- Produces: `TokenService.refresh(String)` davranışı (karar 12): döndürülen çiftin eski token'ı `replaced_by_id` ile yeni kayda bağlanır. İptal edilmiş token gelirse: `now - revokedAt <= 60s` ve halefi var ve halefin `revokedAt` boş ise → halef iptal edilir (`replaced_by_id` yeni kayda), yeni çift döner, başka hiçbir token iptal edilmez. Aksi halde eski davranış: kullanıcının bütün token'ları iptal, `401 REFRESH_REUSED`.

- [ ] **Step 1: Başarısız testleri yaz.**

```java
@Test void lostResponseWithinGraceReissues()        // A → B; A tekrar (30 sn sonra) → yeni çift C; B artık geçersiz; kullanıcının başka oturumu açık kalır
@Test void reuseAfterGraceRevokesAll()               // A → B; A tekrar 61 sn sonra → 401 REFRESH_REUSED, B de geçersiz
@Test void reuseAfterSuccessorUsedRevokesAll()       // A → B → C; A tekrar (10 sn) → 401 REFRESH_REUSED
@Test void graceReissueKeepsWorking()                // A → B; A tekrar (10 sn) → C; C ile yenileme çalışır (D döner)
```

- [ ] **Step 2:** `./mvnw verify` → FAIL. Uygula. `openapi.json` değişmez (sözleşme aynı).
- [ ] **Step 3:** `./mvnw verify` → PASS.
- [ ] **Step 4: Commit** `feat(auth): short grace window for a lost refresh response`

---

### Task 3: Mobil: kalış ortak mantığı ve bileşenleri

**Files:**
- Create: `mobile/src/stays/dates.ts`, `visual.ts`, `conflicts.ts`, `share.ts`, `phone.ts`, `keys.ts`, `useStayMutation.ts`, `useRefreshOnFocus.ts`, testler `dates.test.ts`, `visual.test.ts`, `conflicts.test.ts`, `share.test.ts`, `phone.test.ts`, `useStayMutation.test.tsx`; `mobile/src/ui/DateField.tsx`, `mobile/src/ui/StatusBadge.tsx`, `mobile/src/ui/ConflictNotice.tsx`, `mobile/src/ui/UndoBar.tsx`
- Modify: `mobile/src/api/queryClient.ts` (uygulama öne gelince yenileme: TanStack `focusManager` + `AppState`), `mobile/src/i18n/tr.json`, `mobile/package.json` (datetimepicker)

**Interfaces:**
- Produces:
  - `dates.ts`: `todayIn(timeZone: string, now?: Date): string`, `addDays(day: string, n: number): string`, `nightsBetween(checkIn: string, checkOut: string): number`, `daysFrom(start: string, count: number): string[]`, `formatDay(day: string): string` (`'5 Ara Cum'`, `tr-TR`), `formatRange(checkIn, checkOut): string` (`'5–8 Aralık'`; ay değişirse `'30 Kasım – 2 Aralık'`), `zonedDateTimeToIso(day: string, time: 'HH:mm', timeZone: string): string` (UTC ISO), `defaultOptionExpiry(timeZone: string, now?: Date): string` (pansiyon saatiyle yarın 18:00).
  - `visual.ts`: `type StayKind = 'option' | 'optionExpired' | 'confirmed' | 'overdue' | 'checkedIn' | 'checkedOut' | 'cancelled'`; `stayKind(s: { status; checkIn; optionExpiresAt?: string | null }, today: string, now: Date): StayKind`; `kindStyle(kind, colors): { color; icon: string | null; dashed: boolean; striped: boolean }` (spec 5.3 tablosu; `optionExpired` çizgili + turuncu çerçeve).
  - `conflicts.ts`: `conflictLines(problem: Problem, t): string[]` (`STAY_CONFLICT` → her engel için "Oda 105, 6 Aralık'ta Fatma Y. için dolu." + varsa "Boş odalar: 103, 106."; boş oda yoksa o satır yok); `optionHeldLines(problem, t, timeZone): string[]` ("Bu oda Mustafa Uçar için 6 Ara 18:00'e kadar opsiyonlu."); `shortName('Fatma Yılmaz') === 'Fatma Y.'`.
  - `share.ts`: `shareText(p: { pensionName; locationUrl?: string | null; checkIn; checkOut; rooms: { name: string; guestCount: number }[] }, t): string` (spec 5.7 kalıbı `stays.shareTemplate`; birden çok oda tek mesajda; konum yoksa konum cümlesi yok).
  - `phone.ts`: `callUrl(e164: string): string`, `whatsAppUrl(e164: string): string`.
  - `keys.ts`: `occupancyKey(pid, from)`, `todayKey(pid)`, `stayKey(pid, sid)`, `guestKey(pid, gid)`, `guestSearchKey(pid, q)`, `invalidateStays(qc, pid): Promise<void>` (doluluk, Bugün, bütün kalış ve misafir sorguları).
  - `useStayMutation<TVars, TData>(fn, opts: { pensionId; stayId?: string }): UseMutationResult` — başarıda `invalidateStays`; `409 STAY_CHANGED` gelirse `stayKey` sorgusunu yeniler ve hatayı ekrana bırakır (otomatik tekrar yok).
  - `useRefreshOnFocus(refetch: () => unknown)` — ekran odağa gelince (ilk açılış hariç) yeniler.
  - `DateField` (etiket + `formatDay` gösterimi, dokununca yerel seçici; `value: string`, `onChange(day: string)`, `minimumDay?`), `StatusBadge` (`kind` → renk + işaret + erişilebilirlik etiketi `stays.kind.<kind>`), `ConflictNotice` (`lines: string[]`), `UndoBar` (`message`, `onUndo`, 6 sn sonra kaybolur).

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
test('todayIn uses the pension zone, not the device')   // now 2026-12-05T22:30:00Z, 'Europe/Istanbul' → '2026-12-06'; 'UTC' → '2026-12-05'
test('addDays crosses month and year')                   // ('2026-12-30', 3) → '2027-01-02'
test('nightsBetween')                                    // ('2026-12-05','2026-12-08') → 3
test('defaultOptionExpiry is tomorrow 18:00 pension time') // now 2026-12-05T10:00Z, Istanbul → '2026-12-06T15:00:00.000Z'
test('formatRange same month and across months')         // '5–8 Aralık'; '30 Kasım – 2 Aralık'
test('overdue when confirmed and arrival before today')
test('optionExpired when option and expiry passed')
test('checkedIn and checkedOut map directly')
test('every kind has an icon or a distinct pattern')      // renk tek başına değil: icon != null || dashed || striped
test('conflict lines name the blocker and free rooms')   // spec 5.4 örnek cümlesi birebir
test('no free rooms line when list is empty')
test('shortName keeps first name and initial')            // 'Fatma Yılmaz' → 'Fatma Y.', 'Ali' → 'Ali'
test('share text lists all rooms and skips missing location')
test('whatsapp url drops plus sign')                      // '+905321234567' → 'https://wa.me/905321234567'
test('STAY_CHANGED refetches the stay and keeps the error') // ilk çağrı 409 STAY_CHANGED → stay sorgusu yenilendi, mutation.error.code === 'STAY_CHANGED', ikinci istek yok
test('success invalidates occupancy today stay and guests')
```

- [ ] **Step 2:** `npx expo install @react-native-community/datetimepicker`; API'yi Context7 ile doğrula. `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat(mobile): stay helpers, date field, status badge, conflict notice`

---

### Task 4: Doluluk tablosu

**Files:**
- Create: `mobile/src/stays/layoutBars.ts`, `layoutBars.test.ts`, `mobile/src/stays/OccupancyGrid.tsx`, `mobile/src/stays/occupancyView.ts` (secure-store `occupancyView`), `mobile/src/__tests__/occupancy.test.tsx`
- Modify: `mobile/app/(app)/(tabs)/occupancy.tsx` (yer tutucu yerine), `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: `getOccupancy` (`from`, `days=7`), `getStructure` (Plan 4 `useStructure`), `getPension` (saat dilimi), Task 3 `todayIn`, `daysFrom`, `stayKind`, `kindStyle`, `shortName`, `useRefreshOnFocus`.
- Produces:
  - `layoutBars(stays: OccupancyStay[], from: string, days: number): Map<roomId, Bar[]>`; `Bar = { stayId; startCol: number; span: number; continuesBefore: boolean; continuesAfter: boolean; stay: OccupancyStay }`. Aralık yarı açık: geliş `d`, çıkış `d+2` → 2 sütun. İptal edilenler atlanır.
  - Ekran: üstte "Tablo / Ara" geçişi (son seçim hatırlanır; arama görünümü Task 5), hafta başlığı (`formatDay`), ‹ › ve "Bugün" düğmeleri, bugünün sütunu vurgulu. Satırlar grup başlıklarıyla (varsayılan grubun başlığı yok), oda adı solda. Çubukta kısa ad + durum işareti + ödenmemişse ₺. Boş hücreye dokunma (sadece `edit` yetkisi varsa) → `/stays/new?roomId=…&checkIn=…`; çubuğa dokunma → `/stays/<stayId>`. Odalar arşivlenmişse görünmez (structure zaten vermez).
  - Erişilebilirlik: her çubuğun `accessibilityLabel`'ı oda, misafir, tarihler ve durumu söyler (`stays.barLabel`).

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
// layoutBars.test.ts
test('stay inside the week')                     // from 12-05, stay 12-06..12-08 → startCol 1, span 2
test('stay starting before the week is clipped') // 12-03..12-07 → startCol 0, span 2, continuesBefore
test('stay ending after the week is clipped')    // 12-10..12-15 → startCol 5, span 2, continuesAfter
test('checkout day is free for the next guest')  // A 12-05..12-07, B 12-07..12-09 aynı oda → çakışmayan sütunlar (1. çubuk 0-1, 2. çubuk 2-3)
test('cancelled stays are skipped')
// occupancy.test.tsx
test('shows groups, rooms and bars for the week')
test('next week requests from + 7')               // › → getOccupancy from = bugün+7
test('today button returns to today')
test('tapping a bar opens the stay')               // router.push('/stays/S1')
test('tapping an empty cell opens the new booking form with room and day')
test('viewerEmptyCellDoesNothing')                 // VIEWER → push çağrılmaz
test('remembers the last view')                    // occupancyView 'search' saklıysa arama görünümü açılır
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat(mobile): occupancy table`

---

### Task 5: Doluluk arama görünümü

**Files:**
- Create: `mobile/src/stays/OccupancySearch.tsx`, `mobile/src/__tests__/occupancy-search.test.tsx`
- Modify: `mobile/app/(app)/(tabs)/occupancy.tsx`, `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: `searchAvailability` (`checkIn`, `checkOut`, `guests`) → `AvailabilityResponse` (backend en uygun yatak sayısını önce sıralar), Task 3 `DateField`, `nightsBetween`.
- Produces: Geliş (varsayılan bugün), çıkış (varsayılan geliş+1), kişi sayısı (varsayılan 2, 1–30), gece sayısı gösterilir. Çıkış gelişten önce ya da aynı günse çıkış otomatik geliş+1 olur. Sonuç listesi oda adı + yatak sayısı; birden çok oda seçilebilir; "Seç" (en az bir oda) → `/stays/new?checkIn=…&checkOut=…&rooms=<id1>,<id2>&guests=<n>`. Uygun oda yoksa `stays.noRoomsFree` ("Bu tarihlerde uygun oda yok"). Görüntüleyen listeyi görür, "Seç" düğmesini görmez.

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
test('search sends dates and guests and lists rooms in server order')
test('nights shown and checkout follows checkin')     // geliş 12-10 seçilince çıkış 12-09 idiyse 12-11 olur, "1 gece"
test('select several rooms opens form with all of them')
test('empty result shows no rooms message')
test('viewer sees results without select button')
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat(mobile): availability search view`

---

### Task 6: Yeni rezervasyon formu

**Files:**
- Create: `mobile/app/(app)/stays/new.tsx`, `mobile/src/stays/bookingForm.ts` (form durumu ve gövde üretimi, saf), `bookingForm.test.ts`, `mobile/src/__tests__/booking-new.test.tsx`
- Modify: `mobile/app/(app)/_layout.tsx` (başlık `stays.newTitle`), `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: `lookupGuest`, `createBooking`, `searchAvailability` (seçilen odaların boşluğu), `getStructure` (oda adı ve yatak), `getPension` (`timezone`, `depositTracking`), Task 3 `DateField`, `defaultOptionExpiry`, `todayIn`, `conflictLines`, `optionHeldLines`, `ConflictNotice`, `invalidateStays`.
- Produces:
  - Rota parametreleri: `roomId`+`checkIn` (tablodan) ya da `rooms`+`checkIn`+`checkOut`+`guests` (aramadan). Eksik tarih → geliş bugün, çıkış geliş+1.
  - Alan sırası spec 5.5: telefon (zorunlu; karar 7 ile `lookupGuest`, bulunursa "N kez geldi"), ad (zorunlu), not, odalar (her oda için kişi sayısı; "Oda ekle" yapıdaki aktif odalardan seçer; aynı oda iki kez eklenemez; kaldırma), geliş/çıkış + gece sayısı, seçilen odalar o tarihlerde boş değilse alanın altında `stays.roomBusy` uyarısı (kaydetmeyi engellemez, backend karar verir), kişi sayısı yatağı aşarsa `stays.overBeds` uyarısı (engel değil), kapora (sadece `depositTracking`: "Kapora alındı mı?" + tutar TL; gövdeye kuruş olarak `depositAmountMinor`), "Kaydet" ve "Opsiyonlu kaydet" (opsiyonlu seçilince bitiş tarih/saati, varsayılan `defaultOptionExpiry`).
  - Geçmiş tarih (spec 5.5): geliş < bugün < çıkış → "Misafir şu an pansiyonda mı?" Evet/Hayır (`guestPresent`), cevaplanmadan kaydetmez; çıkış ≤ bugün → soru yok. Geçmiş tarihte "Opsiyonlu kaydet" gizlenir.
  - `buildBookingRequest(form): CreateBookingRequest` (boşlukları kırpar, boş notu göndermez, `overrideOptions` false).
  - Hatalar: `409 STAY_CONFLICT` → `ConflictNotice(conflictLines)`; `409 OPTION_HELD` → `optionHeldLines` + "Yine de kaydet" → aynı gövde `overrideOptions: true`; form alanları her hatada korunur. Başarı → `invalidateStays` + `router.replace('/stays/<ilk kalış>')`. Aynı form ikinci kez gönderilmesin diye kaydederken düğmeler kilitli.

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
// bookingForm.test.ts
test('builds request with trimmed fields and minor deposit')  // '150' TL → 15000
test('omits empty note and deposit when tracking is off')
test('guestPresent required only when today is inside the stay')
// booking-new.test.tsx
test('known phone fills name and note and shows visits')
test('known phone does not overwrite typed name')
test('prefilled from table cell')                       // roomId + checkIn parametreleriyle oda ve tarih seçili
test('prefilled from search with several rooms')
test('over beds shows warning but still saves')
test('conflict keeps the form and shows blocker and free rooms')
test('option held asks and resends with override')
test('option save sends expiry tomorrow 18:00 pension time')
test('past arrival asks whether the guest is present')
test('success opens the first stay')                     // router.replace('/stays/S1')
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat(mobile): new booking form`

---

### Task 7: Rezervasyon detayı ve işlemleri

**Files:**
- Create: `mobile/app/(app)/stays/[sid]/index.tsx`, `mobile/src/stays/stayActions.ts` (duruma göre düğme listesi, saf), `stayActions.test.ts`, `mobile/src/__tests__/stay-detail.test.tsx`
- Delete: `mobile/app/(app)/stays/[sid].tsx` (Plan 4 yer tutucusu; rota `/stays/<id>` aynı kalır, bildirim yönlendirmesi değişmez)
- Modify: `mobile/app/(app)/_layout.tsx`, `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: `getStay` (`StayDetail`), `checkInStay`, `setStayPayment`, `confirmOption`, `extendOption`, `cancelStay`, `restoreStays`, `getPension` (ad, konum linki, saat dilimi, kapora ayarı), Task 3 her şey (`useStayMutation`, `StatusBadge`, `UndoBar`, `shareText`, `callUrl`, `whatsAppUrl`, `formatRange`).
- Produces:
  - Gösterim (spec 5.6): misafir adı, telefon (dokununca "Ara / WhatsApp" seçimi), not, oda, tarihler, gece, kişi, durum rozeti, ödeme, kapora (ayar açıksa), diğer odalar (`siblings`, dokununca o kalış), altta "Son değişiklik: Ahmet, 3 Ara 14:20" (`lastChange`, pansiyon saatiyle).
  - `stayActions(stay, ctx: { today; now; canEdit: boolean }): Action[]`: `checkIn` (CONFIRMED ve geliş ≤ bugün), `payment` (iptal değilse; açık/kapalı), `extend` ve `edit` (iptal ve CHECKED_OUT değilse), `confirmOption`, `extendOption`, `releaseOption` (OPTION), `noShow` (overdue), `cancel` (iptal değilse), `share` (her zaman). `canEdit` false → sadece `share`.
  - İptal: onay sorulur; kardeşler varsa kapsam sorusu (karar 13); `reason` `CANCELLED` (opsiyonda "Boşalt" → `OPTION_RELEASED`, turuncuda "Gelmedi" → `NO_SHOW`). Ardından `UndoBar` → `restoreStays(cancelledStayIds)`. Geri alma `409 STAY_CONFLICT`/`OPTION_HELD`/`ROOM_ARCHIVED` alırsa mesaj görünür, kayıt iptal kalır.
  - Opsiyon süresini uzat: tarih + saat seçimi (pansiyon saatiyle, varsayılan `defaultOptionExpiry`).
  - Paylaş: `Share.share({ message: shareText(...) })` — kardeşler dahil bütün iptal olmayan odalar.
  - `409 STAY_CHANGED` → Task 3 davranışı.

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
// stayActions.test.ts
test('confirmed today offers check-in, payment, extend, edit, cancel, share')
test('option offers confirm, extend option, release')
test('overdue offers no-show')
test('cancelled offers only share')
test('viewer gets only share')
// stay-detail.test.tsx
test('shows guest, room, dates, nights and last change')
test('check-in calls the endpoint and refreshes')
test('payment toggles received')
test('cancel with siblings asks scope')                 // 'Bütün rezervasyon' → scope BOOKING
test('cancel then undo restores')                        // UndoBar → restoreStays([S1])
test('undoAfterRoomTakenShowsConflict')                  // restore 409 STAY_CONFLICT → ConflictNotice, iptal görünümü kalır
test('share message contains pension, dates and rooms')
test('viewerSeesNoChangeButtons')                        // VIEWER → sadece Paylaş ve telefon
test('phone offers call and whatsapp')                   // Linking.openURL('tel:+90…') / 'https://wa.me/90…'
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat(mobile): stay detail and actions`

---

### Task 8: Rezervasyonu düzenleme ve uzatma

**Files:**
- Create: `mobile/app/(app)/stays/[sid]/edit.tsx`, `mobile/src/stays/editStay.ts` (sadece değişen alanlarla `UpdateStayRequest`, saf), `editStay.test.ts`, `mobile/src/__tests__/stay-edit.test.tsx`
- Modify: `mobile/app/(app)/stays/[sid]/index.tsx` ("Uzat" ve "Düzenle" bağlantısı), `mobile/app/(app)/_layout.tsx`, `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: `updateStay`, `updateGuest` (ad, telefon, not — misafire aittir), `getStay`, `getStructure`, Task 3 (`useStayMutation`, `conflictLines`, `optionHeldLines`, `ConflictNotice`, `DateField`), Task 10'un birleştirme sorusu (bu task önce gelir: `409 PHONE_TAKEN` burada sadece mesaj gösterir — `errors.PHONE_TAKEN` "Bu numara {{name}} adlı misafirde kayıtlı. Misafirler ekranından birleştirebilirsiniz." — tam birleştirme akışı Task 10'dadır).
- Produces:
  - Uzat (detaydan): "+1 gece" → `updateStay({ checkOut: checkOut+1 })` (mutlak tarih, karar 4) ve "Yeni çıkış tarihi" → tarih seçici.
  - Düzenle ekranı: oda (yapıdaki aktif odalar; oda değişikliği bütün kalışı taşır), geliş, çıkış, kişi sayısı, kapora (ayar açıksa); misafir adı, telefon, not. Sadece değişen alanlar gönderilir: kalış alanları `updateStay`, misafir alanları `updateGuest` (önce kalış, sonra misafir; biri başarısız olursa diğerinin sonucu ekranda söylenir, form kalır).
  - `buildStayPatch(original: StayDetail, form): UpdateStayRequest | null` (değişiklik yoksa null → istek yok).
  - Hatalar: `STAY_CONFLICT` / `OPTION_HELD` (+ "Yine de kaydet" → `overrideOptions: true`) / `ROOM_ARCHIVED` / `STAY_CHANGED` (Task 3) / `INVALID_DATES` / `STAY_TOO_LONG` → mesaj, form kalır. Başarı → `router.back()`.

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
// editStay.test.ts
test('only changed stay fields are sent')
test('no change gives null')
test('deposit amount converted to minor units')
// stay-edit.test.tsx
test('plus one night sends absolute checkout')            // checkOut 12-08 → {checkOut:'2026-12-09', overrideOptions:false}
test('room change sends roomId')
test('guest name edit calls updateGuest only')
test('conflict keeps edits and shows free rooms')
test('staleEditShowsChangedMessage')                      // 409 STAY_CHANGED → mesaj, girilen değerler duruyor, stay sorgusu yenilendi
test('phone taken shows who has it')
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat(mobile): edit and extend a stay`

---

### Task 9: Bugün ekranı

**Files:**
- Create: `mobile/src/__tests__/today.test.tsx`
- Modify: `mobile/app/(app)/(tabs)/today.tsx` (Plan 4 yer tutucusu; `section` parametresi kalır), `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: `getToday` (`Today`: `arrivals`, `departuresTomorrow`, `attention.overdueArrivals`, `attention.expiredOptions`), `checkInStay`, `setStayPayment`, Task 3 (`useStayMutation`, `StatusBadge`, `useRefreshOnFocus`).
- Produces (spec 5.8):
  - En üstte "Dikkat" bölümü (sadece doluysa): geliş günü geçmiş işaretlenmemişler (turuncu ⚠, "Geldi" düğmesi; dokununca detay, orada "Gelmedi") ve süresi dolmuş opsiyonlar (dokununca detay).
  - "Bugün gelecekler": oda, misafir, kişi, gece, "Geldi" düğmesi (OPTION satırında düğme yok, saat işareti var).
  - "Yarın çıkacaklar": ödemesi alınmamışlar üstte ₺ ile ve "Ödeme alındı" düğmesiyle; sonra diğerleri.
  - Boş bölümde kısa metin (`today.noArrivals`, `today.noDepartures`).
  - `section=arrivals|departures` gelirse o bölüme kaydırılır. Aşağı çekince yenilenir.
  - Görüntüleyen düğmeleri görmez.

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
test('attention section only when there is something')
test('arrivals row check-in calls endpoint and refreshes')
test('unpaid departures first with payment button')
test('section param scrolls to departures')
test('viewerSeesNoTodayButtons')
test('row tap opens the stay')
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat(mobile): today screen`

---

### Task 10: Misafirler

**Files:**
- Create: `mobile/app/(app)/guests/[gid].tsx` (görüntüleme ve aynı ekranda "Düzenle" modu), `mobile/src/__tests__/guests.test.tsx`, `mobile/src/__tests__/guest-detail.test.tsx`
- Modify: `mobile/app/(app)/(tabs)/guests.tsx` (yer tutucu yerine), `mobile/app/(app)/_layout.tsx`, `mobile/app/(app)/stays/[sid]/index.tsx` (misafir adına dokununca misafir ekranı), `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: `searchGuests` (`SearchRequest.query`), `getGuest` (`GuestDetail`), `updateGuest`, `mergeGuests` (`POST /guests/{hedef}/merge`, gövde `sourceGuestId`), Task 3 (`callUrl`, `whatsAppUrl`, `StatusBadge`, `formatRange`, `invalidateStays`).
- Produces (spec 5.10):
  - Sekme: arama kutusu (karar 8), sonuçlarda ad, telefon, "N kez geldi"; boş aramada kısa açıklama; sonuç yoksa `guests.noResults`.
  - Misafir ekranı: ad, telefon (Ara / WhatsApp), not, kalışlar üç başlıkta: Gelecek (çıkış > bugün, iptal değil), Geçmiş, İptal (neden metniyle). Kalışa dokununca detay.
  - Düzenleme (sadece `edit`): ad, telefon, not; `409 PHONE_TAKEN` → "Bu numara {{otherGuestName}} adlı misafirde kayıtlı, iki kaydı birleştirelim mi?" → Evet: `mergeGuests` hedef = `otherGuestId`, kaynak = bu misafir; sonra hedef misafirin ekranı açılır (`router.replace`). Hayır: form kalır.

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
// guests.test.tsx
test('search waits for two characters')
test('results show name phone and visit count')
test('tapping a result opens the guest')
// guest-detail.test.tsx
test('stays grouped into upcoming past and cancelled')
test('edit name saves and refreshes')
test('phone taken asks to merge and merges into the other guest')  // merge('/guests/OTHER/merge', {sourceGuestId:'THIS'}) → replace('/guests/OTHER')
test('declining merge keeps the form')
test('viewerSeesNoGuestEdit')
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat(mobile): guests search, history and merge`

---

### Task 11: Arşivlenmiş odalar ekranı ve belgeler

**Files:**
- Create: `mobile/app/(app)/settings/archived-rooms.tsx`, `mobile/src/__tests__/archived-rooms.test.tsx`
- Modify: `mobile/app/(app)/settings/rooms.tsx` ("Arşivlenmiş odalar" satırı, sadece sahip), `mobile/app/(app)/_layout.tsx`, `mobile/src/i18n/tr.json`, `README.md` (Mobil bölümü: yeni ekranlar kısaca, "Babanın pansiyonunu deneme" adımları: kurulum → tablodan rezervasyon → detay → Bugün)

**Interfaces:**
- Consumes: Task 1 `listArchivedRooms`, `unarchiveRoom`, `invalidateQueries(['structure', pid])`.
- Produces: Liste (ad, yatak, arşiv tarihi); "Geri aç" → `unarchiveRoom` → liste ve yapı yenilenir. `409 ROOM_NAME_TAKEN` gelirse (aynı adla yeni oda açılmışsa) mesaj gösterilir. Boş listede `settings.noArchivedRooms`.

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
test('lists archived rooms')
test('unarchive refreshes list and structure')
test('name taken shows message')
test('editor does not see archived rooms row')
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS. `cd backend && ./mvnw verify` → PASS (bütün plan için son kontrol).
- [ ] **Step 4: Commit** `feat(mobile): archived rooms screen; README`
