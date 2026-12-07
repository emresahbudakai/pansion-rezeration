# Plan 7: İlk Deneme Geri Bildirimi (İş Kuralları ve Akışlar): Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kullanıcının ilk APK denemesinden çıkan 22 maddelik geri bildirimin iş kuralı, backend ve akış kısımları. Görsel tasarım (renkler, tablo görünümü, sekme simgeleri, genel stil) bu planda **yok**, Plan 8'de yapılacak. Bu planın ekranları mevcut tema ve `src/ui` bileşenleriyle yapılır. Tasarım yeniden yapılacağı için görünüşe zaman harcanmaz; yapı, davranış ve testler önemlidir.

**Architecture:**
- **Backend:** Üç yeni uç nokta (davet listele/iptal, toplu giriş, deneme bildirimi), bildirim saati değişince o günün hakkının sıfırlanması, bildirim metinlerinde oda etiketi ("Oda 102"). Şema değişikliği yok.
- **Mobil:** Üç yeni temel bileşen (`Stepper`, `NightsPicker`, `TimeField`) klavyeyi azaltmak için. Kurulum akışı yeniden yazılır. Rezervasyon formu, detay, Bugün ve Ayarlar ekranları yeni kurallara geçer. Gezinme, sekmeler hep görünecek şekilde yeniden düzenlenir.
- **FCM:** Android push için Firebase kurulumu kullanıcıyla birlikte, ana oturumda yapılır (Task 13).

**Tech Stack:** Önceki planlarla aynı. Yeni: `libphonenumber-js` (mobilde telefon doğrulama, backend'deki libphonenumber'ın JS karşılığı).

**Spec:** `docs/superpowers/specs/2026-12-03-pansiyon-rezervasyon-design.md`. Bu planın kararları `ILERLEME.md` > "Canlıya çıkışta nerede kaldık" altında, 2026-12-07 tarihli kullanıcı onayında yazılıdır (madde numaraları aşağıda `[Mx]` olarak geçer). Spec ile çelişirse bu kararlar geçerlidir.

## Global Constraints

- Plan 4, 5, 6 Global Constraints aynen geçerli:
  - Türkçe metinler `mobile/src/i18n/tr.json`'da.
  - ESLint kuralları, `allowFontScaling={false}` yasak.
  - `npx expo install`.
  - **Context7 zorunlu** (Expo Router, datetimepicker, libphonenumber-js, Spring).
- Backend'e dokunan her task sonunda `cd backend && ./mvnw verify` yeşil. API değiştiyse `backend/openapi.json` ve `mobile/src/api/schema.d.ts` (`npm run gen:api`) güncel hâlde commit'lenir.
- Mobil her task sonunda `cd mobile && npm run typecheck && npm run lint && npm test` yeşil.
- **Oda etiketi [M7, M16]:** Kullanıcıya görünen her oda adı `roomLabel(name)`'den geçer. Adı sadece rakam ya da tek harf + rakam (`^[A-Za-zÇĞİÖŞÜçğıöşü]?\d+[A-Za-zÇĞİÖŞÜçğıöşü]?$`) olan oda "Oda 101", "Oda A3" olur. Diğer adlar ("Bahçe evi") olduğu gibi kalır. Yatak sayısı her zaman birimiyle yazılır: "2 kişilik".
- **Klavye ilkesi [M14]:** Tarih ve saat sadece işletim sisteminin seçicisiyle, sayılar `Stepper` ile girilir. Klavye yalnızca ad, telefon, not, oda numarası ve tutar için açılır.
- Görsel stil bu planın konusu değildir. Yeni bileşenler mevcut `useTheme()` renklerini kullanır, yeni renk ya da yazı tipi eklenmez.

## Review Focus

1. **Gece yarısı ve saat dilimi:** Opsiyon varsayılanı ve bildirim sıfırlama, pansiyonun saat diliminde hesaplanır, telefonun saat diliminde değil. Task 3 ve Task 8 testleri `Europe/Istanbul` ile UTC'nin farklı gün olduğu bir anı (`21:30Z`) da sınar.
2. **Toplu girişte yarım kalma:** Seçilen odalardan biri girişe uygun değilse hiçbiri değişmez. Task 2'nin testi bunu sınar.
3. **Başka pansiyonun kaydı:** Toplu girişte ve davet iptalinde başka pansiyonun kimliği 404 döner, hiçbir şey değişmez. Task 1 ve 2 testleri sınar.
4. **Kat adı tekrarı:** "2.KAT", "2. kat", " 2 kat " aynı ada ("2. Kat") normalize olur ve mevcut grup adıyla çakışma bu normalize ad üzerinden kontrol edilir. Task 7 testi sınar.
5. **Tek odalı rezervasyonda giriş:** Girişe uygun tek oda varsa pencere açılmaz, doğrudan giriş yapılır. Task 10 ve 11 testleri sınar.

---

### Task 1: Backend: davet kodlarını listele ve iptal et [M12]

