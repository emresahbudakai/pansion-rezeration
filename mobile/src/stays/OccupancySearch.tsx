import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useCan, useSession } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { addDays, nightsBetween, todayIn } from '@/stays/dates';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { DateField } from '@/ui/DateField';
import { ErrorText } from '@/ui/ErrorText';

const MIN_GUESTS = 1;
const MAX_GUESTS = 30;
const DEFAULT_GUESTS = 2;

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
  const [submitted, setSubmitted] = useState<Params | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  const availability = useQuery({
    queryKey: ['availability', pensionId, submitted?.checkIn, submitted?.checkOut, submitted?.guests],
    queryFn: async () =>
      unwrap(
        await api.GET('/api/pensions/{pid}/availability', {
          params: { path: { pid: pensionId }, query: submitted! },
        }),
      ),
    enabled: submitted !== null,
    // A search is a point-in-time answer; never reuse a cached one for the same dates.
    gcTime: 0,
  });

  // Any edit makes the shown result stale, so drop it.
  const edited = () => {
    setSubmitted(null);
    setSelected([]);
  };
  const changeCheckIn = (day: string) => {
    edited();
    setCheckIn(day);
    if (nightsBetween(day, checkOut) < 1) setCheckOut(addDays(day, 1));
  };
  const changeCheckOut = (day: string) => {
    edited();
    setCheckOut(nightsBetween(checkIn, day) < 1 ? addDays(checkIn, 1) : day);
  };
  const changeGuests = (n: number) => {
    edited();
    setGuests(Math.min(MAX_GUESTS, Math.max(MIN_GUESTS, n)));
  };
  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const nights = nightsBetween(checkIn, checkOut);
  const rooms = submitted && availability.data ? availability.data.rooms : null;

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <DateField label={t('stays.checkIn')} value={checkIn} minimumDay={today} onChange={changeCheckIn} />
      <DateField label={t('stays.checkOut')} value={checkOut} minimumDay={addDays(checkIn, 1)} onChange={changeCheckOut} />
      <Text style={{ color: colors.text }}>{t('stays.nights', { count: nights })}</Text>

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

      <Button
        title={t('stays.searchRooms')}
        loading={availability.isFetching}
        onPress={() => {
          setSelected([]);
          setSubmitted({ checkIn, checkOut, guests });
        }}
      />

      {submitted && availability.error ? <ErrorText message={errorMessage(availability.error, t)} /> : null}

      {rooms && rooms.length === 0 ? <Text style={{ color: colors.text }}>{t('stays.noRoomsFree')}</Text> : null}

      {rooms && rooms.length > 0 ? (
        <View style={styles.results}>
          {rooms.map((room) => {
            const label = `${room.name}, ${t('stays.beds', { count: room.beds })}`;
            const isSelected = selected.includes(room.roomId);
            const body = (
              <>
                <Text style={[styles.roomName, { color: colors.text }]}>{room.name}</Text>
                <Text style={{ color: colors.textMuted }}>{t('stays.beds', { count: room.beds })}</Text>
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
                accessibilityState={{ checked: isSelected }}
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
              disabled={selected.length === 0}
              onPress={() =>
                router.push(
                  `/stays/new?checkIn=${submitted!.checkIn}&checkOut=${submitted!.checkOut}&rooms=${selected.join(',')}&guests=${submitted!.guests}`,
                )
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
