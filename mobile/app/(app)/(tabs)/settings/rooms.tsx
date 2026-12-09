import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useCan } from '@/session/SessionProvider';
import { reorderPatches } from '@/settings/reorder';
import { useStructure } from '@/settings/useStructure';
import { structureQueryKey } from '@/setup/structure';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Icon } from '@/ui/Icon';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';

export default function Rooms() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { manage } = useCan();
  const { pensionId, data, isError, error, refetch } = useStructure();

  const move = useMutation({
    mutationFn: async (patches: { id: string; sortOrder: number }[]) => {
      for (const p of patches) {
        unwrap(
          await api.PATCH('/api/pensions/{pid}/groups/{gid}', {
            params: { path: { pid: pensionId, gid: p.id } },
            body: { sortOrder: p.sortOrder },
          }),
        );
      }
    },
    // Also on error: some of the patches may have gone through.
    onSettled: () => queryClient.invalidateQueries({ queryKey: structureQueryKey(pensionId) }),
  });

  if (!data) {
    return (
      <Screen>
        {isError ? (
          <>
            <ErrorText message={errorMessage(error, t)} />
            <Button title={t('common.retry')} variant="secondary" fullWidth onPress={() => void refetch()} />
          </>
        ) : (
          <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>
        )}
      </Screen>
    );
  }

  const groups = data.groups;
  return (
    <Screen scroll>
      {move.isError ? <ErrorText message={errorMessage(move.error, t)} /> : null}
      {groups.map((g, index) => (
        <View key={g.id} style={styles.group}>
          <View style={styles.group}>
            <SectionHeader title={g.isDefault ? t('settings.defaultGroup') : g.name} />
            {g.isDefault ? null : (
              <>
                <Button
                  title={t('settings.editGroup')}
                  variant="secondary"
                  fullWidth
                  onPress={() => router.push({ pathname: '/settings/group/[gid]', params: { gid: g.id } })}
                />
                <Button
                  title={t('settings.moveUpNamed', { name: g.name })}
                  variant="secondary"
                  fullWidth
                  disabled={index === 0 || move.isPending}
                  onPress={() => move.mutate(reorderPatches(groups, index, index - 1))}
                />
                <Button
                  title={t('settings.moveDownNamed', { name: g.name })}
                  variant="secondary"
                  fullWidth
                  disabled={index === groups.length - 1 || move.isPending}
                  onPress={() => move.mutate(reorderPatches(groups, index, index + 1))}
                />
              </>
            )}
          </View>
          {g.rooms.map((r) => (
            <ListRow
              key={r.id}
              title={roomLabel(r.name)}
              subtitle={bedsLabel(r.beds)}
              onPress={() => router.push({ pathname: '/settings/room/[rid]', params: { rid: r.id } })}
              right={<Icon name="chevronRight" />}
            />
          ))}
          <Button
            title={t('settings.addRoomToGroup')}
            variant="secondary"
            icon="add"
            fullWidth
            onPress={() => router.push({ pathname: '/settings/room/new', params: { groupId: g.id } })}
          />
        </View>
      ))}
      {groups.every((g) => g.rooms.length === 0) ? (
        <Text style={[type.body, { color: colors.textMuted }]}>{t('settings.noRooms')}</Text>
      ) : null}
      <Button
        title={t('settings.addGroup')}
        variant="secondary"
        icon="add"
        fullWidth
        onPress={() => router.push({ pathname: '/setup', params: { mode: 'addGroup' } })}
      />
      {manage ? (
        <ListRow title={t('settings.archivedRooms')} onPress={() => router.push('/settings/archived-rooms')} right={<Icon name="chevronRight" />} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
});