**Files:**
- Modify: `backend/src/main/java/com/pansiyonapp/team/TeamController.java`, `TeamService.java`, `TeamDtos.java`, `InviteCodeRepository.java`
- Test: `backend/src/test/java/com/pansiyonapp/team/` (mevcut takım test sınıfının yanına ya da içine)

**Interfaces:**
- Produces:
  - `GET /api/pensions/{pid}/invites` → `List<InviteDto>`, operationId `listInvites`. Sadece OWNER. Sadece aktif kodlar: `used_at is null` ve `expires_at > now`. `expiresAt`'e göre artan sıralı.
  - `DELETE /api/pensions/{pid}/invites/{code}` → 204, operationId `revokeInvite`. Sadece OWNER. Satır silinir, değişiklik kaydına `INVITE_REVOKED` yazılır (kod gizlenmez, kişisel veri değildir). Kod bu pansiyonda aktif değilse (başka pansiyonun, kullanılmış ya da süresi dolmuş) 404 `INVITE_NOT_FOUND`.

- [ ] **Step 1: Testleri yaz:**
  - `listInvitesReturnsOnlyActiveCodesOfThisPension`: bu pansiyonun bir aktif, bir kullanılmış, bir süresi dolmuş kodu ve başka pansiyonun bir kodu var. Yanıt sadece aktif olanı içerir.
  - `listInvitesRequiresOwner`: EDITOR → 403.
  - `revokeInviteDeletesCodeAndItCanNoLongerBeAccepted`: iptalden sonra `POST /api/invites/accept` o kodla 404 ya da mevcut "geçersiz kod" hatasını döner.
  - `revokeInviteOfOtherPensionIs404AndKeepsCode`.
- [ ] **Step 2:** Çalıştır, FAIL olduğunu gör.
- [ ] **Step 3:** Uygula. Zaman `Clock`'tan alınır (mevcut desen).
- [ ] **Step 4:** `./mvnw verify` → PASS. `openapi.json` ve mobil `schema.d.ts`'i yenile.
- [ ] **Step 5:** Commit: `feat(backend): list and revoke invite codes`

### Task 2: Backend: toplu giriş [M20]

**Files:**
- Modify: `backend/src/main/java/com/pansiyonapp/booking/StayController.java`, `StayService.java`, `BookingDtos.java`
- Test: mevcut `StayService`/`StayController` testlerinin yanına

**Interfaces:**
- Produces: `POST /api/pensions/{pid}/stays/check-in`, body `CheckInManyRequest(@NotEmpty @Size(max = 30) List<UUID> stayIds)` → `List<StayDto>`, operationId `checkInStays`. EDITOR yetkisi. Tek işlem (transaction). Her kayıt için tekli `checkIn` ile aynı kural ve aynı değişiklik kaydı. Biri uygun değilse 409 `INVALID_TRANSITION` ve hiçbir kayıt değişmez. Kimliklerden biri bu pansiyonda yoksa 404. Tekrarlanan kimlikler bir kez sayılır.
- Mevcut `POST /{sid}/check-in` değişmez.

- [ ] **Step 1: Testleri yaz:**
  - `checkInManyChecksInAllRoomsOfBooking`: iki odalı, bugün başlayan rezervasyon → iki kayıt `CHECKED_IN`, iki `CHECK_IN` değişiklik kaydı.
  - `checkInManyIsAllOrNothing`: biri yarın başlıyor → 409, bugün başlayan da `CONFIRMED` kalır.
  - `checkInManyWithStayOfOtherPensionIs404`.
  - `checkInManyRequiresEditor`: VIEWER → 403.
- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula. Tekli `checkIn` mantığını ortak bir özel metoda çıkar, iki uç nokta da onu kullansın. Kilit sırası belirli olsun (kimliğe göre sıralı yükle).
- [ ] **Step 4:** `./mvnw verify` PASS, `openapi.json` ve `schema.d.ts` yenile.
- [ ] **Step 5:** Commit: `feat(backend): check in several stays at once`

### Task 3: Backend: deneme bildirimi ve saat değişince sıfırlama [M9]

**Files:**
- Modify: `backend/src/main/java/com/pansiyonapp/notification/DeviceController.java`, `DeviceService.java`, `DeviceDtos.java`, `NotificationLog.java`, `backend/src/main/java/com/pansiyonapp/pension/PensionService.java`, `backend/src/main/resources/i18n/notifications.properties`
- Test: notification ve pension test paketleri

