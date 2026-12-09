# Plan 10 — Feedback 3 (after the Plan 9 design) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Apply the user's 13 approved feedback items on the Plan 9 design.

**Architecture:** Shared parts in `mobile/src/ui/` change first (sizes, three button kinds, own confirm dialog, no sticky bars, keyboard handling); screens follow. One backend change (invite name).

**Tech Stack:** Expo SDK 58, RN 0.88, Expo Router, TanStack Query, i18next (tr), jest + RNTL; Spring Boot + Flyway + PostgreSQL backend.

**Spec:** the approved item list below (user approved it verbatim on 2026-12-10: "Evet, hepsi tamam").

## Spec (approved items)

1. Theme switch: Ayarlar gets a "Görünüm" row with three choices **Sistem / Açık / Koyu**, default Sistem; stored on the phone, survives restarts.
2. New-booking form: "Vazgeç" leaves the header top-left. The header shows a normal back arrow (same look as other screens). "Vazgeç" (grey text) goes under Kaydet / Opsiyonlu kaydet at the end of the form. Back arrow, Android back and Vazgeç all ask the same dialog (item 6) when there are unsaved changes. Same for every form that uses FormCancel.
3. Search history (Doluluk/Takvim search view): small chips that wrap, instead of full-width rows.
4. All buttons ~15–20% smaller (primary, secondary, danger, Fab "+", icon buttons), slightly smaller text. Touch area never below 44 dp.
5. Keyboard: the focused input must always be visible above the keyboard. Use `react-native-keyboard-controller` (KeyboardProvider at root, KeyboardAwareScrollView in Screen). Needs a new APK: bump app version to 1.1.0 (runtimeVersion policy is appVersion, so old APKs won't receive the update). Note fields (multiline) grow as you type. Review every form (new booking, edit booking, guest edit, room new/edit, group, pension, personal, team, onboarding, setup).
6. Own confirm dialog: centred, themed, title + optional message + buttons. Replaces every `Alert.alert` (discard changes, cancel booking, archive room, merge guests, remove member, revoke invite, personal settings). Discard dialog: "Düzenlemeye devam et" / "Çık". Destructive confirm button is red.
7. New-booking room card: "Kaldır" becomes a small ✕ icon button in the card's top-right corner, same place/look on every room card (new and edit booking).
   7.1. When a room with a conflict ("dolu") notice is in the selection and the user adds another room, the conflicted room(s) are removed automatically. Non-conflicted rooms stay.
8. No sticky bottom bars anywhere: action buttons sit at the end of the content, in the scroll flow. Applies to all 13 screens that use `bar=`. (The undo snackbar on stay detail is transient and may float at the bottom.)
9. Bottom sheets: add the phone's bottom safe-area inset under the content ("Hangi odalar geldi" Vazgeç was squeezed against the nav bar).
10. Bugün day summary: tapping "gelecek" selects the Gelecekler segment, "çıkacak" selects Çıkacaklar. "boş oda" does nothing.
11. Bugün cards: info on top full width (avatar, oda · name, kişi/gece) then tags (Ödenmedi, ⚠ …), then the buttons in one row below, equal width. The list gets bottom padding so the "+" Fab never covers the last card's buttons.
12. Invites: "Davet oluştur" first asks "Kimin için?" (a name, required). Team page lists invites as small rows "Name · N gün kaldı". Tapping one opens an invite detail screen with the big code, Paylaş and İptal et. Backend: invite gets a `name` column (Flyway migration); old invites show "İsimsiz".
   12.1. Only three button kinds in the app: **primary** (filled), **secondary** (outlined, primary colour), **danger** (outlined, red; destroy/cancel acts: İptal et, Sil, Arşivle, Çıkar). Single exception: "Vazgeç" stays grey text (quiet) because it only leaves. TextLink goes away (its uses become secondary Buttons). A test enforces this.
13. Rename "Doluluk" to "Takvim" everywhere user-visible (tab, titles, texts).

## Global Constraints

- Every user-visible string is Turkish and comes from i18n (`mobile/src/i18n/`); no inline UI strings.
- Style guard (`mobile/src/__tests__/style-guard.test.ts`) stays green: screens use theme tokens only.
- Consistency rule (user): a control used in one place looks and behaves exactly the same everywhere.
- Before using a library API, check current docs with Context7 (project rule).
- Tests: `cd mobile && npx jest`, `npx tsc --noEmit`, `npx eslint .` must pass; backend `cd backend && ./mvnw test` when backend changes.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Do not push, merge or publish; the controller does that.

## Review Focus

- Large font size (Android font scale 1.3): smaller buttons must not clip their labels.
- Keyboard open on a long form: the field being typed in stays visible (Android).
- Dirty form + Android hardware back: the own dialog appears, "Çık" leaves, "Düzenlemeye devam et" stays.
- A booking with two rooms where only one conflicts: adding a third room removes only the conflicted one.
- Old invites without a name (backend returns null) render "İsimsiz" and still open.

---

### Task 1: Button sizes and the three button kinds (items 4, 12.1)

**Files:** `mobile/src/theme/tokens.ts`, `mobile/src/ui/Button.tsx`, `Fab.tsx`, `IconButton.tsx`, remove `TextLink.tsx` and its uses (`app/(app)/stays/new.tsx`, `app/(app)/stays/[sid]/edit.tsx`), every screen using `variant="danger"`/`"quiet"`; tests in `src/ui/Button.test.tsx` and a new guard test `src/__tests__/button-guard.test.ts`.

- [ ] `hit.min` 48 → 44. Button: minHeight 44, paddingVertical `space.sm`, paddingHorizontal `space.lg`, title `type.bodyStrong`. Fab 56 → 48, icon 28 → 24. IconButton square 36 → 32, icon 20 → 18.
- [ ] `danger` variant becomes outlined red: `borderColor: colors.danger, borderWidth: 1.5`, red text (same shape as secondary). `quiet` stays grey text.
- [ ] Remove TextLink; its uses become `variant="secondary"` Buttons (not fullWidth unless the surrounding buttons are).
- [ ] Guard test (scans `app/` and `src/` except `src/ui` and tests): no `TextLink`; every `variant="quiet"` Button's title is `t('common.cancel')`; no `Pressable`/`TouchableOpacity` with `accessibilityRole="button"` outside `src/ui` (add a PENDING-style allowlist only for real non-button rows like list rows/cards if needed, each with a one-line reason).
- [ ] Button tests: danger has a red border; sizes from tokens.
- [ ] Commit.

### Task 2: Own confirm dialog and form cancel (items 2, 6, 9)

**Files:** create `mobile/src/ui/Dialog.tsx` (+ test), root layout `mobile/app/_layout.tsx` (provider), `src/ui/FormCancel.tsx` (+ test), `src/ui/Sheet.tsx`, every `Alert.alert` caller (see list in item 6), every form using FormCancel.

**Interfaces — Produces:**
- `DialogProvider` (wraps the app) and `useConfirm(): (opts: { title: string; message?: string; confirmLabel: string; cancelLabel?: string; destructive?: boolean }) => Promise<boolean>`. Without `cancelLabel` it shows only the confirm button (info dialog).
- Dialog look: centred card (`colors.surface`, `radius.lg`), dimmed backdrop `colors.overlay`, buttons stacked full width: confirm (`danger` if destructive else `primary`), then cancel (`secondary`). Backdrop tap / Android back = cancel.
- `useFormCancel(dirty: boolean): () => void` — returns the cancel handler (asks the discard dialog when dirty: title `form.discardTitle`, confirm `form.discard` = "Çık" destructive, cancel `form.keepEditing` = "Düzenlemeye devam et"), also hooks Android back.
- `FormCancel` no longer renders a header "Vazgeç": the header's left shows the standard back arrow (same icon/look as other stack screens, see `src/ui/stackOptions.ts`) whose press calls the same cancel handler. Each form renders `<Button variant="quiet" title={t('common.cancel')} onPress={cancel} fullWidth />` as the last action at the end of the form.

- [ ] Write Dialog + useConfirm tests (confirm resolves true, cancel/back resolves false, destructive confirm uses danger).
- [ ] Implement; replace every `Alert.alert` in app/src (non-test). Add a guard: no `Alert.alert` outside tests.
- [ ] FormCancel/useFormCancel change + update its tests (they currently mock Alert).
- [ ] Sheet: `paddingBottom = insets.bottom + space.lg` via `useSafeAreaInsets`.
- [ ] Commit.

### Task 3: No sticky bars + keyboard (items 5, 8)

**Files:** `mobile/package.json` (add `react-native-keyboard-controller` via `npx expo install`), `mobile/app.json` (version 1.1.0), root layout (KeyboardProvider), `src/ui/Screen.tsx` (+ test), `src/ui/ActionBar.tsx`, the 13 screens with `bar=`, `src/ui/TextField.tsx` (multiline autogrow).

- [ ] Context7: react-native-keyboard-controller setup for Expo (KeyboardProvider, KeyboardAwareScrollView props, jest mock).
- [ ] Screen: drop `bar`; scroll screens use `KeyboardAwareScrollView` (keep `keyboardShouldPersistTaps="handled"`, scrollRef, onContentSizeChange, testID `screen-scroll`); add `overlay?: ReactNode` rendered absolutely at the bottom above the safe area (for UndoBar). Remove KeyboardAvoidingView.
- [ ] ActionBar becomes an inline block placed as the last child of the content (no border, no SafeAreaView, no background); keeps `message` and stretched children. Keep the name.
- [ ] Move every screen's bar content to the end of its content; stay detail's undo bar uses `overlay`. Keep the stay-detail test "the scroll view survives cancel and undo" green.
- [ ] Multiline TextField grows with content (min 3 lines, no fixed height).
- [ ] Commit.

### Task 4: New/edit booking room cards (items 7, 7.1)

**Files:** `mobile/app/(app)/stays/new.tsx`, `app/(app)/stays/[sid]/edit.tsx` and the room card component they share (find it), tests in `src/__tests__/`.

- [ ] Room card: the remove action is an `IconButton icon="close"` (accessibilityLabel from the existing remove key) in the card's top-right corner; the old text "Kaldır" button is gone. Same in both screens.
- [ ] Adding a room while the selection holds a room with a conflict notice removes the conflicted room(s) and their notices; others stay. Test: rooms A (conflict) + B (ok), add C → selection B, C.
- [ ] Commit.

### Task 5: Bugün and search history (items 3, 10, 11)

**Files:** `mobile/app/(app)/(tabs)/(today)/today.tsx` and its card component, the day-summary component, the search view of `app/(app)/(tabs)/(occupancy)/occupancy.tsx` (search history), tests.

- [ ] Summary tiles "gelecek"/"çıkacak" are buttons (accessibilityRole button) that set the segment; "boş oda" is plain.
- [ ] Card layout per item 11; buttons in a row with `flex: 1` each.
- [ ] Today list content gets bottom padding of Fab size + `space.lg` so the Fab never covers the last card. Same for any other list with a Fab.
- [ ] Search history: wrapping row of small chips (use the shared ChoiceChip look or Tag; no new look); tapping runs the search as before; "Geçmişi temizle" keeps working.
- [ ] Commit.

### Task 6: Invites with a name (item 12)

**Files:** backend `team/InviteCode.java`, `TeamDtos.java`, `TeamService.java`, `TeamController.java`, new `backend/src/main/resources/db/migration/V7__invite_name.sql`, backend tests; mobile `app/(app)/(tabs)/settings/team.tsx`, new `app/(app)/(tabs)/settings/invite/[iid].tsx`, team API hooks, i18n, tests.

- [ ] Backend: nullable `name varchar(60)` column; create-invite request requires a non-blank name (trimmed, max 60, 400 otherwise); list/create responses include `name`. Tests.
- [ ] Mobile: "Davet oluştur" opens a small form (Sheet or screen; use the existing Sheet) asking "Kimin için?" → creates → navigates to the invite detail. Team page invite rows: `ListRow` "Name · N gün kaldı" (null name → "İsimsiz"). Detail: big code (`type.code`), Paylaş (secondary), İptal et (danger, confirm dialog via useConfirm), then back to team.
- [ ] Commit.

### Task 7: Theme choice and Takvim (items 1, 13)

**Files:** `mobile/src/theme/useTheme.ts` (+ new preference module), root layout, `app/(app)/(tabs)/settings/index.tsx`, i18n, tests.

- [ ] Context7: RN `Appearance.setColorScheme` (current accepted values) and expo-secure-store.
- [ ] Preference `'system' | 'light' | 'dark'` stored with expo-secure-store; applied at startup with `Appearance.setColorScheme` (system = unspecified). Ayarlar row "Görünüm" with a Segmented control Sistem / Açık / Koyu.
- [ ] Rename every user-visible "Doluluk" to "Takvim" (i18n values; keep route names/keys).
- [ ] Commit.
