# Plan 4: Mobil Temel: Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `mobile/` altında, backend'e bağlanan, girişi (Google + sadece geliştirmede test girişi), açılış kontrollerini (minimum sürüm, pansiyon seçimi), ilk kurulum akışını, ayarları (pansiyon, gruplar, odalar, ekip, kişisel) ve push kaydını yapan, testlerle doğrulanmış bir Expo uygulaması. Rezervasyon ekranları (doluluk, form, detay, misafirler, Bugün) Plan 5'tedir; bu planda o sekmeler boş yer tutuculardır.

**Architecture:** Expo Router ile dosya tabanlı ekranlar. Sunucu verisi TanStack Query ile; API tipleri `backend/openapi.json`'dan `openapi-typescript` ile üretilir, istekler `openapi-fetch` ile yapılır. Kimlik, token yenileme ve "tekrar dene" kuralları tek bir `authFetch` fonksiyonundadır (ekranlar bunları bilmez). Ekran mantığı (açılış yönlendirmesi, kurulum soruları, sürüm karşılaştırma, bildirim yönlendirmesi) saf TypeScript fonksiyonlarındadır ve birim testleriyle sınanır; ekranlar bu fonksiyonları çağıran ince katmandır. Backend'de sadece sözleşme iyileştirmeleri ve küçük bir kurulum değişikliği yapılır.