**Interfaces:**
- Produces:
  - `POST /api/me/devices/test` → `TestPushResponse(int sent, int failed, @Nullable String error)`, operationId `sendTestPush`. Çağıran kullanıcının bütün cihaz token'larına "Deneme bildirimi" / "Bildirimler bu telefonda çalışıyor." gönderir (`PushSender` ile, `notification_log`'a yazılmaz). `error` ilk başarısız biletin Expo hata kodu (örn. `InvalidCredentials`, `DeviceNotRegistered`), yoksa null. Kullanıcının cihazı yoksa 409 `NO_DEVICE`. Expo'ya hiç ulaşılamazsa 503 `PUSH_UNAVAILABLE`. Aynı kullanıcı için 30 saniyede bir: daha sık gelirse 429 `TOO_MANY_REQUESTS`.
  - `NotificationLog.release(UUID pensionId, List<String> kinds, String refKey)`: verilen gün için kayıtları siler.
  - `PensionService.update`: `morningTime` değişti ve yeni saat pansiyonun şimdiki yerel saatinden sonraysa `MORNING` için bugünün kaydı silinir. `eveningTime` için aynısı `EVENING` ve `UNPAID` için. Böylece aynı gün yeni saatte bildirim gider. (Claude'un kararı: eski saatte zaten gönderilmişse o gün ikinci kez gidebilir. Bunu sahip kendisi yaptığı için kabul edildi.)

- [ ] **Step 1: Testleri yaz:**
  - `testPushSendsToAllDevicesOfCaller` (sahte `PushSender` ile iki token; başka kullanıcının token'ına gitmez).
  - `testPushReportsFirstTicketError`: sahte sender bir bileti `InvalidCredentials` ile döner → `failed=1, error="InvalidCredentials"`.
  - `testPushWithoutDeviceIs409`, `testPushTwiceIn30SecondsIs429`.
  - `movingMorningTimeLaterThanNowReleasesTodaysClaim`: sabit `Clock` İstanbul 14:40, bugün gelen bir misafir ve bugünün `MORNING` kaydı var. Sabah saati 14:50'ye alınır → kayıt silinir, `DailyNotifications.run` 14:50'de gönderir.
  - `movingMorningTimeEarlierKeepsClaim`: 14:40'ta saat 09:00'a alınır → kayıt kalır.
  - `releaseUsesPensionLocalDay`: `Clock` = `2026-12-07T21:30:00Z` (İstanbul 8 Aralık 00:30), sıfırlanan kayıt `2026-12-08` günününkidir.
- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula. Hız sınırı bellekte (`ConcurrentHashMap<UUID, Instant>`), `Clock` ile.
- [ ] **Step 4:** `./mvnw verify` PASS, `openapi.json` ve `schema.d.ts` yenile.
- [ ] **Step 5:** Commit: `feat(backend): test push and same-day re-send after time change`

### Task 4: Backend: bildirimlerde oda etiketi [M16]

**Files:**
- Create: `backend/src/main/java/com/pansiyonapp/common/RoomLabels.java`
- Modify: `backend/src/main/java/com/pansiyonapp/notification/NotificationTexts.java`, `notifications.properties` (gerekirse)
- Test: `RoomLabelsTest`, `NotificationTextsTest`

**Interfaces:**
- Produces: `RoomLabels.label(String name): String`, Global Constraints'teki kuralla ("101" → "Oda 101", "A3" → "Oda A3", "Bahçe evi" → "Bahçe evi", baştaki ve sondaki boşluk kırpılır).

- [ ] **Step 1: Testleri yaz:** `RoomLabelsTest` (dört örnek ve `"oda 5"` → `"oda 5"`, yani zaten "Oda" ile başlayan ad değişmez). `NotificationTextsTest`'teki beklenen metinler "Oda 102, Oda 105" biçimine güncellenir.
- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula: bütün bildirim metinlerindeki oda adları `RoomLabels.label`'dan geçer.
- [ ] **Step 4:** `./mvnw verify` PASS.
- [ ] **Step 5:** Commit: `feat(backend): room labels in notification texts`

### Task 5: Mobil: oda etiketi her yerde [M7, M16]

**Files:**
- Create: `mobile/src/stays/roomLabel.ts`, `mobile/src/stays/roomLabel.test.ts`
- Modify: oda adı gösteren her ekran ve yardımcı. Bunu `grep -rn "roomName\|\.name" app src` ile bul: `OccupancyGrid.tsx`, `OccupancySearch.tsx`, `stays/[sid]/index.tsx`, `stays/[sid]/edit.tsx`, `stays/new.tsx`, `today.tsx`, `guests/[gid].tsx`, `settings/rooms.tsx`, `settings/room/[rid].tsx`, `settings/archived-rooms.tsx`, `setup/RoomTiles.tsx`, `conflicts.ts`, `share.ts`. Ayrıca `tr.json`.

**Interfaces:**
- Produces: `roomLabel(name: string): string` (backend `RoomLabels.label` ile aynı kural) ve `bedsLabel(beds: number): string` → `t('rooms.beds', { count })` = "{{count}} kişilik".

- [ ] **Step 1:** `roomLabel.test.ts` yaz: "101" → "Oda 101", "A3" → "Oda A3", "Bahçe evi" → "Bahçe evi", "Oda 5" → "Oda 5", "  7 " → "Oda 7".
- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula ve bütün gösterim yerlerine uygula. Oda adı **girilen** alanlarda (oda düzenleme metin kutusu) ham ad kalır. Yatak sayısı görünen her yerde `bedsLabel` kullanılır. Paylaş metni ve çakışma uyarısı da "Oda 3" yazar.
- [ ] **Step 4:** Mevcut ekran testlerindeki beklenen metinleri güncelle. `typecheck && lint && test` PASS.
- [ ] **Step 5:** Commit: `feat(mobile): show rooms as "Oda N" everywhere`

### Task 6: Mobil: Stepper, NightsPicker, TimeField [M8, M14, M22]

**Files:**
- Create: `mobile/src/ui/Stepper.tsx`, `mobile/src/ui/NightsPicker.tsx`, `mobile/src/ui/TimeField.tsx`, `mobile/src/ui/inputs.test.tsx`
- Modify: `tr.json`

**Interfaces:**
- Produces:
  - `Stepper({ value: number; min: number; max: number; onChange(n: number): void; label: string; format?(n: number): string })`: `−` ve `+` düğmeleri (en az 44×44 dokunma alanı), arada değer. Sınırda düğme devre dışı. Erişilebilirlik: `accessibilityRole="adjustable"`, `accessibilityValue`, `onAccessibilityAction` ile increment/decrement.
  - `NightsPicker({ checkIn: string; nights: number; onChange(nights: number): void; max: number })`: `1 gece`, `2`, `3`, `5`, `7` çipleri, bir `Stepper` ve altında hesaplanan çıkış tarihi ("Çıkış: 12 Aralık Cuma"). Seçili çip işaretli (`accessibilityState.selected`).
  - `TimeField({ label: string; value: string /* 'HH:mm' */; onChange(v: string): void; error?: string })`: dokununca işletim sisteminin saat seçicisi açılır. Android'de `DateTimePickerAndroid.open({ mode: 'time', is24Hour: true })`, iOS'ta `DateField.tsx`'teki desenle. Klavye açılmaz.

- [ ] **Step 1: Testleri yaz** (`inputs.test.tsx`):
  - Stepper: `+` ile 2 → 3, `max`'ta `+` devre dışı, `min`'de `−` devre dışı.
  - NightsPicker: checkIn `2026-12-07`, "5" çipine basınca `onChange(5)` ve metin "12 Aralık" içerir.
  - TimeField: değer "08:00" görünür. Android dalında `DateTimePickerAndroid.open` `mode: 'time'` ile çağrılır (mock).
- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula (Context7: `@react-native-community/datetimepicker` time mode).
- [ ] **Step 4:** `typecheck && lint && test` PASS.
- [ ] **Step 5:** Commit: `feat(mobile): stepper, nights picker and native time field`

### Task 7: Mobil: ülke seçimi kalkar, yeni kurulum akışı, kat adları [M2, M3, M4]

**Files:**
- Modify: `mobile/app/onboarding/create.tsx`, `mobile/app/(app)/settings/pension.tsx`, `mobile/app/setup/index.tsx`, `mobile/src/setup/setupMachine.ts` (yeniden yazılır), `mobile/src/setup/RoomTiles.tsx`, `mobile/app/(app)/settings/group/[gid].tsx`, `tr.json`
- Create: `mobile/src/setup/groupNames.ts`, `mobile/src/setup/groupNames.test.ts`
- Delete: `mobile/src/setup/BedChooser.tsx`, ve hiçbir yerde kullanılmıyorsa `countries.ts` ile `countries.test.ts`
- Test: `setupMachine.test.ts` (yeniden), `setup.test.tsx`, `onboarding-create.test.tsx`, `settings-pension.test.tsx`

**Interfaces:**
- Consumes: Task 6 `Stepper`. Backend `CreateGroupRequest(name, rangeStart, rangeEnd, defaultBeds, bedOverrides)` değişmez.
- Produces:
  - `GROUP_PRESETS: string[]` = `['Zemin Kat', '1. Kat', '2. Kat', '3. Kat', '4. Kat', '5. Kat', 'Blok A', 'Blok B', 'Bahçe']`.
  - `normalizeGroupName(raw: string): string`: kırp, çoklu boşluğu teke indir. `^(\d+)\s*\.?\s*kat$` (büyük/küçük harf duyarsız, Türkçe) → `"N. Kat"`. `zemin( kat)?` → `"Zemin Kat"`. Diğerleri: her kelimenin ilk harfi `tr-TR` büyük, kalanı `tr-TR` küçük ("bahçe evi" → "Bahçe Evi", "istasyon" → "İstasyon").
  - Yeni kurulum adımları: `'group'` → `'range'` → `'beds'` → `'next'` (+ `'singleRoom'`, `'done'`).
    - `group`: Var olan grup adları dışındaki `GROUP_PRESETS` çip olarak gösterilir. "Diğer" seçilince metin kutusu açılır, yazılan ad normalize edilir. Normalize ad mevcut bir grubun adıyla aynıysa hata.
    - `range`: "İlk oda numarası" (sayı klavyesi) ve "Oda sayısı" `Stepper` (varsayılan 10, 1–100). Son numara hesaplanır ve gösterilir ("101 – 110").
    - `beds`: Odalar `RoomTiles` ızgarasında. Her kartta `roomLabel`, `Stepper` ile yatak sayısı (varsayılan 2, 1–50). Kaydet'te `defaultBeds = 2`, 2 olmayan kartlar `bedOverrides`'a yazılır.
    - `next`: "Başka kat ekle" / "Tek oda ekle" / "Bitir".
  - Onboarding: ülke listesi kalkar, istek her zaman `countryCode: 'TR'`, `timezone: 'Europe/Istanbul'` gönderir. Pansiyon ayarlarında ülke/saat dilimi alanı da kalkar (backend alanları durur).
  - Grup ayarındaki ad değişikliği de aynı çip + "Diğer" seçiciyi ve `normalizeGroupName`'i kullanır.

- [ ] **Step 1: Testleri yaz:**
  - `groupNames.test.ts`: "2.KAT", "2. kat", " 2 kat " → "2. Kat". "zemin" → "Zemin Kat". "bahçe evi" → "Bahçe Evi". "istasyon" → "İstasyon".
  - `setupMachine.test.ts`: preset seç → range. Başlangıç 101, sayı 10 → isimler 101..110. Mevcut "105" ile çakışma → `ERR_RANGE_CLASH`. 103'ün yatağı 3, diğerleri 2 → `toCreateGroupRequest` = `{ defaultBeds: 2, bedOverrides: { '103': 3 } }`. Mevcut grup "2. Kat" iken Diğer'e "2.kat" yazılırsa hata. Back geçmişi çalışır.
  - `onboarding-create.test.tsx`: ülke seçeneği görünmez, istek gövdesi `countryCode: 'TR'`, `timezone: 'Europe/Istanbul'`.
  - `setup.test.tsx`: uçtan uca, bir kat kurulur, istek gövdesi doğru.
- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula. Android geri tuşu bir önceki adıma döner (mevcut davranış korunur).
- [ ] **Step 4:** `typecheck && lint && test` PASS.
- [ ] **Step 5:** Commit: `feat(mobile): simpler setup with floor presets and bed steppers; drop country`

### Task 8: Mobil: yeni rezervasyon ve düzenleme formu [M6, M13, M14, M22]

**Files:**
- Modify: `mobile/app/(app)/stays/new.tsx`, `mobile/app/(app)/stays/[sid]/edit.tsx`, `mobile/app/(app)/guests/[gid].tsx` (telefon alanı), `mobile/src/stays/dates.ts`, `mobile/src/stays/phone.ts`, `tr.json`
- Test: `dates.test.ts`, `phone.test.ts`, `booking-new.test.tsx`, `stay-edit.test.tsx`, `guest-detail.test.tsx`

**Interfaces:**
- Consumes: Task 6 `Stepper`, `NightsPicker`, `TimeField`.
- Produces:
  - `defaultOptionExpiry(timeZone: string, checkIn: string, now?: Date): string` (eski imzanın yerine). Kural: aday A = yarın 18:00, aday B = geliş günü 12:00. Sonuç daha erken olanıdır. Sonuç `now`'dan önce ya da eşitse: bugün 18:00 `now`'dan sonraysa o, değilse `now + 2 saat`, bir sonraki çeyrek saate yuvarlanmış. Hepsi pansiyonun saat diliminde.
  - `optionEndsAfterArrival(optionIso: string, checkIn: string, timeZone: string): boolean`: opsiyon bitişinin yerel günü `checkIn`'den sonraysa true. Formda engellemeyen bir uyarı gösterir: "Opsiyon, misafirin geliş gününden sonra bitiyor."
  - `phoneProblem(text: string, countryCode: string): 'tooShort' | 'invalid' | null` (`libphonenumber-js`, Context7'ye bak). Boş metin null döner (telefon isteğe bağlı).
  - `formatPhoneInput(text: string, countryCode: string): string`: `AsYouType` ile "0532 123 45 67" biçimi.
  - Formda telefon: `keyboardType="phone-pad"`, yazarken biçimlenir. Hata alanın altında görünür: rakam sayısı ulusal numara uzunluğuna ulaştığında ya da alan odaktan çıktığında. Kaydet'e basmayı beklemez. Hata varken Kaydet devre dışıdır.
  - Gece sayısı `NightsPicker` ile (çıkış tarihi alanının yerine). "Tarih seç" bağlantısı yine `DateField` ile çıkış tarihini seçtirir. Kişi sayısı (oda başına) `Stepper` (1 ile odanın yatak sayısı + 2 arası).
  - Opsiyon bitişi: gün `DateField` ile, saat `TimeField` ile. Varsayılan `defaultOptionExpiry(tz, checkIn)`. Geliş tarihi değişince varsayılan yeniden hesaplanır (kullanıcı elle değiştirmediyse).
  - Klavye açıldığında yazılan alan görünür kalır (`KeyboardAvoidingView` ya da `ScrollView` + `automaticallyAdjustKeyboardInsets`, Context7'ye bak).

- [ ] **Step 1: Testleri yaz:**
  - `dates.test.ts`, hepsi `Europe/Istanbul`:
    - now 7 Aralık 10:00 yerel, checkIn 10 Aralık → 8 Aralık 18:00.
    - now 7 Aralık 10:00, checkIn 8 Aralık → 8 Aralık 12:00.
    - now 7 Aralık 10:00, checkIn 7 Aralık → 7 Aralık 18:00.
    - now 7 Aralık 19:10, checkIn 7 Aralık → 7 Aralık 21:15.
    - now `2026-12-07T21:30:00Z` (yerel 8 Aralık 00:30), checkIn 8 Aralık → 8 Aralık 12:00.
  - `optionEndsAfterArrival`: 9 Aralık 10:00, checkIn 8 Aralık → true. 8 Aralık 23:00 → false.
  - `phone.test.ts`: "0532 123 45" → `tooShort`. "0532 123 45 67" → null. "1234567890" → `invalid`. "" → null. `formatPhoneInput("05321234567","TR")` → "0532 123 45 67".
  - `booking-new.test.tsx`: geçersiz telefon yazınca hata metni Kaydet'e basmadan görünür. "5" çipiyle çıkış = checkIn + 5. Bugün gelen opsiyonlu rezervasyonda gönderilen `optionExpiresAt` yarın değil bugün 18:00'dir (mock saat 10:00).
  - `stay-edit.test.tsx` ve `guest-detail.test.tsx`: aynı telefon hatası canlı görünür.
- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula. `defaultOptionExpiry`'nin eski çağrılarını yeni imzaya geçir.
- [ ] **Step 4:** `typecheck && lint && test` PASS.
- [ ] **Step 5:** Commit: `feat(mobile): live phone check, nights chips, steppers and smarter option default`

### Task 9: Mobil: ayarlar (bildirim saatleri, deneme bildirimi, davet kodları) [M8, M9, M12]

**Files:**
- Modify: `mobile/app/(app)/settings/pension.tsx`, `mobile/app/(app)/settings/personal.tsx`, `mobile/app/(app)/settings/team.tsx`, `tr.json`
- Delete: `mobile/src/settings/timeField.ts` ve testi (kullanılmıyorsa)
- Test: `settings-pension.test.tsx`, `personal.test.tsx`, `team.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`listInvites`, `revokeInvite`), Task 3 (`sendTestPush`), Task 6 `TimeField`.
- Produces:
  - Pansiyon ayarları: sabah ve akşam saatleri `TimeField`.
  - Kişisel: "Deneme bildirimi gönder" düğmesi. Sonuç metni şöyle:
    - `sent > 0 && failed == 0` → "Gönderildi. Birkaç saniye içinde gelmeli."
    - `failed > 0` → "Gönderilemedi: {{error}}"
    - 409 `NO_DEVICE` → "Bu telefon bildirim için kayıtlı değil. Bildirim iznini açıp uygulamayı yeniden aç."
    - 429 → "Biraz bekleyip tekrar dene."
  - Ekip: "Aktif davet kodları" listesi (`listInvites` sorgusu). Her satırda kod, rol ("Düzenleyebilir" / "Sadece görüntüler"), "{{date}} tarihine kadar", **Paylaş** ve **İptal et** (onay sorulur, sonra `revokeInvite`). Kod oluşturunca liste yenilenir. Rol seçmek artık kodu kaybettirmez. Liste boşsa "Aktif davet kodu yok".

- [ ] **Step 1: Testleri yaz:**
  - `team.test.tsx`: iki aktif kod listelenir. Rol değiştirince liste aynen kalır. Kod oluşturunca `listInvites` yeniden çağrılır. İptal et → onay → DELETE çağrılır ve satır kalkar.
  - `personal.test.tsx`: düğmeye basınca POST `/api/me/devices/test`. Yanıt `{sent:0, failed:1, error:'InvalidCredentials'}` → "Gönderilemedi: InvalidCredentials". 409 → kayıtlı değil metni.
  - `settings-pension.test.tsx`: saat alanı metin kutusu değil. Seçiciden 14:50 dönünce PATCH gövdesinde `morningTime: '14:50'`.
- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `typecheck && lint && test` PASS.
- [ ] **Step 5:** Commit: `feat(mobile): time pickers, test push and active invite list in settings`

### Task 10: Mobil: rezervasyon detayı (kapora satırı, toplu giriş penceresi) [M17, M20]

**Files:**
- Create: `mobile/src/stays/CheckInSheet.tsx`, `mobile/src/stays/checkInTargets.ts`, `mobile/src/stays/checkInTargets.test.ts`
- Modify: `mobile/app/(app)/stays/[sid]/index.tsx`, `tr.json`
- Test: `stay-detail.test.tsx`

**Interfaces:**
- Consumes: Task 2 `checkInStays`, Task 6 `TimeField` (opsiyon uzatma saati).
- Produces:
  - `checkInTargets(rooms: { stayId: string; roomName: string; status: Status; checkIn: string }[], today: string): { stayId: string; roomName: string }[]`: `CONFIRMED` ya da `OPTION` olan ve `checkIn <= today` olan odalar.
  - `CheckInSheet({ visible; targets; initiallyChecked: string[]; onConfirm(stayIds: string[]): void; onClose(): void })`: alttan açılan pencere. Her oda tik kutusu (`roomLabel`), varsayılan hepsi seçili. "Tamam" en az bir seçimle etkin.
  - Detayda "Geldi": `checkInTargets` (bu kayıt + kardeşler) 1 tane ise doğrudan `checkInStays([sid])`, daha fazlaysa `CheckInSheet` açılır.
  - Kapora satırı: `pension.depositTracking` açıksa her durumda (iptal hariç) görünür: "Kapora: Alınmadı" ya da "Kapora: ₺1.500". Yetkili kullanıcıda yanında "Ekle" / "Değiştir". Dokununca küçük bir pencerede "Kapora alındı" anahtarı ve tutar (sayı klavyesi) açılır, `PATCH` ile `version` gönderilerek kaydedilir (`buildStayPatch` desenini kullan). Görüntüleyen satırı görür, düğmeyi görmez.
  - Opsiyon uzatmada saat `TimeField`.

- [ ] **Step 1: Testleri yaz:**
  - `checkInTargets.test.ts`: yarın başlayan ve iptal edilen hariç tutulur.
  - `stay-detail.test.tsx`:
    - Tek odalı → Geldi doğrudan `POST .../stays/check-in` `{stayIds:[sid]}`.
    - İki odalı → pencere açılır, ikinci oda tiki kaldırılır, Tamam → `{stayIds:[sid]}`.
    - Kapora takibi açık, kapora yok → "Kapora: Alınmadı" ve "Ekle". Kaydet → PATCH gövdesinde kapora alanları ve `version`.
    - VIEWER düğmeyi görmez.
- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `typecheck && lint && test` PASS.
- [ ] **Step 5:** Commit: `feat(mobile): deposit row and multi-room check-in on stay detail`

### Task 11: Mobil: Bugün sekmesi (Gelecekler | Çıkacaklar) [M18, M19, M20]

**Files:**
- Modify: `mobile/app/(app)/(tabs)/today.tsx`, `mobile/src/notifications/notificationTarget.ts`, `mobile/src/notifications/useNotificationRouting.ts`, `tr.json`
- Test: `today.test.tsx`, `notificationTarget.test.ts`

**Interfaces:**
- Consumes: Task 10 `CheckInSheet`, `checkInTargets`. Task 2 `checkInStays`.
- Produces:
  - Üstte iki parçalı seçici: **Gelecekler** | **Çıkacaklar** (`accessibilityRole="tab"`, seçili olan `selected`).
    - Gelecekler: dikkat bölümü (gecikmiş gelişler, süresi dolmuş opsiyonlar) en üstte, sonra bugün gelecekler.
    - Çıkacaklar: yarın çıkacaklar, ödenmemişler üstte.
  - Rota parametresi `section=arrivals|departures` hangi parçanın açılacağını belirler. Bildirim yönlendirmesi: sabah → `arrivals`, akşam ve ücret → `departures`.
  - Çıkacaklarda `CONFIRMED` ya da `OPTION` olan kayıt "⚠ Geldi olarak işaretlenmemiş" notu ve **Geldi** düğmesiyle görünür. **Ödeme alındı** düğmesi her durumda kalır (kullanıcının kararı: gelmeden ödeme alınabilir).
  - Geldi: aynı `bookingId`'ye sahip ve listede görünen odalardan `checkInTargets` 1 tane ise doğrudan gönderilir, daha fazlaysa `CheckInSheet` açılır.

- [ ] **Step 1: Testleri yaz:**
  - `today.test.tsx`: varsayılan Gelecekler. Çıkacaklar'a geçilince yarın çıkanlar görünür. `section=departures` parametresiyle açılınca Çıkacaklar seçili. Çıkacaklarda `CONFIRMED` kayıt uyarı metnini ve Geldi düğmesini gösterir. Aynı rezervasyonun bugün gelen iki odası → Geldi → pencere.
  - `notificationTarget.test.ts`: `MORNING` → `section=arrivals`, `EVENING`/`UNPAID` → `section=departures`.
- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `typecheck && lint && test` PASS.
- [ ] **Step 5:** Commit: `feat(mobile): split Today into arrivals and departures`

### Task 12: Mobil: sekmeler hep görünür, formlar tam ekran pencere [M21]

**Files:**
- Modify/Move: `mobile/app/(app)/_layout.tsx`, `mobile/app/(app)/(tabs)/_layout.tsx`, detay ekranlarının dosya yerleri (`stays/[sid]/index.tsx`, `guests/[gid].tsx`, `settings/*`), `mobile/src/notifications/notificationTarget.ts`, `router.push` çağrıları
- Test: rota testleri ve etkilenen ekran testleri

**Interfaces:**
- Produces:
  - Her sekmenin kendi `Stack`'i var. Detay ekranları (rezervasyon detayı, misafir detayı, ayar alt sayfaları) sekmenin içinde açılır ve alttaki sekme çubuğu görünür kalır. Rezervasyon ve misafir detayı Doluluk, Bugün ve Misafirler sekmelerinin üçünden de açılabilir: Expo Router paylaşılan rotalar (dizi sözdizimi `(occupancy,today,guests)`) ya da yeniden dışa aktarma (Context7: "shared routes", "Stack inside tabs"). Birini seç ve plan sonundaki notlara yaz.
  - Formlar (`stays/new`, `stays/[sid]/edit`, `settings/room/new`) sekmelerin üstünde `presentation: 'fullScreenModal'` ile açılır. Başlıkta solda "Vazgeç", formun altında Kaydet. Değişiklik varsa Vazgeç onay sorar ("Değişiklikler kaydedilmeyecek").
  - Bildirime dokununca açılan rotalar yeni yollarla çalışır (soğuk açılış dahil).

- [ ] **Step 1: Testleri yaz:** rezervasyon detayına Doluluk'tan ve Bugün'den gidilince sekme çubuğu görünür (`expo-router/testing-library` `renderRouter` ile). `stays/new` modal olarak açılır ve sekme çubuğu yok. Değişiklik yapılmış formda Vazgeç → onay. `notificationTarget` yeni yolları döner.
- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula. Bütün `router.push`/`Link` yollarını güncelle (`grep -rn "router\.\(push\|replace\|navigate\)\|href=" app src`).
- [ ] **Step 4:** `typecheck && lint && test` PASS.
- [ ] **Step 5:** Commit: `feat(mobile): keep tab bar on detail screens, forms as full-screen modals`

### Task 13: FCM (Android push) ve yeni APK (ana oturumda, kullanıcıyla)

Bu task alt ajana verilmez. Panel adımlarını kullanıcı yapar.

**Files:**
- Create: `mobile/google-services.json` (kullanıcı Firebase'den indirir. Expo dokümanına göre içinde sadece herkese açık kimlikler var ve commit'lenebilir.)
- Modify: `mobile/app.json` (`android.googleServicesFile: "./google-services.json"`), `docs/canliya-cikis.md` (yeni alt bölüm: "5.1 Android bildirimleri (FCM)"), `.gitignore` (servis hesabı anahtarı JSON'u, örn. `*-firebase-adminsdk-*.json`)

- [ ] **Step 1:** Kullanıcı: Firebase konsolunda proje açar (mevcut Google Cloud projesi `pansiyon` seçilebilir), Android uygulaması `com.pansiyonapp.app` ekler, `google-services.json`'ı indirir.
- [ ] **Step 2:** Kullanıcı: Firebase > Proje ayarları > Hizmet hesapları > yeni özel anahtar. `eas credentials -p android` > `preview` > Google Service Account > FCM V1 > yükle. Anahtar dosyası depoya girmez, yükledikten sonra silinir.
- [ ] **Step 3:** `app.json`, `.gitignore`, rehber güncellenir. `npm test` (app-config testi) PASS. Commit ve push.
- [ ] **Step 4:** Plan 7'nin mobil değişiklikleri `main`de iken yeni APK: `eas build -p android --profile preview`. Kullanıcı kurar.
- [ ] **Step 5:** Doğrulama: Ayarlar > Kişisel > "Deneme bildirimi gönder" → telefona bildirim gelir. `ILERLEME.md` güncellenir.

---

## Plan 8'e kalanlar (tasarım, bu planda yapılmaz)

[M1, M5] baştan görsel tasarım (önce taslak, kullanıcı onayı), [M4.2] tabloda 5 gün ve iki satırlı gün başlığı, [M10] sekme simgeleri, [M10.1] sabit sol sütun ve tam şerit kat başlığı, [M11] kutularda misafir adının ilk harfleri ve dokununca önizleme, [M15] durum renkleri ve renk açıklaması.

## Uygulama notları

- **Task 12, gezinme yapısı:** Expo Router paylaşılan rotaları, dizi sözdizimiyle seçildi (yeniden dışa aktarma değil). `app/(app)/(tabs)/(occupancy,today,guests)/` altında tek bir `_layout.tsx` (Stack) ile `stays/[sid]/index.tsx` ve `guests/[gid].tsx` var. Expo Router bunları her sekme grubu için ayrı ayrı oluşturur, sekme kökleri `(occupancy)/occupancy.tsx`, `(today)/today.tsx`, `(guests)/guests.tsx`. Ayarlar sekmesi `(tabs)/settings/` altında kendi Stack'i ile. Neden: SDK 58 dokümanında anlatılan yol bu, dosyalar tek kopya kalıyor, URL'ler değişmedi (`/occupancy`, `/stays/S`, `/settings/team`...). Uygulama içinden açılan detay, bulunulan sekmede açılır. Sekmesi olmayan bağlantı (bildirim) sekmeyi yolda belirtir: `/(today)/stays/S`. Formlar (`stays/new`, `stays/[sid]/edit`, `settings/room/new`) `(app)` Stack'inde `fullScreenModal` olarak sekmelerin üstünde açılır.
- **Task 12, bildirim ve açık form:** Bir form açıkken bildirime dokunulursa form sormadan kapanır ve bildirimin ekranı açılır (bilinçli karar). Bugün bildirimleri (sabah, akşam, ücret) yeni bir Bugün ekranı eklemez: Bugün sekmesi ilk ekranına döner ve o ekran bölümü değiştirir.
