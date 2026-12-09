import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { structureQueryKey } from '@/setup/structure';
import { dayIn } from '@/stays/dates';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';

const archivedRoomsKey = (pensionId: string) => ['archived-rooms', pensionId] as const;

/** `2026-12-04` -> `04.12.2026` */
function dayMonthYear(day: string) {
  const [y, m, d] = day.split('-');
  return `${d}.${m}.${y}`;
}

export default function ArchivedRooms() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';

  const pension = useQuery({
    queryKey: pensionQueryKey(pensionId),
    queryFn: async () => unwrap(await api.GET('/api/pensions/{pid}', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  const rooms = useQuery({
    queryKey: archivedRoomsKey(pensionId),
    queryFn: async () => unwrap(await api.GET('/api/pensions/{pid}/rooms/archived', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });

  const unarchive = useMutation({
    mutationFn: async (rid: string) =>
      unwrap(await api.POST('/api/pensions/{pid}/rooms/{rid}/unarchive', { params: { path: { pid: pensionId, rid } } })),
    // Also on error: the room may have been restored by someone else meanwhile.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: archivedRoomsKey(pensionId) }),
        queryClient.invalidateQueries({ queryKey: structureQueryKey(pensionId) }),
        // A cached room search must offer the restored room too.
        queryClient.invalidateQueries({ queryKey: ['availability', pensionId] }),
      ]),
  });

  if (!rooms.data || !pension.data) {
    const error = rooms.error ?? pension.error;
    return (
      <Screen>
        {error ? (
          <>
            <ErrorText message={errorMessage(error, t)} />
            <Button
              title={t('common.retry')}
              variant="secondary"
              fullWidth
              onPress={() => {
                void rooms.refetch();
                void pension.refetch();
              }}
            />
          </>
        ) : (
          <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>
        )}
      </Screen>
    );
  }

  const timeZone = pension.data.timezone;
  return (
    <Screen scroll>
      {unarchive.isError ? <ErrorText message={errorMessage(unarchive.error, t)} /> : null}
      <View style={styles.rows}>
        {rooms.data.map((r) => (
          <ListRow
            key={r.id}
            title={roomLabel(r.name)}
            subtitle={t('settings.archivedRoomLine', { beds: bedsLabel(r.beds), date: dayMonthYear(dayIn(r.archivedAt, timeZone)) })}
            right={
              <Button
                title={t('settings.unarchiveNamed', { name: roomLabel(r.name) })}
                variant="secondary"
                disabled={unarchive.isPending}
                onPress={() => unarchive.mutate(r.id)}
              />
            }
          />
        ))}
      </View>
      {rooms.data.length === 0 ? <Text style={[type.body, { color: colors.textMuted }]}>{t('settings.noArchivedRooms')}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  rows: { gap: space.sm },
});
