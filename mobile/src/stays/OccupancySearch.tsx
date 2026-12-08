import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useCan, useSession } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { useStructure } from '@/settings/useStructure';
import { addDays, nightsBetween, todayIn } from '@/stays/dates';
import { STAY_NIGHTS_MAX } from '@/stays/limits';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { DateField } from '@/ui/DateField';
import { ErrorText } from '@/ui/ErrorText';
import { NightsPicker } from '@/ui/NightsPicker';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';

const MIN_GUESTS = 1;
const MAX_GUESTS = 30;
const DEFAULT_GUESTS = 2;
const SEARCH_DELAY_MS = 400;

type Params = { checkIn: string; checkOut: string; guests: number };

export function OccupancySearch() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';
  const pension = useQuery({
    queryKey: pensionQueryKey(pensionId),
    queryFn: async () => unwrap(await api.GET('/api/pensions/{pid}', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });

  if (!pension.data) {
    return pension.error ? (
      <>
        <ErrorText message={errorMessage(pension.error, t)} />
        <Button title={t('common.retry')} variant="secondary" onPress={() => void pension.refetch()} />
      </>
    ) : (
      <Text style={{ color: colors.text }}>{t('common.loading')}</Text>
    );
  }
  return <SearchForm pensionId={pensionId} today={todayIn(pension.data.timezone)} />;
}

function SearchForm({ pensionId, today }: { pensionId: string; today: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { edit } = useCan();
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(addDays(today, 1));
  const [guests, setGuests] = useState(DEFAULT_GUESTS);
  // The inputs settle for a moment before they are searched, so quick taps send one request.
  const [searched, setSearched] = useState<Params>({
    checkIn: today,
    checkOut: addDays(today, 1),
    guests: DEFAULT_GUESTS,
  });
  const [selected, setSelected] = useState<string[]>([]);
  const structure = useStructure();

  useEffect(() => {
    const timer = setTimeout(
      () =>
        setSearched((prev) =>
          prev.checkIn === checkIn && prev.checkOut === checkOut && prev.guests === guests
            ? prev
            : { checkIn, checkOut, guests },
        ),
      SEARCH_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [checkIn, checkOut, guests]);

  const availability = useQuery({
    queryKey: ['availability', pensionId, searched.checkIn, searched.checkOut, searched.guests],
    queryFn: async () =>
      unwrap(
        await api.GET('/api/pensions/{pid}/availability', {
          params: { path: { pid: pensionId }, query: searched },
        }),
      ),
    // The old list stays on screen until the new answer arrives.
    placeholderData: keepPreviousData,
  });
  useRefreshOnFocus(availability.refetch);
  // Coming back from the booking form, the earlier pick is no longer meaningful.
  useFocusEffect(useCallback(() => setSelected([]), []));

  // Any edit invalidates the picked rooms.
  const edited = () => setSelected([]);
  const changeCheckIn = (day: string) => {
    edited();
    setCheckIn(day);
    if (nightsBetween(day, checkOut) < 1) setCheckOut(addDays(day, 1));
  };
  const changeCheckOut = (day: string) => {
    edited();
    setCheckOut(nightsBetween(checkIn, day) < 1 ? addDays(checkIn, 1) : day);
  };
  const changeNights = (n: number) => {
    edited();
    setCheckOut(addDays(checkIn, n));
  };
  const changeGuests = (n: number) => {
    edited();
    setGuests(Math.min(MAX_GUESTS, Math.max(MIN_GUESTS, n)));
  };
  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const nights = nightsBetween(checkIn, checkOut);
  const rooms = availability.data ? availability.data.rooms : null;
  // The availability endpoint counts a room as fitting when beds >= guests (no extra beds), so the same rule here.
  const largestRoom = structure.data
    ? Math.max(0, ...structure.data.groups.flatMap((g) => g.rooms.map((room) => room.beds)))
    : 0;
  const noSuchRoom = largestRoom > 0 && searched.guests > largestRoom;
  // The list on screen answers older inputs: it may be shown, but not picked from.
  const stale =
    availability.isPlaceholderData ||
    searched.checkIn !== checkIn ||
    searched.checkOut !== checkOut ||
    searched.guests !== guests;

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <DateField label={t('stays.checkIn')} value={checkIn} minimumDay={today} onChange={changeCheckIn} />
      <DateField label={t('stays.checkOut')} value={checkOut} minimumDay={addDays(checkIn, 1)} onChange={changeCheckOut} />
      <NightsPicker checkIn={checkIn} nights={nights} onChange={changeNights} max={STAY_NIGHTS_MAX} />

      <View style={styles.stepper}>
        <Text style={[styles.stepperLabel, { color: colors.textMuted }]}>{t('stays.guests')}</Text>
        <Button
          title="−"
          variant="secondary"
          accessibilityLabel={t('stays.guestsLess')}
          disabled={guests <= MIN_GUESTS}
          onPress={() => changeGuests(guests - 1)}
        />
        <Text accessibilityLabel={t('stays.guestsValue', { count: guests })} style={[styles.guests, { color: colors.text }]}>
          {guests}
        </Text>
        <Button
          title="+"
          variant="secondary"
          accessibilityLabel={t('stays.guestsMore')}
          disabled={guests >= MAX_GUESTS}
          onPress={() => changeGuests(guests + 1)}
        />
      </View>

      {availability.error ? <ErrorText message={errorMessage(availability.error, t)} /> : null}
      {!rooms && !availability.error ? <Text style={{ color: colors.text }}>{t('common.loading')}</Text> : null}

      {rooms && rooms.length === 0 ? (
        <Text style={{ color: colors.text }}>
          {noSuchRoom
            ? t('stays.noRoomThatBig', { count: searched.guests, max: largestRoom })
            : t('stays.noRoomsFree')}
        </Text>
      ) : null}

      {rooms && rooms.length > 0 ? (
        <View style={styles.results}>
          {rooms.map((room) => {
            const label = `${roomLabel(room.name)}, ${bedsLabel(room.beds)}`;
            const isSelected = selected.includes(room.roomId);
            const body = (
              <>
                <Text style={[styles.roomName, { color: colors.text }]}>{roomLabel(room.name)}</Text>
                <Text style={{ color: colors.textMuted }}>{bedsLabel(room.beds)}</Text>
              </>
            );
            const rowStyle = [
              styles.row,
              {
                borderColor: isSelected ? colors.primary : colors.border,
                backgroundColor: colors.surface,
                borderWidth: isSelected ? 2 : 1,
              },
            ];
            return edit ? (
              <Pressable
                key={room.roomId}
                accessibilityRole="checkbox"
                accessibilityLabel={label}
                accessibilityState={{ checked: isSelected, disabled: stale }}
                disabled={stale}
                onPress={() => toggle(room.roomId)}
                style={rowStyle}>
                {body}
              </Pressable>
            ) : (
              <View key={room.roomId} accessible accessibilityLabel={label} style={rowStyle}>
                {body}
              </View>
            );
          })}
          {edit ? (
            <Button
              title={t('stays.selectRooms')}
              disabled={stale || selected.length === 0}
              onPress={() =>
                router.push({
                  pathname: '/stays/new',
                  params: {
                    checkIn: searched.checkIn,
                    checkOut: searched.checkOut,
                    rooms: selected.join(','),
                    guests: String(searched.guests),
                  },
                })
              }
            />
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 24 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepperLabel: { fontSize: 14, flexShrink: 1 },
  guests: { fontSize: 18, fontWeight: '600', minWidth: 28, textAlign: 'center' },
  results: { gap: 8 },
  row: { borderRadius: 8, padding: 12, gap: 2 },
  roomName: { fontSize: 16, fontWeight: '600' },
});