**Tech Stack:** Expo (en güncel kararlı SDK, `create-expo-app` default şablonu), TypeScript strict, Expo Router, @tanstack/react-query, openapi-typescript + openapi-fetch, i18next + react-i18next, expo-secure-store, expo-notifications, expo-device, expo-constants, @react-native-community/netinfo, @react-native-google-signin/google-signin, jest-expo + @testing-library/react-native. Backend: Spring Boot 4.2.0, springdoc 3.2.1 (yeni bağımlılık yok; `@Nullable` için Spring'in zaten getirdiği `org.jspecify` kullanılır).

**Spec:** `docs/superpowers/specs/2026-12-03-pansiyon-rezervasyon-design.md` (özellikle 4, 5.1, 5.2, 5.9, 5.11, 5.12, 5.13, 6.2, 6.5). Önceki planlar: `docs/superpowers/plans/2026-12-03-plan-1-backend-temeli.md`, `…-plan-2-rezervasyon-cekirdegi.md`, `…-plan-3-zamanlayici-ve-bildirimler.md`.

## Global Constraints

- Backend kuralları (Plan 1–3 Global Constraints) aynen geçerlidir. Backend'e dokunan her task sonunda `cd backend && ./mvnw verify` yeşil ve `backend/openapi.json` güncel commit'lenmiş olmalı.
- Mobil kütüphaneler `npx expo install` ile kurulur (SDK ile uyumlu sürüm seçsin diye). Windows'ta dev bağımlılıkları: `npx expo install <paket> "--" --dev`. Her kütüphanenin API'si kod yazılmadan önce Context7 ile doğrulanır (CLAUDE.md Kural 2).
- Mobil her task sonunda `cd mobile && npm run typecheck && npm run lint && npm test` yeşil.
- **Metin koda gömülmez:** Bütün arayüz metinleri `mobile/src/i18n/tr.json`'dan gelir (`t('...')`). ESLint `react-native/no-raw-text` kuralı açıktır. Hata kodlarının metni `errors.<CODE>` anahtarındadır, bilinmeyen kod `errors.UNKNOWN`.
- **Erişilebilirlik:** `allowFontScaling={false}` ve sabit yükseklikli metin kutuları yasaktır (ESLint `no-restricted-syntax` ile `allowFontScaling` false engellenir). Renkler `useColorScheme()`'e göre `src/theme`'den gelir; karanlık ve aydınlık tema desteklenir. Durum renkleri ve işaretleri spec 5.3 tablosuna uyar (bu planda sadece sabitler tanımlanır).
- **Sadece çevrimiçi:** Önbellek diske yazılmaz (TanStack Query persist yok). İnternet yoksa üstte kalıcı "İnternet bağlantısı yok" bandı. Kaydetme başarısız olursa form içeriği kaybolmaz.
- **Token'lar** sadece `expo-secure-store`'da tutulur, hiçbir yere loglanmaz. Erişim token'ı başlığa `Authorization: Bearer …` olarak konur.
- **Yenileme token'ı her kullanımda değişir ve eski token ikinci kez kullanılırsa backend bütün oturumları kapatır.** Bu yüzden aynı anda en fazla bir yenileme isteği uçuşta olabilir (single-flight).
- **Test girişi canlıda yoktur:** `src/auth/devLogin.ts` sadece `if (__DEV__)` dalından `require` edilir; `/api/auth/dev` openapi.json'da olmadığı için elle yazılır. Release derlemede bu dal ölü koddur.
- **Ortam:** API adresi `EXPO_PUBLIC_API_URL`, Google web client ID'si `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`; `mobile/.env.local`'da durur (git'e girmez), `mobile/.env.example` commit'lenir. Gizli anahtar mobil koda konmaz.
- Uygulama kimliği: Android paketi ve iOS bundle id `com.pansiyonapp.app`, URL şeması `pansiyon`. Uygulama adı geçici olarak "Pansiyon" (spec 7: ad sonra belirlenecek).
- Rol adları API'deki gibi `OWNER` / `EDITOR` / `VIEWER`; ekranda `roles.OWNER` vb. çeviri anahtarlarıyla gösterilir. Yetki gizlemesi sadece görüntüdür, karar backend'dedir.

## Bu planda Claude'un verdiği kararlar (kullanıcı itiraz edebilir)

1. **API istemcisi:** `openapi-typescript` (sadece tip üretir) + `openapi-fetch` (küçük, çalışma zamanı kodu yok denecek kadar az). Büyük kod üreten araçlar (orval, openapi-generator) seçilmedi: üretilen kod okunmaz ve mobil tarafta yeni olan geliştiriciye ek kavram yükler.
2. **Yanıt şemalarında `required`:** Backend'de yanıtlarda kullanılan bütün alanlar `required` işaretlenir; `null` olabilen alanlar `@Nullable` (jspecify) ile işaretlenir ve şemada `["…", "null"]` tipine çevrilir. Böylece mobilde `pension.locationUrl` `string | null`, `pension.name` `string` olur.
3. **Hata şeması:** Her işleme `default` yanıt olarak `Problem` şeması (`application/problem+json`) eklenir: `code` zorunlu, çakışma ayrıntıları (`conflicts`, `freeRooms`, `options`, `names`, `stays`) isteğe bağlı.
4. **Tekrar deneme:** `409 CONCURRENT_UPDATE` (backend hiçbir şey yazmadan geri aldı) bütün isteklerde otomatik ve **bir kez** tekrar denenir. `409 STAY_CHANGED` (kaydı yeniden okumak gerekir) kalış ekranlarıyla birlikte Plan 5'e kalır; bu planda o kodu üreten ekran yoktur.
5. **Google girişi:** `@react-native-google-signin/google-signin` (Expo'nun önerdiği). Expo Go'da çalışmaz; Expo Go'da Google düğmesi "Bu sürümde Google girişi yok" der, geliştirme test girişiyle yapılır. Gerçek Google girişi development build ya da APK ile denenir.
6. **Grupsuz pansiyon:** Kurulumda grup adı boş bırakılabilir. Backend aralık isteğinde `name` boşsa yeni grup açmaz, odaları pansiyonun varsayılan grubuna ekler (spec 5.2: "grup kullanmak zorunlu değil").
7. **Ülke ve saat dilimi:** Kurulumda kısa bir ülke listesi (`src/setup/countries.ts`: TR, DE, NL, GB, FR, AT, CH, GR, BG, CY, AZ, US) ve her birinin ana saat dilimi. Varsayılan Türkiye / `Europe/Istanbul`. Birden çok saat dilimi olan ülkede (US) cihazın saat dilimi o ülkenin listesindeyse o, değilse ilk seçenek kullanılır. Saat dilimi ayarlardan sonra değiştirilebilir.
8. **Seçili pansiyon** `expo-secure-store`'da `activePensionId` anahtarıyla hatırlanır. Hatırlanan pansiyon artık üyelikler arasında yoksa (çıkarıldı, silindi) seçim silinir ve kullanıcı yeniden yönlendirilir; tek üyelik varsa o otomatik seçilir.
9. **Push kaydı:** Giriş yapılınca ve izin verilince token `PUT /api/me/devices` ile kaydedilir; çıkışta önce `unregister`, sonra `logout`. Expo Go ve emülatörde, ya da EAS `projectId` yoksa kayıt sessizce atlanır. İzin reddedilirse tekrar sorulmaz, Ayarlar > Kişisel'de "Bildirim izni kapalı" satırı ve sistem ayarlarını açan düğme görünür.
10. **Bildirime dokununca:** `MORNING` → `/today?section=arrivals`, `EVENING` ve `UNPAID` → `/today?section=departures`, `OPTION_EXPIRED` → `/stays/<stayId>`. Bildirim başka bir pansiyona aitse önce o pansiyon seçilir. Kullanıcı o pansiyonun üyesi değilse (çıkarılmış) bildirim yok sayılır.
11. **Ekran kitaplığı yok:** Hazır UI kütüphanesi kurulmaz; birkaç küçük ortak bileşen (`Button`, `TextField`, `Screen`, `ErrorText`, `ListRow`) `src/ui/` altında yazılır. Sebep: bağımlılık ve öğrenme yükü az, görünüm tamamen bizde.
12. **Minimum sürüm** `app.json`'daki `version` (`expo-constants` → `expoConfig.version`) ile `/api/config`'in `minSupportedVersion`'ı sayısal olarak (`1.10.0 > 1.9.0`) karşılaştırılır. `/api/config`'e ulaşılamazsa uygulama engellenmez (bağlantı bandı zaten görünür).

## Kullanıcının yapacakları (plan bunları beklemez)

- **Expo hesabı** (ücretsiz) açıp `cd mobile && npx eas init` çalıştırmak: `projectId` push token ve EAS derlemesi için gerekir. Yapılana kadar push kaydı atlanır, uygulama geri kalan her şeyde çalışır.
- **Google Cloud OAuth istemcileri** (ücretsiz): Android (paket `com.pansiyonapp.app` + SHA-1), iOS ve Web client ID'leri. Web client ID mobilde `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, hepsi backend'de `GOOGLE_CLIENT_IDS`. Yapılana kadar giriş test girişiyle yapılır.

## Review Focus

1. **Aynı anda iki 401:** Ekran açılırken üç istek birden 401 alırsa tek bir `/api/auth/refresh` gitmeli, üçü de yeni token'la bir kez tekrar edilmeli. İki yenileme giderse backend bütün oturumları kapatır ve kullanıcı sebepsiz çıkış yapar (Task 3 `concurrent401sShareOneRefresh`).
2. **İnternet yokken kaydetme:** Kurulumda ya da ayarlarda "Kaydet"e basılırken bağlantı yoksa form temizlenmemeli, net bir "İnternet bağlantısı yok, kaydedilmedi" mesajı çıkmalı ve tekrar basınca kaydedebilmeli (Task 3 `networkFailureBecomesNetworkError`, Task 7 `offlineSaveKeepsWizardState`).
3. **Hatırlanan pansiyon kaybolursa:** Kullanıcı ekipten çıkarıldıysa ya da pansiyon silindiyse uygulama boş ekranda ya da 404 döngüsünde kalmamalı; seçim ekranına ya da "Pansiyonumu oluştur / Davet kodum var" ekranına gitmeli (Task 5 `resolveStartRoute` testleri, Task 9 `leavingClearsActivePension`).
4. **Kurulumda çakışan aralık:** 2. kat 201–211 girilirken 205 zaten varsa (ya da 1. kat 101–110 ile çakışan 105–115 girilirse) kullanıcı göndermeden önce hangi odaların çakıştığını görmeli; yine de 409 `ROOM_NAME_TAKEN` gelirse aynı mesaj gösterilmeli (Task 7 `rangeClashesShownBeforeSend`, `serverClashShowsNames`).
5. **Başka pansiyonun bildirimi:** İki pansiyonu olan kullanıcı A'dayken B'nin sabah bildirimine dokunursa B seçilmeli ve B'nin Bugün ekranı açılmalı; B'den çıkarıldıysa hiçbir şey olmamalı (Task 11 `notificationTarget` testleri).

---

### Task 1: Backend: mobil için OpenAPI sözleşmesi

**Files:**
- Create: `backend/src/main/java/com/pansiyonapp/common/OpenApiContractCustomizer.java`, `backend/src/main/java/com/pansiyonapp/common/ProblemSchema.java`
- Modify: `backend/src/main/java/com/pansiyonapp/common/OpenApiConfig.java`, `null` dönebilen yanıt record'ları (`PensionDto.locationUrl`, `StayDto`/`StayDetail`/`OccupancyStay`/`TodayItem` gibi kayıtlardaki opsiyon bitişi, iptal nedeni, kapora, not, son değişiklik vb.; hangileri olduğu servis kodundan bulunur), `backend/src/test/java/com/pansiyonapp/OpenApiContractTest.java`, `.github/workflows/backend.yml`, `backend/openapi.json`

**Interfaces:**
- Produces (openapi.json'da, Task 3 bunlara dayanır):
  - Bir 2xx yanıttan ulaşılabilen ve hiçbir `requestBody`'den ulaşılamayan her şemada, `null` olamayan bütün özellikler `required` listesindedir. `null` olabilen özelliğin tipi `["<tip>", "null"]`'dur (`$ref` ise `anyOf: [{$ref}, {type: "null"}]`).
  - `components.schemas.Problem`: `type`, `title`, `status` (int), `detail`, `instance`, `code` (string, required), isteğe bağlı `conflicts`, `freeRooms`, `options`, `names` (string[]), `stays`. Dizi elemanları gerçek Java tiplerinden ya da `Map` anahtarlarından (`StayConflicts`, `RoomService.futureStays`) çıkarılmış şemalardır.
  - Her işlemin `responses.default`'u: `application/problem+json` → `#/components/schemas/Problem`.

- [ ] **Step 1: Başarısız testleri `OpenApiContractTest`'e ekle.**

```java
@Test void responseFieldsAreRequiredUnlessNullable()
    // PensionDto.required ⊇ [id,name,countryCode,timezone,morningTime,eveningTime,depositTracking,myRole]
    // PensionDto.required ∌ locationUrl; PensionDto.properties.locationUrl.type == ["string","null"]
    // MeDto.required ⊇ [id,name,email,memberships]
    // CreateGroupRequest.required == [defaultBeds,name,rangeEnd,rangeStart] (istek şemalarına dokunulmaz; Task 2 name'i değiştirir)
@Test void nullsAppearOnlyInNullableFields()
    // Bir pansiyon kur (locationUrl yok), opsiyonlu + iptal edilmiş + kaporasız kalışlar oluştur;
    // GET getMe, getPension, getStructure, listMembers, getToday, getOccupancy, getStay, getGuest yanıtlarını
    // şemaya göre gez: JSON'da null olan her alanın şemadaki tipi "null" içermeli; required her alan JSON'da bulunmalı.
@Test void everyOperationHasProblemDefault()
    // her operation.responses.default.content['application/problem+json'].schema.$ref == '#/components/schemas/Problem'
@Test void problemSchemaDescribesConflicts()
    // Problem.required == [code]; Problem.properties ⊇ [conflicts, freeRooms, options, names, stays]
```

- [ ] **Step 2:** `./mvnw verify -Dtest=OpenApiContractTest` çalıştır. Beklenen: yeni testler FAIL.
- [ ] **Step 3:** `@Nullable` (`org.jspecify.annotations.Nullable`) işaretlerini koy; `PropertyCustomizer` ile `@Nullable` bileşenin şemasına `null` tipini ekle; `OpenApiCustomizer` ile yanıt şemalarının `required` listesini ve `Problem`/`default` yanıtını ekle. Springdoc API'lerini Context7 ile doğrula.
- [ ] **Step 4:** `.github/workflows/backend.yml`'a verify'dan sonra `git diff --exit-code backend/openapi.json` adımı ekle (adım adı: "openapi.json güncel mi").
- [ ] **Step 5:** `./mvnw verify` çalıştır. Beklenen: PASS (366 + yeni testler). `openapi.json` değişikliğini incele: istek şemalarının `required` listeleri değişmemiş olmalı.
- [ ] **Step 6: Commit** `feat(api): required/nullable response fields, Problem schema, CI contract check`

---

### Task 2: Backend: aralığı varsayılan gruba ekleme

**Files:**
- Modify: `backend/src/main/java/com/pansiyonapp/room/RoomDtos.java` (`CreateGroupRequest.name` artık `@Nullable`, `@NotNull` yok), `backend/src/main/java/com/pansiyonapp/room/RoomService.java`, `backend/src/test/java/com/pansiyonapp/room/…` (mevcut grup testi sınıfı), `backend/openapi.json`, `README.md` (API notu varsa)

**Interfaces:**
- Produces: `POST /api/pensions/{pid}/groups` gövdesinde `name` boş/null ise yeni grup açılmaz, odalar pansiyonun varsayılan (`isDefault`) grubuna, o grubun mevcut odalarının sonuna sıralanarak eklenir. Yanıt `GroupWithRooms`: `group` varsayılan grup, `rooms` sadece yeni eklenen odalar. Durum kodu yine 201. Diğer bütün kurallar (aralık, `RANGE_TOO_LARGE`, `OVERRIDE_OUT_OF_RANGE`, `ROOM_NAME_TAKEN`, sadece `OWNER`, değişiklik kaydı) aynıdır.

- [ ] **Step 1: Başarısız testler.**

```java
@Test void blankNameAddsRangeToDefaultGroup()   // name "" → group.isDefault, 3 oda, structure'da tek grup
@Test void nullNameAddsRangeToDefaultGroup()
@Test void defaultGroupRangeAppendsAfterExistingRooms() // önce "Bahçe evi" tek oda, sonra 101–102 → sortOrder Bahçe evi < 101 < 102
@Test void defaultGroupRangeStillChecksClashes()        // 409 ROOM_NAME_TAKEN names=["101"]
```

- [ ] **Step 2:** İlgili test sınıfını çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** `createGroup`'ta boş ad dalını yaz (`validName` sadece ad doluysa çalışır).
- [ ] **Step 4:** `./mvnw verify`. Beklenen: PASS, `openapi.json`'da `CreateGroupRequest.required` artık `name` içermez.
- [ ] **Step 5: Commit** `feat(room): range without a group name goes to the default group`

---

### Task 3: Expo projesi, tema, çeviri, CI

**Files:**
- Create: `mobile/` (`npx create-expo-app@latest mobile --template default`), sonra şablonun örnek ekranları, `components/`, `hooks/`, `constants/` ve `scripts/reset-project.js` silinir. Yeni: `mobile/src/i18n/index.ts`, `mobile/src/i18n/tr.json`, `mobile/src/theme/colors.ts`, `mobile/src/theme/useTheme.ts`, `mobile/src/ui/{Screen,Button,TextField,ErrorText,ListRow}.tsx`, `mobile/app/_layout.tsx` (geçici: providers + "Merhaba" yerine `t('app.name')`), `mobile/.env.example`, `mobile/eslint.config.js`, `.github/workflows/mobile.yml`, `mobile/src/i18n/tr.test.ts`, `mobile/src/ui/Button.test.tsx`
- Modify: `mobile/app.json` (ad, `slug: "pansiyon"`, `scheme: "pansiyon"`, `ios.bundleIdentifier` / `android.package` `com.pansiyonapp.app`, `version: "1.0.0"`, `userInterfaceStyle: "automatic"`), `mobile/package.json` (scripts), `mobile/tsconfig.json` (`strict: true`, `@/*` → `src/*`), `.gitignore` (`mobile/.env.local`, `mobile/node_modules`, `.expo`)

**Interfaces:**
- Produces:
  - npm scripts: `typecheck` (`tsc --noEmit`), `lint` (`expo lint`), `test` (`jest`), `gen:api` (Task 4).
  - `i18n` hazır (tek dil `tr`, `useTranslation()`); `tr.json` üst anahtarları: `app`, `common`, `errors`, `roles`, `auth`, `onboarding`, `setup`, `settings`, `team`, `tabs`, `offline`, `update`.
  - `colors.ts`: `light` ve `dark` paletleri, aynı anahtarlar: `background`, `surface`, `text`, `textMuted`, `primary`, `danger`, `border`, ve spec 5.3 durum sabitleri `status.option/confirmed/checkedIn/checkedOut/attention/unpaid` (her biri `{ color, icon }`; işaretler: opsiyon `clock`, geldi `✓`, dikkat `⚠`, ödenmedi `₺`).
  - `useTheme(): { colors, scheme }`.
  - `Button({ title, onPress, variant?: 'primary'|'secondary'|'danger', loading?, disabled? })`, `TextField({ label, value, onChangeText, error?, ...TextInputProps })`, `ErrorText({ message })`, `Screen({ children, scroll? })`, `ListRow({ title, subtitle?, onPress?, right? })`.

- [ ] **Step 1:** Projeyi oluştur, örnekleri temizle, bağımlılıkları kur: `i18next react-i18next`, dev: `jest-expo jest @types/jest @testing-library/react-native eslint-plugin-react-native`.
- [ ] **Step 2: Başarısız testleri yaz.**

```ts
// tr.test.ts
test('every key used in src and app exists in tr.json')  // src/ ve app/ altındaki t('…') çağrılarını regex ile topla, hepsi tr.json'da olmalı
test('errors has UNKNOWN and NETWORK')
// Button.test.tsx
test('loading button is disabled and shows spinner')      // onPress çağrılmaz, accessibilityState.busy true
test('title scales with font size')                       // allowFontScaling prop'u false değil
```

- [ ] **Step 3:** `npm test` → FAIL. Bileşenleri, i18n'i, temayı yaz.
- [ ] **Step 4:** ESLint: `react-native/no-raw-text` (error), `no-restricted-syntax` ile `JSXAttribute[name.name='allowFontScaling'][value.expression.value=false]` (error). Bir dosyaya geçici `<Text>Merhaba</Text>` yazıp `npm run lint`'in hata verdiğini gör, geri al.
- [ ] **Step 5:** `.github/workflows/mobile.yml`: `paths: ['mobile/**', 'backend/openapi.json', '.github/workflows/mobile.yml']`, Node 24, `npm ci`, `typecheck`, `lint`, `test`.
- [ ] **Step 6:** `npm run typecheck && npm run lint && npm test` → PASS. `npx expo start` ile Expo Go'da açılıp `app.name` metninin göründüğünü elle kontrol et (raporda belirt; yapılamadıysa söyle).
- [ ] **Step 7: Commit** `feat(mobile): Expo project with theme, i18n, lint rules and CI`

---

### Task 4: API istemcisi, token yenileme, hata dili

**Files:**
- Create: `mobile/src/api/schema.d.ts` (üretilen), `mobile/src/api/client.ts`, `mobile/src/api/authFetch.ts`, `mobile/src/api/errors.ts`, `mobile/src/auth/tokenStore.ts`, `mobile/src/auth/devLogin.ts`, `mobile/src/api/queryClient.ts`, testler `mobile/src/api/authFetch.test.ts`, `mobile/src/api/errors.test.ts`
- Modify: `mobile/package.json` (`gen:api`: `openapi-typescript ../backend/openapi.json -o src/api/schema.d.ts`), `.github/workflows/mobile.yml` (`npm run gen:api && git diff --exit-code src/api/schema.d.ts`), `mobile/src/i18n/tr.json` (`errors.*`)

**Interfaces:**
- Consumes: Task 1'in `required`/`null` tipleri ve `Problem` şeması.
- Produces:
  - `type Tokens = { accessToken: string; refreshToken: string; accessExpiresAt: string }`
  - `tokenStore`: `load(): Promise<Tokens | null>`, `save(t: Tokens): Promise<void>`, `clear(): Promise<void>` (expo-secure-store, anahtar `tokens`).
  - `createAuthFetch(deps: { baseFetch: typeof fetch; store: TokenStoreLike; baseUrl: string; onSessionExpired: () => void; now?: () => number }): (req: Request) => Promise<Response>`
    - Token varsa başlık ekler. `accessExpiresAt` 30 sn içinde dolacaksa istekten önce yeniler.
    - 401 gelirse: tek ortak yenileme (`POST {baseUrl}/api/auth/refresh`), başarılıysa isteği **bir kez** yeni token'la tekrarlar. Yenileme 401/400 dönerse `store.clear()` + `onSessionExpired()` ve orijinal 401 yanıtı döner.
    - `409` + `code == "CONCURRENT_UPDATE"` gelirse isteği bir kez tekrarlar.
    - Tekrar için gövde, ilk gönderimden önce `req.clone()` ile saklanır.
  - `api` = `createClient<paths>({ baseUrl: process.env.EXPO_PUBLIC_API_URL, fetch: authFetch })` (openapi-fetch).
  - `class ApiError extends Error { kind: 'http' | 'network'; status?: number; code: string; problem?: components['schemas']['Problem'] }`. Ağ hatası → `kind 'network'`, `code 'NETWORK'`.
  - `unwrap<T>(r: { data?: T; error?: unknown; response: Response }): T` — hata varsa `ApiError` fırlatır. Ekranlar `useQuery`/`useMutation` içinde `unwrap(await api.GET(...))` kullanır.
  - `errorMessage(e: unknown, t: TFunction): string` — `errors.<code>` varsa o, yoksa `errors.UNKNOWN`. `ROOM_NAME_TAKEN` mesajı `names`'i listeler (`{{names}}`).
  - `devLogin(email: string, name?: string): Promise<Tokens>` (elle yazılmış `POST /api/auth/dev`).
  - `queryClient`: `retry` sadece `kind 'network'` hatalarında 1 kez, mutasyonlarda 0; `onlineManager` NetInfo'ya bağlı.

- [ ] **Step 1:** `openapi-typescript`, `openapi-fetch`, `@tanstack/react-query`, `expo-secure-store`, `@react-native-community/netinfo` kur; `npm run gen:api` çalıştır.
- [ ] **Step 2: Başarısız testleri yaz** (sahte `baseFetch` ve bellekte `store` ile; gerçek ağ yok).

```ts
test('adds bearer header when tokens exist')
test('concurrent401sShareOneRefresh')            // 3 paralel istek 401 → refresh çağrısı 1; üç istek yeni token'la birer kez tekrarlanır, sonuç 200
test('refreshes before expiry')                  // accessExpiresAt now+10sn → önce refresh, sonra istek; 401 hiç görülmez
test('failed refresh clears tokens and signals expiry') // refresh 401 → store.clear, onSessionExpired 1 kez, yanıt 401
test('second 401 after refresh is not retried again')   // sonsuz döngü yok: toplam 2 istek + 1 refresh
test('retries CONCURRENT_UPDATE once with same body')   // ilk 409 CONCURRENT_UPDATE, ikinci 200; iki gövde aynı
test('does not retry other 409 codes')                  // STAY_CONFLICT → tek istek
test('networkFailureBecomesNetworkError')               // baseFetch reject → unwrap ApiError kind 'network', code 'NETWORK'
// errors.test.ts
test('known code maps to its message')                  // INSUFFICIENT_ROLE → tr.json errors.INSUFFICIENT_ROLE
test('unknown code falls back to UNKNOWN')
test('ROOM_NAME_TAKEN lists names')                     // names ["105","106"] → mesaj "105, 106" içerir
```

- [ ] **Step 3:** `npm test` → FAIL. Uygula. `openapi-fetch`'in `fetch` seçeneğini ve `Request` ile çağırma biçimini Context7 ile doğrula.
- [ ] **Step 4:** `tr.json`'a Plan 1–3'teki bütün hata kodlarını Türkçe ekle (backend'de `grep -rhoE 'ApiException\([0-9]+, "[A-Z_]+"' backend/src/main` ile listele; `ApiErrors`, `ProblemAuthenticationEntryPoint` ve `ProblemAccessDeniedHandler`'ın ürettiği kodlar da — `CONFLICT`, `CONCURRENT_UPDATE`, `INTERNAL_ERROR`, `FORBIDDEN` ve `codeFor(...)`'un döndürdükleri — dahil) ve bir test ekle: `test('every backend error code has a message')` — kod listesi testte sabit dizi olarak durur.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 6: Commit** `feat(mobile): typed API client with single-flight token refresh`

---

### Task 5: Oturum, açılış yönlendirmesi, giriş ekranı, bağlantı bandı

**Files:**
- Create: `mobile/src/session/SessionProvider.tsx`, `mobile/src/session/resolveStartRoute.ts`, `mobile/src/session/version.ts`, `mobile/src/session/activePension.ts`, `mobile/src/auth/google.ts`, `mobile/src/ui/OfflineBanner.tsx`, ekranlar `mobile/app/sign-in.tsx`, `mobile/app/update-required.tsx`, `mobile/app/choose-pension.tsx`, `mobile/app/(app)/_layout.tsx`, `mobile/app/(app)/(tabs)/_layout.tsx` ve yer tutucu sekmeler `occupancy.tsx`, `today.tsx`, `guests.tsx`, `settings.tsx`; testler `resolveStartRoute.test.ts`, `version.test.ts`, `sign-in.test.tsx`, `OfflineBanner.test.tsx`
- Modify: `mobile/app/_layout.tsx`, `mobile/app.json` (google-signin config plugin), `mobile/.env.example`, `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: Task 4 `api`, `unwrap`, `tokenStore`, `devLogin`, `queryClient`.
- Produces:
  - `isVersionSupported(current: string, min: string): boolean` (noktayla ayrılmış sayılar, eksik parça 0).
  - `type StartState = { versionOk: boolean | 'unknown'; signedIn: boolean; memberships: MembershipView[] | null; activePensionId: string | null }`
  - `resolveStartRoute(s: StartState): '/update-required' | '/sign-in' | '/onboarding' | '/choose-pension' | '/occupancy' | 'loading'`
  - `activePension`: `get(): Promise<string | null>`, `set(id: string): Promise<void>`, `clear(): Promise<void>` (secure-store `activePensionId`).
  - `useSession(): { status: 'loading' | 'signedOut' | 'signedIn'; me: MeDto | null; activePensionId: string | null; activeMembership: MembershipView | null; signInWithGoogle(): Promise<void>; signInDev(email: string, name?: string): Promise<void>; selectPension(id: string): Promise<void>; signOut(): Promise<void>; refreshMe(): Promise<void> }`
  - `useCan(): { edit: boolean; manage: boolean }` (`edit` = OWNER|EDITOR, `manage` = OWNER).
  - `signInWithGoogle` = `GoogleSignin.signIn()` → `idToken` → `POST /api/auth/google`. Expo Go'da (`Constants.executionEnvironment === 'storeClient'`) modül `require` edilmez, `auth.googleUnavailable` mesajı gösterilir. İptal edilen giriş hata değildir.
  - `signOut`: (Task 11 cihaz kaydını burada siler) `POST /api/auth/logout` (hata olsa da devam) → `tokenStore.clear()` → `activePension.clear()` → `queryClient.clear()` → `GoogleSignin.signOut()` (varsa).
  - Kök yönlendirme: `_layout.tsx` `resolveStartRoute`'u `<Redirect>` ile uygular; `(app)` grubu sadece `/occupancy` dönerken açılır.
  - Sekmeler: `tabs.occupancy` (Doluluk), `tabs.today` (Bugün), `tabs.guests` (Misafirler), `tabs.settings` (Ayarlar). İlk üçü Plan 5'e kadar `common.comingSoon` metnini gösterir.

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
// version.test.ts
test.each([['1.0.0','1.0.0',true],['1.10.0','1.9.0',true],['1.9.0','1.10.0',false],['1.0','1.0.1',false],['2.0.0','1.99.99',true]])
// resolveStartRoute.test.ts
test('old version wins over everything')              // versionOk false → '/update-required'
test('unknown version does not block')                // 'unknown' + signedIn + 1 üyelik → '/occupancy'
test('signed out → sign-in')
test('memberships not loaded → loading')
test('no memberships → onboarding')
test('single membership is chosen automatically')     // activePensionId null, 1 üyelik → '/occupancy' (ve SessionProvider onu set eder)
test('several memberships, none remembered → choose-pension')
test('remembered pension no longer a membership → choose-pension') // 2 üyelik, hatırlanan id listede yok
test('remembered pension gone and one left → occupancy with that one')
// sign-in.test.tsx
test('dev login form is shown in __DEV__ and calls devLogin')
test('google button in Expo Go shows unavailable message')
// OfflineBanner.test.tsx
test('shows banner when NetInfo reports offline, hides when back') // NetInfo jest mock'u
```

- [ ] **Step 2:** `npm test` → FAIL. `@react-native-google-signin/google-signin`, `expo-constants` kur, config plugin'i `app.json`'a ekle (Context7: `/websites/expo_dev` Google authentication; paketin kendi Expo talimatı).
- [ ] **Step 3:** Saf fonksiyonları, `SessionProvider`'ı (açılışta `tokenStore.load` → `GET /api/config` ve `GET /api/me` paralel), ekranları ve bandı yaz. `authFetch`'in `onSessionExpired`'ı oturumu `signedOut` yapar.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 5:** Yerelde backend `dev` profiliyle çalışırken Expo Go'da test girişiyle giriş yap, hiç pansiyonu olmayan e-postayla `/onboarding`'e (Task 6'ya kadar boş ekran olabilir), Plan 1'in test kullanıcısıyla sekmelere düştüğünü elle kontrol et; raporda belirt.
- [ ] **Step 6: Commit** `feat(mobile): session, start routing, sign-in and offline banner`

---

### Task 6: Pansiyon oluşturma ve davet koduyla katılma

**Files:**
- Create: `mobile/app/onboarding/index.tsx` ("Pansiyonumu oluştur" / "Davet kodum var"), `mobile/app/onboarding/create.tsx`, `mobile/app/onboarding/join.tsx`, `mobile/src/setup/countries.ts`, `mobile/src/setup/normalizeInviteCode.ts`, testler `countries.test.ts`, `normalizeInviteCode.test.ts`, `create.test.tsx`, `join.test.tsx`
- Modify: `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: `useSession().refreshMe/selectPension`, `api.POST('/api/pensions')`, `api.POST('/api/invites/accept')`.
- Produces:
  - `COUNTRIES: { code: string; nameKey: string; timezones: string[] }[]` (karar 7'deki liste, ilk eleman TR).
  - `defaultTimezone(countryCode: string, deviceTz: string): string`.
  - `normalizeInviteCode(raw: string): string` — boşlukları ve tireleri siler, büyük harfe çevirir (`toLocaleUpperCase('en')`; Türkçe `i` → `İ` olmamalı).
  - Oluşturma başarılı → `refreshMe()` → `selectPension(newId)` → `/setup` (Task 7).
  - Katılma başarılı → `refreshMe()` → `selectPension(joined.pensionId)` → `/occupancy`.
  - Hatalar `errorMessage` ile: `INVITE_INVALID`, `ALREADY_MEMBER`, `TOO_MANY_ATTEMPTS`.

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
test('TR defaults to Europe/Istanbul')
test('US uses device timezone when it is a US zone')       // 'America/Chicago' → aynı
test('US falls back to first zone for foreign device tz')  // 'Europe/Istanbul' → COUNTRIES US timezones[0]
test.each([['ab3-k9x','AB3K9X'],[' abc def ','ABCDEF'],['iiii','IIII']])('normalizeInviteCode')
test('create sends name, country and timezone, then goes to setup') // api mock: POST gövdesi {name:'Çamlık', countryCode:'TR', timezone:'Europe/Istanbul'}
test('create keeps typed name when offline')              // ApiError network → isim alanı dolu kalır, offline mesajı görünür
test('join shows TOO_MANY_ATTEMPTS message')
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula. Ekran testlerinde `api` modülü `jest.mock` ile sahtelenir.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat(mobile): create a pension or join with an invite code`

---

### Task 7: İlk kurulum akışı (gruplar, aralık, yatak soruları)

**Files:**
- Create: `mobile/src/setup/setupMachine.ts`, `mobile/src/setup/setupMachine.test.ts`, `mobile/app/setup/_layout.tsx`, `mobile/app/setup/index.tsx` (tek ekran, adımları makineye göre çizer), `mobile/src/setup/RoomTiles.tsx`, `mobile/app/setup/setup.test.tsx`
- Modify: `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: `GET /api/pensions/{pid}/structure` (mevcut oda adları, çakışma kontrolü için), `POST /api/pensions/{pid}/groups` (Task 2: boş ad = varsayılan grup), `POST /api/pensions/{pid}/rooms`.
- Produces:
  - `type SetupStep = 'range' | 'mostBeds' | 'allSame' | 'otherBeds' | 'pickRooms' | 'moreBeds' | 'review' | 'next' | 'singleRoom' | 'done'`
  - `type SetupState = { step: SetupStep; groupName: string; rangeStart: string; rangeEnd: string; mostBeds: number | null; currentOtherBeds: number | null; overrides: Record<string, number>; existingNames: string[]; error: string | null }`
  - `setupReducer(s: SetupState, a: SetupAction): SetupState` — `SetupAction` birleşim tipi: `setGroupName`, `setRange`, `confirmRange`, `chooseMostBeds(n)`, `answerAllSame(yes)`, `chooseOtherBeds(n)`, `toggleRoom(name)`, `finishPicking`, `answerMoreBeds(yes)`, `saved`, `saveFailed(message)`, `addAnotherGroup`, `addSingleRoom`, `finish`.
  - Yardımcılar: `rangeNames(start: string, end: string): string[] | 'invalid' | 'tooLarge'` (en fazla 100), `rangeClashes(names: string[], existing: string[]): string[]` (büyük/küçük harf duyarsız), `toCreateGroupRequest(s): CreateGroupRequest` (`overrides` sadece `mostBeds`'ten farklı olanlar).
  - Akış (spec 5.2): `range` (grup adı isteğe bağlı + aralık, kutucuklar canlı) → `mostBeds` (1, 2, 3, 4+; 4+ sayı seçici 4–50) → `allSame` → evetse `review`; hayırsa `otherBeds` → `pickRooms` (henüz override'ı olmayan odalara dokunarak seç) → `moreBeds` → evetse `otherBeds`, hayırsa `review` → Kaydet → `next` ("Başka grup ekle" → `range`, sıfırlanmış; "Tek oda ekle" → `singleRoom`; "Kurulumu bitir" → `done` → `/occupancy`). `singleRoom`: ad + yatak, kaydedince `next`.
  - Kaydetme hatası durumu değiştirmez (`saveFailed` sadece `error`'ı yazar); `409 ROOM_NAME_TAKEN` mesajı adları listeler.

- [ ] **Step 1: Başarısız testleri yaz (`setupMachine.test.ts`).**

```ts
test('rangeNames 101..110 gives 10 names')
test('rangeNames rejects reversed, non-numeric and >100')   // '110','101' → 'invalid'; 'A','B' → 'invalid'; '1','101' → 'tooLarge'
test('rangeClashesShownBeforeSend')                         // existing ['105'], 101..110 → ['105']; confirmRange → step 'range', error dolu
test('father pension: 201..211 mostly 2, 211 has 5 beds')   // chooseMostBeds(2), allSame(no), otherBeds(5), toggle 211, finishPicking, moreBeds(no)
                                                            // → toCreateGroupRequest = {name:'2. Kat', rangeStart:201, rangeEnd:211, defaultBeds:2, bedOverrides:{'211':5}}
test('all same gives no overrides')
test('a room picked for one bed count cannot be picked again for another')
test('blank group name sends empty name')                   // name '' → toCreateGroupRequest.name === ''
test('offlineSaveKeepsWizardState')                         // review + saveFailed('…') → step 'review', overrides aynı, error dolu
test('addAnotherGroup resets range but keeps existingNames updated') // saved sonrası existingNames 201..211'i içerir
```

- [ ] **Step 2:** `npm test` → FAIL. Makineyi yaz, testleri geçir.
- [ ] **Step 3: Ekran testi (`setup.test.tsx`).**

```ts
test('tiles appear while typing the range')        // 101 → 103 yazınca '101','102','103' kutucukları görünür
test('serverClashShowsNames')                      // api 409 ROOM_NAME_TAKEN names ['105'] → mesajda '105'; ekran review'da kalır
test('finish navigates to occupancy')
```

- [ ] **Step 4:** Ekranı yaz; `RoomTiles` satıra sığmayınca alt satıra geçer (`flexWrap`), büyük yazı boyutunda da okunur.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → PASS. Expo Go'da babanın pansiyonunu (101–110, 201–211, 211 beş yataklı) kurup ayarlar > odalarda (Task 8 yoksa `GET structure` ile) doğru geldiğini elle kontrol et; raporda belirt.
- [ ] **Step 6: Commit** `feat(mobile): guided setup with live room tiles and bed questions`

---

### Task 8: Ayarlar: pansiyon, gruplar, odalar

**Files:**
- Create: `mobile/app/(app)/settings/pension.tsx`, `mobile/app/(app)/settings/rooms.tsx`, `mobile/app/(app)/settings/room/[rid].tsx`, `mobile/app/(app)/settings/room/new.tsx`, `mobile/app/(app)/settings/group/[gid].tsx`, `mobile/app/(app)/settings/add-group.tsx` (Task 7 ekranını `mode="addGroup"` ile yeniden kullanır, bitince odalar listesine döner), `mobile/src/settings/timeField.ts`, testler `timeField.test.ts`, `pension.test.tsx`, `room.test.tsx`
- Modify: `mobile/app/(app)/(tabs)/settings.tsx` (bölüm listesi; sahip olmayan sadece "Kişisel" ve "Ekip" satırlarını görür — Ekip görüntüleme Task 9), `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: `getPension`, `updatePension`, `getStructure`, `updateGroup`, `createRoom`, `updateRoom` (`?confirm=true`), `archiveRoom`, `unarchiveRoom`, `useCan().manage`.
- Produces:
  - Pansiyon ekranı: ad, ülke/saat dilimi (Task 6 listesi), konum linki (boşaltılabilir: `""` gönderilir), sabah/akşam saati (`HH:mm`), kapora takibi anahtarı. Sadece değişen alanlar PATCH'lenir.
  - `isValidTime(s: string): boolean`, `toHHmm(s: string): string | null` (`8` → `08:00`, `8:5` → null, `21:00` → `21:00`, `24:00` → null).
  - Odalar ekranı: grup başlıklarıyla oda listesi (varsayılan grubun başlığı gösterilmez), grup adı düzenleme ve yukarı/aşağı sıralama (`sortOrder`), oda ekle, grup ekle.
  - Oda ekranı: ad, yatak, grup seçimi, sıra, arşivle. `409 BEDS_BELOW_GUEST_COUNT` → `stays` listelenip "Yine de kaydet" sorulur, onaylanırsa `confirm=true` ile tekrar. `409 ROOM_HAS_FUTURE_STAYS` → engel olan kalışlar listelenir, arşivlenmez.
  - Kaydedilince `getStructure`/`getPension` sorguları yenilenir (`invalidateQueries`).

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
test.each([['8','08:00'],['08:30','08:30'],['21:00','21:00'],['24:00',null],['8:5',null],['ab',null]])('toHHmm')
test('pension form patches only changed fields')          // sadece morningTime değişti → gövde {morningTime:'07:30'}
test('clearing location link sends empty string')
test('viewer never sees pension settings row')            // VIEWER → 'settings.pension' satırı yok
test('lower beds asks confirmation and resends with confirm') // ilk 409 BEDS_BELOW_GUEST_COUNT, onay → ikinci çağrı query confirm=true
test('archive blocked shows future stays')                // 409 ROOM_HAS_FUTURE_STAYS → liste görünür, oda listede kalır
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat(mobile): pension, group and room settings`

---

### Task 9: Ekip ve kişisel ayarlar

**Files:**
- Create: `mobile/app/(app)/settings/team.tsx`, `mobile/app/(app)/settings/member/[uid].tsx`, `mobile/app/(app)/settings/personal.tsx`, testler `team.test.tsx`, `personal.test.tsx`
- Modify: `mobile/app/(app)/(tabs)/settings.tsx`, `mobile/src/i18n/tr.json`

**Interfaces:**
- Consumes: `listMembers`, `createInvite`, `updateMemberRole`, `removeMember`, `leavePension`, `updateMyMembership`, `useSession().signOut/selectPension/refreshMe`, `activePension.clear`.
- Produces:
  - Ekip ekranı: üye listesi (ad, rol). Sahip: rol seçip "Davet kodu oluştur" → kod büyük yazıyla, bitiş zamanı (pansiyon saat diliminde) ve `Share.share` ile paylaş düğmesi (`team.inviteShareMessage`: pansiyon adı + kod). Sahip olmayan sadece listeyi görür.
  - Üye ekranı (sahip): rolü değiştir (`EDITOR`/`VIEWER`), ekipten çıkar (onay sorulur). Sahibin kendi satırı düzenlenemez.
  - Kişisel ekran: "Bana bildirim gönder" anahtarı (`updateMyMembership`), çalışılan pansiyonu değiştir (birden fazla üyelik varsa → `/choose-pension`), pansiyondan ayrıl (sahip değilse; onaydan sonra `activePension.clear()` + `refreshMe()`), çıkış yap. Bildirim izni satırı Task 11'de eklenir.

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
test('owner creates invite and shares it')         // createInvite {role:'EDITOR'} → kod görünür; paylaş → Share.share mesajı kodu içerir
test('non-owner sees members but no invite button')
test('owner row has no role controls')
test('remove member asks confirmation first')      // onaysız çağrı yok; onaylayınca DELETE
test('notification switch sends notificationsEnabled')
test('leavingClearsActivePension')                  // leavePension → activePension.clear ve refreshMe çağrılır; yönlendirme resolveStartRoute'a kalır
test('owner does not see leave button')
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 4: Commit** `feat(mobile): team management and personal settings`

---

### Task 10: Minimum sürüm ekranı ve EAS derleme ayarı

**Files:**
- Create: `mobile/eas.json`, `mobile/app/update-required.test.tsx`
- Modify: `mobile/app/update-required.tsx` (Task 5'te boş bırakılan ekran: açıklama + mağaza/indirme bağlantısı yok, "Yeni sürümü yükleyin" metni ve "Tekrar dene" düğmesi `GET /api/config`'i yeniden sorar), `mobile/app.json` (`android.versionCode`, `ios.buildNumber` için `"appVersionSource": "remote"` eas.json'da), `README.md` (Mobil bölümü), `mobile/src/i18n/tr.json`

**Interfaces:**
- Produces:
  - `eas.json` profilleri: `development` (`developmentClient: true`, `distribution: "internal"`, Android `buildType: "apk"`), `preview` (`distribution: "internal"`, Android `buildType: "apk"`, `env.EXPO_PUBLIC_API_URL` boş bırakılır — canlı adres Plan 6'da), `production` (boş, Plan 6/Aşama 2). `cli.appVersionSource: "remote"`.
  - README "Mobil" bölümü: kurulum (`cd mobile && npm install`), `.env.local` (`EXPO_PUBLIC_API_URL=http://<bilgisayar-ip>:8080` — telefon `localhost`'a ulaşamaz), Expo Go ile açma ve test girişi, `npm run gen:api` (backend API değişince), development build ve APK komutları (`npx eas build -p android --profile development|preview`), kullanıcının yapacakları (Expo hesabı + `eas init`, Google OAuth istemcileri).

- [ ] **Step 1: Başarısız test.**

```ts
test('retry re-checks config and leaves when supported') // ilk config min '2.0.0' → ekran; retry → min '1.0.0' → yönlendirme '/' 
```

- [ ] **Step 2:** `npm test` → FAIL. Uygula. `eas.json` alanlarını Context7 (`/websites/expo_dev`, "eas.json build profiles apk") ile doğrula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS. `npx eas build` çalıştırılmaz (hesap gerektirir).
- [ ] **Step 4: Commit** `feat(mobile): update-required screen, EAS profiles, README`

---

### Task 11: Push kaydı ve bildirimden ekrana yönlendirme

**Files:**
- Create: `mobile/src/notifications/registerDevice.ts`, `mobile/src/notifications/notificationTarget.ts`, `mobile/src/notifications/useNotificationRouting.ts`, `mobile/app/(app)/stays/[sid].tsx` (yer tutucu: `common.comingSoon`, Plan 5 doldurur), testler `notificationTarget.test.ts`, `registerDevice.test.ts`
- Modify: `mobile/app/(app)/(tabs)/today.tsx` (`section` parametresini okur, Plan 5 için; şimdilik başlıkta gösterir), `mobile/app/(app)/_layout.tsx` (yönlendirme hook'u), `mobile/src/session/SessionProvider.tsx` (girişte kayıt, çıkışta `unregister`), `mobile/app/(app)/settings/personal.tsx` (izin satırı), `mobile/app.json` (expo-notifications plugin), `mobile/src/i18n/tr.json`, `README.md`, `ILERLEME.md`

**Interfaces:**
- Consumes: `PUT /api/me/devices` (`{ expoPushToken, platform: 'IOS' | 'ANDROID' }` — gövde alan adlarını `RegisterDeviceRequest` şemasından al), `POST /api/me/devices/unregister`, backend bildirim verisi: `data.type` ∈ `MORNING | EVENING | UNPAID | OPTION_EXPIRED`, `data.pensionId`, `OPTION_EXPIRED`'da `data.stayId`.
- Produces:
  - `notificationTarget(data: Record<string, unknown>, memberships: { pensionId: string }[]): { pensionId: string; href: string } | null` (karar 10'daki eşleme; bilinmeyen tür, eksik alan ya da üye olunmayan pansiyon → `null`).
  - `registerDevice(deps: { isDevice: boolean; executionEnvironment: string; projectId: string | undefined; platform: 'ios' | 'android'; getPermission: () => Promise<'granted' | 'denied' | 'undetermined'>; requestPermission: () => Promise<'granted' | 'denied'>; getToken: (projectId: string) => Promise<string>; put: (body) => Promise<void> }): Promise<'registered' | 'skipped' | 'denied'>` — saklanan token'ı `secure-store`'da `pushToken` olarak tutar (çıkışta `unregister` için).
  - `useNotificationRouting()`: soğuk açılışta `getLastNotificationResponse()`, sonra `addNotificationResponseReceivedListener`; hedef pansiyon aktif değilse önce `selectPension`, sonra `router.push(href)`; ardından `clearLastNotificationResponse()`.
  - Android bildirim kanalı `default` (`setNotificationChannelAsync`), uygulama öndeyken bildirim gösterilir (`setNotificationHandler`).

- [ ] **Step 1: Başarısız testleri yaz.**

```ts
// notificationTarget.test.ts
test('MORNING → today arrivals')            // {type:'MORNING', pensionId:'A'} → {pensionId:'A', href:'/today?section=arrivals'}
test('EVENING and UNPAID → today departures')
test('OPTION_EXPIRED → stay detail')        // stayId 'S' → '/stays/S'
test('other pension the user belongs to is returned for switching') // aktif A, data B, üyelikler [A,B] → pensionId 'B'
test('pension the user left → null')
test('unknown type or missing stayId → null')
// registerDevice.test.ts
test('Expo Go is skipped')                  // executionEnvironment 'storeClient' → 'skipped', put çağrılmaz
test('missing projectId is skipped')
test('emulator is skipped')                 // isDevice false
test('denied permission is not asked again')// getPermission 'denied' → requestPermission çağrılmaz, 'denied'
test('registers with upper-case platform')  // put gövdesi platform 'ANDROID'
```

- [ ] **Step 2:** `npm test` → FAIL. `expo-notifications`, `expo-device` kur; API'leri Context7 (`/websites/expo_dev_versions_sdk_notifications`) ile doğrula. Uygula.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → PASS. Backend için `cd backend && ./mvnw verify` hâlâ yeşil (bu task backend'e dokunmaz, CI dosyası yolları değişmediyse atlanabilir; raporda belirt).
- [ ] **Step 4:** README "Bildirimler" bölümüne mobil tarafı ekle (Expo Go'da push yok, development build gerekir; dokununca açılan ekranlar). `ILERLEME.md`'yi güncelle (Plan 4 bitti, kararlar, Plan 5'e kalanlar: `STAY_CHANGED` sonrası kaydı yeniden okuyup tekrar deneme).
- [ ] **Step 5: Commit** `feat(mobile): push registration and notification deep links`
