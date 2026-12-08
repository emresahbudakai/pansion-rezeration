# Plan 8 — Geri bildirim 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the second round of field feedback from the user's test APK (18 items, approved 2026-12-08).

**Architecture:** Mostly mobile (Expo / React Native, Expo Router) changes in existing screens and shared UI components; a small backend part (notification text, push payload, limits, notification flag). No visual redesign (that is Plan 9).

**Tech Stack:** Spring Boot 4.2 / Java 25 / Flyway / PostgreSQL 18; Expo SDK 58, React Native 0.88, TypeScript 6, Expo Router, TanStack Query, i18next, jest + @testing-library/react-native.

**Spec:** this plan carries the approved decisions itself (the item list below, numbered as the user wrote it). Background: `docs/superpowers/specs/2026-12-03-pansiyon-rezervasyon-design.md`, `ILERLEME.md`.

## Global Constraints

- All user-facing text comes from `mobile/src/i18n/tr.json` (Turkish) or `backend/src/main/resources/i18n/notifications.properties`. No hard-coded strings in components.
- Room label is always via `roomLabel` (mobile) / `RoomLabels.label` (backend): "Oda 3".
- Status never only by colour: every state also has a symbol/text.
- Before using a library API not already used in the code, check Context7 docs (project rule).
- Backend: `./mvnw verify` green. Mobile: `npm test`, `npx tsc --noEmit`, `npm run lint` green in `mobile/`.
- After any backend API/DTO change run `npm run gen:api` in `mobile/` (backend's `openapi.json` must be regenerated as the project already does; follow `backend/README.md`).
- Commit after each task, message in English, conventional style, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Approved decisions (item → task)

1. Today > Çıkacaklar: an arrived stay shows no "Geldi ✓"; instead payment state: "✓ Ödendi" or "₺ Ödenmedi" + "Ödeme alındı" button. A not-yet-checked-in stay keeps ⚠ + "Geldi". → Task 5
2. Phone input: limit digits. Starts with `0`: max 11 digits; starts with `+90` or `90`: max 12 digits; other `+` prefix: max 15 digits; otherwise max 10. Spaces from formatting do not count. → Task 3
3. Night chips: 1 / 2 / 3 / 5 / 7 / 10. → Task 3
4. Notification time shows +1 hour after save: TimeField builds the picker Date on 2000-01-01 (Turkey was UTC+2 then, +3 now). Use today's date with the given hour/minute. → Task 3
6. Morning notification: one line per room, `Oda 5 · Emre · 2 kişi`, joined with `\n`; max 5 lines then `+3 oda daha` on its own line. → Task 1
7. Setup room tiles: grid, 3 per row, a lone last tile centred. Bed limit per room 20 (was 50). Room limit per pension 500 (backend enforced). → Task 8
9. Occupancy search: if no active room has `beds` large enough for the guest count (use `maxGuests(beds)` like the search does), show "Pansiyonda {n} kişilik oda yok (en büyük oda {max} kişilik)." instead of "Bu tarihlerde uygun oda yok". → Task 7
10. Remove the personal "Bana bildirim gönder" switch; everyone gets notifications. Foreground notifications play sound. New Android channel `reservations`, importance HIGH, vibration on; backend sends `channelId: "reservations"`, `priority: "high"`. → Tasks 1, 2
11. Rename "Grup" → "Kat" in all user-facing text; settings has a single "Odalar" screen listing rooms under kat headers, each header with "Adı düzenle" and "Bu kata oda ekle"; no separate group list. Code identifiers (`group`) stay. → Task 9
8, 12. Occupancy grid: fixed left room column and fixed date header row, both perfectly aligned from one set of size constants; 5 day columns visible, horizontal scroll up to 30 days; a "Bugün" button scrolls back to today. → Task 6
13. Tabs: switching to a tab returns to where it was left; tapping the already-active tab pops its stack to the root. → Task 4
14, 15. New booking with several rooms: room cards collapse to one summary line (`Oda 3 · 2 kişi · 3 gece`) except the one being edited; each card has "Bu odanın tarihleri farklı" which reveals its own date + nights for that room. Common dates stay the default. → Task 10
16. Tapping empty space closes the keyboard on every screen. → Task 3
17. Guest search: last 5 search phrases saved on the device per pension (expo-secure-store), shown when the box is focused and empty, "Geçmişi temizle" at the end; ✕ in the box clears the text; history deleted on sign-out. → Task 11
18. Occupancy search (date + guests) gets the same NightsPicker. → Task 7

## Review Focus

- Existing data with `beds > 20`: backend must still return and update those rooms when beds is not changed (validation only on given values). Test in Task 8.
- Pension already at 500 rooms: range create that would exceed returns 409/422 with a clear code, none created (all-or-nothing). Test in Task 8.
- Phone pasted with spaces/dashes longer than the limit: truncated to the limit, not rejected silently with a garbled value. Test in Task 3.
- Grid with 0 rooms or a kat with no rooms: no crash, headers still aligned. Test in Task 6.
- Per-room dates: one room's own dates conflict while others don't — conflict shown on that card only, nothing saved. Test in Task 10.

---

### Task 1: Backend — notification text, push payload, everyone notified

**Files:**
- Modify: `backend/src/main/java/com/pansiyonapp/notification/NotificationTexts.java`, `backend/src/main/resources/i18n/notifications.properties`, `backend/src/main/java/com/pansiyonapp/notification/ExpoPushClient.java`
- Create: `backend/src/main/resources/db/migration/V6__notify_everyone.sql`
- Modify: wherever new memberships set `notificationsEnabled` (team / invite join code) so new members default to `true`
- Test: existing `NotificationTexts` / `ExpoPushClient` / daily notification tests

**Interfaces:** Produces push payload keys `channelId: "reservations"`, `priority: "high"` (Task 2 creates the channel with the same id). `PATCH` my-membership endpoint for the flag stays (mobile stops using it).

- [ ] Test: `morning()` with 2 lines → body `"Oda 5 · Emre · 2 kişi\nOda 6 · Hatice · 2 kişi"`; with 7 lines → 5 lines + `"\n+2 oda daha"`. Evening/option/unpaid texts unchanged.
- [ ] Test: payload contains `channelId=reservations`, `priority=high`, `sound=default`.
- [ ] Test: a VIEWER who joins via invite has notifications enabled; after V6 every existing membership has `notifications_enabled = true`.
- [ ] Implement: `morning.line={0} · {1} · {2} kişi`, separator `"\n"` for morning, new key `list.moreLine=+{0} oda daha` used when separator is a newline. V6: `update membership set notifications_enabled = true;` (check real table name in V1).
- [ ] Run `./mvnw verify` → green. Commit.

### Task 2: Mobile — notification channel, foreground sound, remove personal switch

**Files:**
- Modify: `mobile/src/notifications/push.ts`, `mobile/app/(app)/(tabs)/settings/personal.tsx`, `mobile/src/i18n/tr.json`
- Test: `mobile/src/__tests__/personal.test.tsx`, push tests if present

**Interfaces:** Consumes channel id `reservations` (Task 1).

- [ ] Test: handler returns `shouldPlaySound: true`; Android channel created with id `reservations`, `importance: AndroidImportance.HIGH`, a `vibrationPattern`, sound default (check expo-notifications docs via Context7).
- [ ] Test: personal settings no longer renders the "Bana bildirim gönder" switch; "Deneme bildirimi gönder" still works.
- [ ] Implement; remove now-unused code/keys this change orphans. Keep the old `default` channel creation out (Android keeps it; harmless).
- [ ] Run mobile checks → green. Commit.

### Task 3: Shared inputs — time fix, nights chips, phone limit, keyboard dismiss

**Files:**
- Modify: `mobile/src/ui/TimeField.tsx`, `mobile/src/ui/NightsPicker.tsx`, `mobile/src/stays/phone.ts`, the phone input usage (`TextField` callers in `mobile/app/(app)/stays/new.tsx`, `edit.tsx`, guest edit in `guests/[gid].tsx`), `mobile/src/ui/Screen.tsx`
- Test: `mobile/src/stays/phone.test.ts`, TimeField/NightsPicker tests

**Interfaces:** Produces `limitPhoneDigits(text: string): string` in `phone.ts` (returns text cut after the max digit count per item 2; non-digit chars after the cut removed). `CHIPS = [1, 2, 3, 5, 7, 10]`.

- [ ] Test: `timeToPickerDate('08:30')` has today's year/month/day and 08:30 local; round trip `pickerDateToTime(timeToPickerDate(x)) === x` for 00:00, 08:00, 23:59 (export both for test).
- [ ] Test: `limitPhoneDigits('053212345678')` → 11 digits; `'+90 532 123 45 678'` → 12 digits; `'+49 1512 3456 78901'` → 15 digits; `'5321234567890'` → 10 digits; pasted `'0532-123-45-67-8'` → `'0532-123-45-67'` (or equivalent 11 digits).
- [ ] Test: NightsPicker shows 10 chip when max ≥ 10.
- [ ] Implement keyboard dismiss in `Screen`: ScrollView `keyboardShouldPersistTaps="handled"` + `keyboardDismissMode="on-drag"`, non-scroll variant wrapped in `Pressable`/`TouchableWithoutFeedback` with `Keyboard.dismiss` and `accessible={false}`. Check forms/modals that don't use `Screen` (`stays/new.tsx`, `edit.tsx`, setup) and apply the same.
- [ ] Run mobile checks → green. Commit.

### Task 4: Tabs — re-tap pops to root

**Files:** Modify `mobile/app/(app)/(tabs)/_layout.tsx` (and stack layouts if needed). Test: `mobile/src/__tests__/navigation.test.tsx`.

- [ ] Test: in Settings open Pansiyon, switch to Doluluk, switch back → Pansiyon is shown; tap Settings tab again → settings index shown. Same for Doluluk with a stay detail open.
- [ ] Implement only if the test fails (React Navigation may already do this); use `listeners.tabPress` + `router.dismissTo`/`popToTop` per Expo Router docs (Context7).
- [ ] Run checks. Commit.

### Task 5: Today > Çıkacaklar payment badge

**Files:** Modify `mobile/app/(app)/(tabs)/(today)/today.tsx`, `tr.json`. Test: `mobile/src/__tests__/today.test.tsx`.

- [ ] Test: checked-in departing stay with `paid=false` shows "₺ Ödenmedi" and "Ödeme alındı" button, no "Geldi" mark; with `paid=true` shows "✓ Ödendi" and no button; a not checked-in departing stay still shows ⚠ and "Geldi".
- [ ] Implement. Run checks. Commit.

### Task 6: Occupancy grid — aligned, sticky header + column, 30 days

**Files:** Modify `mobile/src/stays/OccupancyGrid.tsx`, `mobile/src/stays/occupancyView.ts`, `mobile/src/stays/layoutBars.ts` as needed, `mobile/app/(app)/(tabs)/(occupancy)/occupancy.tsx`. Test: `mobile/src/__tests__/occupancy.test.tsx` + unit tests.

**Interfaces:** One constants object (e.g. `GRID = { rowHeight, headerHeight, groupHeaderHeight, roomColWidth, dayWidth }`) used by both the fixed column and the scroll body. Fetch `days=30` (backend max 31). `dayWidth = (windowWidth - roomColWidth) / 5`.

- [ ] Test: fixed column and body produce the same row sequence (kat header rows + room rows) and heights; empty pension and empty kat render without crash.
- [ ] Test: "Bugün" button calls scroll to x=0 (horizontal) after scrolling right.
- [ ] Implement: vertical `ScrollView` containing [fixed column | horizontal ScrollView of body]; date header outside the vertical scroll, its horizontal offset synced from the body's `onScroll` (`scrollTo` without animation, `scrollEventThrottle={16}`); kat header stays a full-width band (Plan 7) — render its label in the fixed column and an empty band in the body with the same height and colour.
- [ ] Run checks. Commit.

### Task 7: Occupancy search — "no such room" + nights chips

**Files:** Modify `mobile/src/stays/OccupancySearch.tsx`, `tr.json`. Test: `mobile/src/__tests__/occupancy-search.test.tsx`.

- [ ] Test: rooms with max beds 5, search 6 guests → "Pansiyonda 6 kişilik oda yok (en büyük oda 5 kişilik)."; search 2 guests with all full → old "uygun oda yok" text.
- [ ] Test: NightsPicker present; choosing 3 sets check-out = check-in + 3.
- [ ] Implement using the rooms list already used by the app (`useStructure` or the rooms query) and `maxGuests`. Run checks. Commit.

### Task 8: Setup grid + limits (beds 20, rooms 500)

**Files:** Backend `RoomDtos.java` (`@Max(20)` for `beds`/`defaultBeds`), room service (count check), error code in `Problem` mapping, tests; mobile `mobile/src/setup/RoomTiles.tsx`, setup bed stepper max, room edit stepper max, `tr.json`, `npm run gen:api`.

**Interfaces:** Backend error `409 ROOM_LIMIT` (pension would exceed 500 active+archived rooms; nothing created). Mobile constant `BEDS_MAX = 20` in `mobile/src/stays/limits.ts`.

- [ ] Backend tests: create range taking count to 501 → 409 `ROOM_LIMIT`, zero rooms created; beds 21 → 400; updating a room's name when it has beds 30 (inserted directly) → OK.
- [ ] Mobile tests: tiles render in rows of 3, last lone tile centred (style check); bed stepper stops at 20; `ROOM_LIMIT` shows its message.
- [ ] Implement. Run both checks. Commit.

### Task 9: "Grup" → "Kat", single Odalar screen

**Files:** Modify `tr.json` (all user-facing "Grup/grup" → "Kat/kat"; setup question "Hangi katı ekliyorsunuz?"), `mobile/app/(app)/(tabs)/settings/index.tsx`, `rooms.tsx`, `group/[gid].tsx` (kept as the "Adı düzenle" target), `mobile/src/settings/useStructure.ts` if needed. Test: `settings-tab.test.tsx`, `settings-room.test.tsx`.

- [ ] Test: settings index has "Odalar" entry and no separate groups entry; Odalar lists rooms under kat headers; header has "Adı düzenle" (opens kat edit) and "Bu kata oda ekle" (opens new room with that kat preselected); no "Grup" text anywhere in `tr.json` values.
- [ ] Implement. Run checks. Commit.

### Task 10: New booking — collapsible room cards, per-room dates

**Files:** Modify `mobile/app/(app)/stays/new.tsx`, `mobile/src/stays/bookingForm.ts` (+ test), `tr.json`. Test: `booking-new.test.tsx`, `bookingForm.test.ts`.

**Interfaces:** Room entry gains `ownDates: { checkIn: string; nights: number } | null`; request builder sends each room's own range when set, otherwise the common one (backend `RoomRange` already per room).

- [ ] Test: adding a second room collapses the first into `Oda 3 · 2 kişi · 3 gece`; tapping it expands it and collapses the other.
- [ ] Test: "Bu odanın tarihleri farklı" on room 2 with 2 nights → request has room 1 common range, room 2 own range.
- [ ] Test: conflict on room 2 only → conflict notice on room 2's card, nothing saved.
- [ ] Implement. Run checks. Commit.

### Task 11: Guest search history + clear

**Files:** Create `mobile/src/guests/searchHistory.ts` (+ test); modify `mobile/app/(app)/(tabs)/(guests)/guests.tsx`, sign-out path in `mobile/src/session/SessionProvider.tsx`, `tr.json`.

**Interfaces:** `loadHistory(pensionId): Promise<string[]>`, `addToHistory(pensionId, phrase): Promise<string[]>` (trimmed, ≥2 chars, case-insensitive dedupe, newest first, max 5), `clearHistory(pensionId)`, `clearAllHistory()`; store in expo-secure-store key `guestSearchHistory.<pensionId>`. A phrase is saved when the search settles (debounced query runs) or on submit — pick submit + result tap, document it.

- [ ] Unit tests for the rules above.
- [ ] Screen tests: focus empty box shows history; tapping one fills the box; "Geçmişi temizle" empties; ✕ clears text; sign-out clears history.
- [ ] Implement. Run checks. Commit.
