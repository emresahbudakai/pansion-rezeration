# Plan 9 — Visual Design Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the whole mobile app one modern, consistent look (light "Ferah ve doğal" / dark "Koyu ve premium") without changing any behaviour.

**Architecture:** Extend `src/theme/` with design tokens (colours, type scale, spacing, radius, shadow), rebuild the shared parts in `src/ui/` on them, add icons (`@expo/vector-icons`), then move every screen onto the shared parts. A jest guard test forbids literal colours / sizes outside `src/theme` and `src/ui`; it starts with an allowlist of not-yet-migrated files that each screen task shrinks, and ends empty.

**Tech Stack:** Expo SDK 58, React Native 0.88, TypeScript, Expo Router, TanStack Query, i18next, jest + @testing-library/react-native.

**Spec:** `docs/superpowers/specs/2026-12-09-plan-9-gorsel-tasarim-design.md` (Turkish). Approved mockups (open in a browser; they are the binding visual reference): `docs/superpowers/specs/plan-9-taslaklar/stil-yonu-v2.html` (themes, Bugün, tab bar), `doluluk.html` (occupancy grid), `form-detay.html` (new booking form, stay detail).

## Global Constraints

- **No behaviour change.** Business rules, actions, validations, API calls, navigation targets stay. The only new behaviours allowed: the Bugün day summary (Task 5), the floating "+" for a new booking (Tasks 5, 6), the grid legend (Task 6).
- **No new APK.** No new native module. Only `@expo/vector-icons` is added (JS + font; `expo-font` is already in the binary). Run `npx expo install @expo/vector-icons` in `mobile/` so the SDK-58 version is chosen.
- **Consistency rule (the user's explicit request):** the same thing looks identical everywhere. Screens never write colours, font sizes, font weights, radii or spacing numbers; they use theme tokens and `src/ui/` parts. A variant is named by role (`primary` / `secondary` / `danger`), never styled per screen. Every save button in every form is the same `Button variant="primary"` inside the same sticky `ActionBar`; every "new" entry point is the same `Fab`; every cancel/delete is `Button variant="danger"` (red text, no fill).
- **Themes:** light uses background `#F4F6F3`, surface `#FFFFFF`, primary `#1F6B4A`; dark uses background `#0F1419`, surface `#1A2129`, border `#252E38`, primary `#E8C27A`. The two themes keep different primary colours (user decision). Other values: take them from the mockups; adjust only where the contrast test needs it.
- **Contrast:** every foreground/background pair in `src/theme/colors.test.ts` is ≥ 4.5:1 in both themes, including every status fill with its text (new pairs added in Task 1).
- **Status is never colour only:** each status keeps its symbol (✓ geldi, ◷ opsiyon + stripes, ⚠ gelmedi, ○ bekleniyor, dashed çıktı, ✕ iptal, ₺ ödenmedi).
- **Accessibility names stay:** existing `accessibilityLabel` / `accessibilityRole` values and `testID`s are kept, because the ~460 tests find elements by them. If a test must change, the reason is a visual change only and is stated in the commit message.
- Touch targets stay ≥ 44 dp (buttons and steppers ≥ 48).
- System font only (Roboto on Android); no custom font files.
- All user-facing text in `mobile/src/i18n/tr.json`; no hard-coded strings.
- Before using a library API not already used in the code, check Context7 (project rule).
- In `mobile/`: `npm test`, `npx tsc --noEmit`, `npm run lint` green after every task. Never run `prettier --write` on a whole file (the repo is not prettier-formatted).
- Commit after each task, English conventional message, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Dark mode on every screen:** a screen migrated with a light-only value (white text on white, black on navy). Each component test renders in both schemes (mock `useColorScheme`).
2. **Large system font (fontScale 1.5–2):** text in bars, chips, the summary row and the tab bar must not overflow or overlap; grid sizes already scale — new parts must too (no fixed heights on text containers).
3. **Long names:** a kat name like "Bahçe tarafı üst kat", a guest named "Mehmet Ali Karaosmanoğlu", room names "Oda 101": band title not cut, initials "MK", list rows wrap or ellipsize, never push buttons off screen.
4. **Turkish letters in initials:** "ismail özkan" → "İÖ", "ılgın" → "I" (Turkish upper-casing), names with extra spaces.
5. **Disabled / loading / viewer states:** a viewer (read-only role) sees no Fab and no edit buttons; a loading primary button keeps its size; disabled is visibly different in both themes.

---

### Task 1: Design tokens and palettes

**Files:**
- Modify: `mobile/src/theme/colors.ts`, `mobile/src/theme/useTheme.ts`
- Create: `mobile/src/theme/tokens.ts`
- Test: `mobile/src/theme/colors.test.ts`, `mobile/src/theme/tokens.test.ts`

**Interfaces:**
- Produces:
  - `Palette` keeps every existing key (`background, surface, text, textMuted, primary, onPrimary, danger, onDanger, border, status.*`) and adds: `surfaceAlt` (segmented track, chip off, stepper button), `primarySoft` (soft tint of primary: today column, selected pill), `onPrimarySoft`, `shadow` (shadow colour; dark may be transparent), `overlay` (sheet backdrop).
  - `status.<kind>` gains `fill` (bar/avatar/chip background) and `onFill` (text on that fill) besides `color` and `icon`, for `option, confirmed, checkedIn, checkedOut, attention, unpaid`.
  - `tokens.ts` exports `space` (`xs 4, sm 8, md 12, lg 16, xl 24, xxl 32`), `radius` (`sm 8, md 12, lg 16, xl 18, pill 999`), `type` (named text styles: `title` 28/700, `heading` 20/700, `subheading` 16/600, `body` 15/400, `bodyStrong` 15/600, `label` 12/600 uppercase letterSpacing 0.6, `caption` 12/400, `small` 11/600), `elevation(colors)` returning the card shadow style (iOS shadow + Android `elevation`), `hit` (`min 48`).
  - `useTheme()` returns `{ colors, scheme }` as today (tokens are imported directly, they don't depend on scheme).

- [ ] **Step 1: Extend the contrast test** — add pairs: `text on surfaceAlt`, `onPrimarySoft on primarySoft`, and for every status kind `onFill on fill` and `color on surface`. Run `npx jest src/theme` → FAIL (keys missing).
- [ ] **Step 2: Write `tokens.test.ts`** — asserts `space` is increasing, `type.label.textTransform === 'uppercase'`, `elevation(light)` has `elevation > 0`.
- [ ] **Step 3: Implement** the new palettes from the mockups (light A, dark B) and `tokens.ts`. Status fills: checkedIn green, option amber stripe base, attention orange, confirmed grey, checkedOut faded, unpaid red — darken until the tests pass.
- [ ] **Step 4: Run** `npx jest src/theme && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): design tokens and new light/dark palettes`.

### Task 2: Icons and tab bar

**Files:**
- Modify: `mobile/package.json` (via `npx expo install @expo/vector-icons`), `mobile/app/_layout.tsx` (preload icon font), `mobile/app/(app)/(tabs)/_layout.tsx`
- Create: `mobile/src/ui/Icon.tsx`
- Test: `mobile/src/ui/Icon.test.tsx`

**Interfaces:**
- Produces: `Icon({ name, size?, color? })` where `name` is a fixed union `IconName = 'occupancy' | 'today' | 'guests' | 'settings' | 'add' | 'call' | 'whatsapp' | 'share' | 'back' | 'chevronRight' | 'chevronLeft' | 'close' | 'search' | 'edit'` mapped to one icon family (Ionicons). Screens use only these names (consistency). Default size 22, default colour `colors.text`. Icons are decorative: `importantForAccessibility="no"`; the pressable around them carries the label.

- [ ] **Step 1: Check Context7** for `@expo/vector-icons` in Expo SDK 58 (import path, preloading `Ionicons.font` with `useFonts` from `expo-font`) and for `Tabs` `tabBarIcon` in expo-router.
- [ ] **Step 2: Failing test** `Icon.test.tsx`: renders for every `IconName` without throwing (mock `@expo/vector-icons` as a simple component in jest setup if needed); tab layout test (or extend an existing one) asserts each of the 4 tabs gets a `tabBarIcon`.
- [ ] **Step 3: Implement** install, `Icon`, preload font in root layout before hiding the splash/loading, tab icons: Doluluk `occupancy` (calendar), Bugün `today` (sunny), Misafirler `guests` (people), Ayarlar `settings` (settings). Active tab: `colors.primary`, label bold; bar: `colors.surface`, top border `colors.border`.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): icons and tab bar icons`.

### Task 3: Shared parts rebuilt

**Files:**
- Modify: `mobile/src/ui/Button.tsx`, `TextField.tsx`, `ListRow.tsx`, `StatusBadge.tsx`, `Stepper.tsx`, `NightsPicker.tsx`, `DateField.tsx`, `TimeField.tsx`, `Screen.tsx`, `ErrorText.tsx`, `ConflictNotice.tsx`, `OfflineBanner.tsx`, `UndoBar.tsx`, `FormCancel.tsx`, `stackOptions.ts`
- Create: `mobile/src/ui/Card.tsx`, `Avatar.tsx`, `SectionHeader.tsx`, `Segmented.tsx`, `Fab.tsx`, `ActionBar.tsx`, `ScreenHeader.tsx`, `mobile/src/ui/initials.ts`
- Test: existing `mobile/src/ui/*.test.tsx`, new `mobile/src/ui/parts.test.tsx`, `mobile/src/ui/initials.test.ts`

**Interfaces:**
- Consumes: Task 1 tokens/palette, Task 2 `Icon`.
- Produces (props are additive; existing props keep working so screens compile before they migrate):
  - `Button` — variants `primary` (filled primary, `onPrimary` text, radius `md`, minHeight 48, shadow), `secondary` (transparent, 1.5 primary border, primary text), `danger` (no fill, no border, `danger` text, weight 600 — "text button" look from the mockup). New optional `icon?: IconName`, `fullWidth?: boolean` (default false). Disabled = opacity 0.45 in both themes.
  - `TextField` — the label sits inside the box (small caption above the value, like the mockup), surface background, radius `md`, 1 px `border`; focused: 1.5 px `primary` border and primary label; error: `danger` border + `ErrorText`. Optional `trailing?: ReactNode` (badge such as "3. gelişi").
  - `Card({ children, onPress?, style? })` — surface, radius `xl`, padding `md`/`lg`, `elevation(colors)` in light, 1 px `border` in dark.
  - `Avatar({ name, kind? })` — 40 dp circle; text `initials(name)`; colours from `status[kind].fill/onFill` when `kind` is given, else `primarySoft/onPrimarySoft`; `size?: 40 | 52`.
  - `initials(name: string): string` — first letter of the first word + first letter of the last word, Turkish upper-case (`toLocaleUpperCase('tr-TR')`); one word → one letter; empty/whitespace → `''`.
  - `ListRow` — keeps `title, subtitle, onPress, right`, adds `left?: ReactNode` (avatar slot). Rendered as a `Card`-styled row (radius `xl`, margin between rows) per the mockup, not a hairline list.
  - `StatusBadge({ kind })` — pill: `fill` background, `onFill` text, icon + label (dashed border kept for checked-out/cancelled).
  - `SectionHeader({ title })` — `type.label`, `textMuted`, `accessibilityRole="header"`.
  - `Segmented({ options: { key, label }[], value, onChange })` — track `surfaceAlt`, selected pill `surface` with shadow (light) / `border` lift (dark); each option `accessibilityRole="tab"` with `selected` state.
  - `Fab({ onPress, accessibilityLabel })` — 56 dp rounded square (radius `xl`), `primary` fill, `add` icon in `onPrimary`, bottom-right above the tab bar, shadow. The only way to show a "+" create action.
  - `ActionBar({ children })` — sticky bottom area (background `background`, top `border`, safe-area bottom padding, gap `sm`) that holds a form's/detail's buttons, each full width.
  - `ScreenHeader({ title, overline?, right? })` — tab-root header: optional overline (`type.label`, e.g. date), `type.title`, optional right slot (e.g. Bugün pill).
  - `Stepper` — `−`/`+` as 36 dp `surfaceAlt` rounded squares, value `bodyStrong`; `NightsPicker` chips — off `surface` + `border`, on `primary` + `onPrimary`, radius `md`; `DateField`/`TimeField` use the `TextField` box look.
  - `stackOptions` — header background `background` (no visible bar line), tint `primary`, title `type.subheading`.

- [ ] **Step 1: Failing tests** in `initials.test.ts`: `'Ahmet Yılmaz'→'AY'`, `'Mehmet Ali Karaosmanoğlu'→'MK'`, `'ismail özkan'→'İÖ'`, `'ılgın'→'I'`, `'  Zeynep   Kaya '→'ZK'`, `''→''`. In `parts.test.tsx` (render each part with `useColorScheme` mocked to `'light'` and `'dark'`): `Button variant="danger"` has no background colour and uses `colors.danger` text; `Button primary` background equals `colors.primary` of the active scheme; `Fab` has role button and the given label; `Segmented` marks the selected tab `selected: true` and calls `onChange`; `Avatar` shows initials; `TextField` border turns `primary` on focus.
- [ ] **Step 2: Run** `npx jest src/ui` → FAIL.
- [ ] **Step 3: Implement** the parts above on tokens only (these files may use numbers from `tokens.ts`; they may not use hex literals — colours come from the palette).
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit && npm run lint` → PASS (existing screen tests must still pass: labels and roles unchanged).
- [ ] **Step 5: Commit** `feat(mobile): rebuild shared UI parts on the design tokens`.

### Task 4: Consistency guard

**Files:**
- Create: `mobile/src/__tests__/style-guard.test.ts`

**Interfaces:**
- Produces: `PENDING` — an exported-in-file array of paths not yet migrated; later tasks delete their entries.

- [ ] **Step 1: Write the guard test.** Scan every `.tsx` under `mobile/app/` and `mobile/src/` except `src/ui/`, `src/theme/` and test files. Fail a file (not in `PENDING`) that contains any of: a hex colour literal (`'#` / `"#` followed by 3–8 hex digits); `fontSize:`, `fontWeight:`, `borderRadius:`, `lineHeight:` with a numeric literal; `padding*:`, `margin*:`, `gap:` with a numeric literal other than `0`; `rgba(`. Layout numbers (`width`, `height`, `flex`, `left`, `top`) are allowed (grid geometry). Also fail if any `PENDING` entry no longer exists or already passes (so the list only shrinks).
- [ ] **Step 2: Fill `PENDING`** with every file that currently fails (run the test, copy the list). Run → PASS.
- [ ] **Step 3: Commit** `test(mobile): style guard — no literal colours/sizes outside theme and ui`.

### Task 5: Bugün screen

**Files:**
- Modify: `mobile/app/(app)/(tabs)/(today)/today.tsx`, `mobile/src/i18n/tr.json`
- Test: the existing Today test file (find with `grep -rl "today-section" mobile/src`), remove `today.tsx` from `PENDING`

**Interfaces:**
- Consumes: `ScreenHeader`, `Segmented`, `ListRow` with `left={<Avatar …/>}`, `StatusBadge`, `Fab`, `Card`, tokens.

- [ ] **Step 1: Failing tests:** header shows the date overline (e.g. `Salı · 9 Aralık`, Turkish, from the device date) and title `Bugün`; summary shows `3 gelecek`, `1 çıkacak` (counts of the existing arrivals / departures lists) and `14 boş oda` from `GET /api/pensions/{pid}/availability` with `checkIn=today, checkOut=tomorrow, guests=1` (count of `rooms`); when that query errors the free-room box is absent and the rest renders; segment labels have no counts; a row shows the guest's initials; editor sees the Fab labelled `Yeni rezervasyon` that pushes `/stays/new`; viewer sees no Fab.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** per `stil-yonu-v2.html`: summary = one row of three small `Card`s (number in `bodyStrong`/primary for "gelecek"), keep every existing button/label/section (attention section, Geldi, Ödeme alındı, notification-tap segment logic). New strings in `tr.json` under `today.summary.*` and `today.newBooking`.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): Bugün screen redesign with day summary`.

### Task 6: Occupancy grid and occupancy screen

**Files:**
- Modify: `mobile/src/stays/OccupancyGrid.tsx`, `mobile/src/stays/gridLayout.ts` (only if a size must change), `mobile/app/(app)/(tabs)/(occupancy)/occupancy.tsx`, `mobile/src/stays/OccupancySearch.tsx`, `mobile/src/i18n/tr.json`
- Create: `mobile/src/stays/GridLegend.tsx`
- Test: existing grid / occupancy tests, `gridLayout.test.ts`; remove these files from `PENDING`

**Interfaces:**
- Consumes: `initials`, `kindStyle` (`src/stays/visual.ts`), palette `status.*.fill/onFill`, `ScreenHeader`, `Fab`, `Icon`.

- [ ] **Step 1: Failing tests:** a kat band row shows the full kat name (`numberOfLines` not truncating a 20-character name at default width; assert the name text has no `numberOfLines={1}` cut inside the 80 dp column — the band text spans the screen width and stays visible while the body scrolls horizontally); today's header cell contains the text `BUGÜN`; a bar's visible text is the guest's initials (`AY`) while its `accessibilityLabel` (`stays.barLabel`) is unchanged; the legend lists all six states with their symbols; editor sees the Fab (`Yeni rezervasyon` → `/stays/new`), viewer does not.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** per `doluluk.html`: header `ScreenHeader` with title `Doluluk` and the existing Bugün button as a pill on the right; month label between the existing ‹ › arrows (`Icon chevronLeft/Right`, same 30-day behaviour); band = `surfaceAlt` strip, `type.label`; today column `primarySoft` tint and header filled `primary` with `onPrimary` text; bars filled with `status.fill`, text `onFill`, radius `md`, checked-out = transparent with dashed border, option keeps stripes, unpaid shows a small `unpaid.fill` ₺ tag at the bar end; legend under the grid. `OccupancySearch` moves to the shared parts (its `−`/`+` become `Stepper`).
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): occupancy grid redesign with initials, legend and today marker`.

### Task 7: Booking forms (new and edit)

**Files:**
- Modify: `mobile/app/(app)/stays/new.tsx`, `mobile/app/(app)/stays/[sid]/edit.tsx`, `mobile/src/stays/RoomCard.tsx`, `mobile/src/stays/CheckInSheet.tsx`
- Test: `mobile/src/__tests__/booking-new.test.tsx`, edit tests; remove these files from `PENDING`

**Interfaces:**
- Consumes: `SectionHeader`, `TextField` (`trailing` for the visits badge), `NightsPicker`, `Card`, `Stepper`, `ActionBar`, `Button`.

- [ ] **Step 1: Failing tests:** sections `Misafir`, `Tarihler`, `Odalar` are headers; the visit count is shown as a badge inside the name field (existing text `stays.visits`); `Kaydet` and `Opsiyonlu kaydet` are inside the sticky `ActionBar` (assert by `testID="action-bar"` containing both) with `Kaydet` primary and `Opsiyonlu kaydet` secondary; the edit form's save button is the same `primary` button in the same `ActionBar`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** per `form-detay.html` (left phone). Room cards are `Card`s; "Oda ekle" is a `secondary` button with `icon="add"`. All 41 existing booking tests keep passing.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): booking form redesign with sticky action bar`.

### Task 8: Stay detail

**Files:**
- Modify: `mobile/app/(app)/(tabs)/(occupancy,today,guests)/stays/[sid]/index.tsx`
- Test: existing stay detail tests; remove the file from `PENDING`

**Interfaces:**
- Consumes: `stayActions` (`src/stays/stayActions.ts`, unchanged), `Avatar`, `Card`, `StatusBadge`, `ActionBar`, `Button`, `Icon`.

- [ ] **Step 1: Failing tests:** header shows `Avatar` initials, guest name, phone; a row of three equal buttons `Ara`, `WhatsApp`, `Paylaş` (existing labels/handlers; `share` is taken out of the bottom actions and shown here, for viewers too); the first action from `stayActions` other than `share` and `cancel` is the only `primary` button in the `ActionBar`; other actions are `secondary`; `cancel` is a `danger` text button at the end; a viewer sees only the top row's Paylaş (and Ara/WhatsApp as today).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** per `form-detay.html` (right phone): room card (status badge, dates, guests, note), separate card for deposit and payment, modals/sheets (deposit, cancel scope) on the shared parts.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): stay detail redesign`.

### Task 9: Guests

**Files:**
- Modify: `mobile/app/(app)/(tabs)/(guests)/guests.tsx`, `mobile/app/(app)/(tabs)/(occupancy,today,guests)/guests/[gid].tsx`, `mobile/src/settings/StayList.tsx`
- Test: existing guests tests; remove these from `PENDING`

- [ ] **Step 1: Failing tests:** guest rows have an `Avatar` with initials; search box uses `TextField` with `Icon search` and the existing ✕ (`close`) clear; guest detail header matches the stay detail header (same `Avatar size={52}` + name + phone + same Ara/WhatsApp buttons).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4:** `npm test && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): guests screens redesign`.

### Task 10: Settings

**Files:**
- Modify: every file in `mobile/app/(app)/(tabs)/settings/` and `mobile/app/(app)/settings/room/new.tsx`
- Test: existing settings tests; remove these from `PENDING`

- [ ] **Step 1: Failing tests:** settings index rows are `ListRow`s grouped under `SectionHeader`s; every save button in settings forms is the `primary` `Button` inside `ActionBar`; every destructive action (archive, remove member, revoke invite) is `danger`; "Bu kata oda ekle" is a `secondary` button with `icon="add"`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4:** `npm test && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): settings screens redesign`.

### Task 11: First-run and remaining screens

**Files:**
- Modify: `mobile/app/sign-in.tsx`, `app/onboarding/*.tsx`, `app/setup/index.tsx`, `app/choose-pension.tsx`, `app/update-required.tsx`, `app/_layout.tsx` (loading/error view), `mobile/src/setup/GroupChips.tsx`, `mobile/src/setup/RoomTiles.tsx`, and any file still in `PENDING`
- Test: existing tests; `style-guard.test.ts`

- [ ] **Step 1: Make `PENDING` empty** (delete the array's entries as each file is migrated; the guard's "entry still failing" check keeps you honest).
- [ ] **Step 2: Implement** on the shared parts; setup room tiles use `Card` look and `Stepper`; sign-in centres the app name in `type.title` with the Google button as `primary`.
- [ ] **Step 3: Run** `npm test && npx tsc --noEmit && npm run lint` → PASS with `PENDING = []`.
- [ ] **Step 4: Commit** `feat(mobile): first-run screens redesign; style guard complete`.
