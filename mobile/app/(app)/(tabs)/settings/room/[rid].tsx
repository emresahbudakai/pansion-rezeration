import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Text, View } from 'react-native';

import { api } from '@/api/client';
import { ApiError, errorMessage, unwrap } from '@/api/errors';
import type { components } from '@/api/schema';
import { reorderPatches } from '@/settings/reorder';
import { StayList } from '@/settings/StayList';
import { useStructure } from '@/settings/useStructure';
import { MAX_BEDS } from '@/setup/setupMachine';
import { structureQueryKey } from '@/setup/structure';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { Stepper } from '@/ui/Stepper';
import { TextField } from '@/ui/TextField';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';

type Structure = components['schemas']['Structure'];
type Room = Structure['groups'][number]['rooms'][number];

export default function RoomSettings() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { rid } = useLocalSearchParams<{ rid: string }>();
  const structure = useStructure();
  const [archived, setArchived] = useState(false);

  const room = structure.data?.groups.flatMap((g) => g.rooms).find((r) => r.id === rid);

  if (archived) return <Archived pensionId={structure.pensionId} rid={rid} />;
  if (!structure.data) {
    return (
      <Screen>
        {structure.isError ? (
          <>
            <ErrorText message={errorMessage(structure.error, t)} />
            <Button title={t('common.retry')} variant="secondary" onPress={() => void structure.refetch()} />
          </>
        ) : (
          <Text style={{ color: colors.text }}>{t('common.loading')}</Text>
        )}
      </Screen>
    );
  }
  if (!room) {
    return (
      <Screen>
        <Text style={{ color: colors.text }}>{t('settings.roomNotFound')}</Text>
      </Screen>
    );
  }
  return (
    <RoomForm
      room={room}
      structure={structure.data}
      pensionId={structure.pensionId}
      onArchived={() => setArchived(true)}
    />
  );
}

function Archived({ pensionId, rid }: { pensionId: string; rid: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const undo = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/pensions/{pid}/rooms/{rid}/unarchive', {
          params: { path: { pid: pensionId, rid } },
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureQueryKey(pensionId) });
      router.back();
    },
  });
  return (
    <Screen>
      <Text style={{ color: colors.text, fontSize: 18 }}>{t('settings.archived')}</Text>
      {undo.isError ? <ErrorText message={errorMessage(undo.error, t)} /> : null}
      <Button title={t('settings.undo')} variant="secondary" loading={undo.isPending} onPress={() => undo.mutate()} />
      <Button title={t('settings.done')} disabled={undo.isPending} onPress={() => router.back()} />
    </Screen>
  );
}

function RoomForm({
  room,
  structure,
  pensionId,
  onArchived,
}: {
  room: Room;
  structure: Structure;
  pensionId: string;
  onArchived: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [name, setName] = useState(room.name);
  const [beds, setBeds] = useState(room.beds);
  const [groupId, setGroupId] = useState(room.groupId);

  const refresh = () => queryClient.invalidateQueries({ queryKey: structureQueryKey(pensionId) });

  const body: components['schemas']['UpdateRoomRequest'] = {};
  if (name.trim() !== '' && name.trim() !== room.name) body.name = name.trim();
  if (beds !== room.beds) body.beds = beds;
  if (groupId !== room.groupId) body.groupId = groupId;
  const changed = Object.keys(body).length > 0;

  const save = useMutation({
    mutationFn: async (confirm: boolean) =>
      unwrap(
        await api.PATCH('/api/pensions/{pid}/rooms/{rid}', {
          params: { path: { pid: pensionId, rid: room.id }, query: { confirm } },
          body,
        }),
      ),
    onSuccess: async () => {
      await refresh();
      router.back();
    },
  });

  const archive = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/pensions/{pid}/rooms/{rid}/archive', {
          params: { path: { pid: pensionId, rid: room.id } },
        }),
      ),
    onSuccess: async () => {
      onArchived();
      await refresh();
    },
  });

  const confirmArchive = () =>
    Alert.alert(t('settings.archiveTitle'), t('settings.archiveMessage', { name: roomLabel(room.name) }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('settings.archive'), style: 'destructive', onPress: () => archive.mutate() },
    ]);

  const groupRooms = structure.groups.find((g) => g.id === room.groupId)?.rooms ?? [];
  const index = groupRooms.findIndex((r) => r.id === room.id);
  const move = useMutation({
    mutationFn: async (to: number) => {
      for (const p of reorderPatches(groupRooms, index, to)) {
        unwrap(
          await api.PATCH('/api/pensions/{pid}/rooms/{rid}', {
            params: { path: { pid: pensionId, rid: p.id } },
            body: { sortOrder: p.sortOrder },
          }),
        );
      }
    },
    onSettled: refresh,
  });

  const busy = save.isPending || archive.isPending || move.isPending;
  const saveError = save.error instanceof ApiError ? save.error : null;
  const bedsBelow = saveError?.code === 'BEDS_BELOW_GUEST_COUNT' ? saveError.problem?.stays : undefined;
  const archiveError = archive.error instanceof ApiError ? archive.error : null;
  const futureStays = archiveError?.code === 'ROOM_HAS_FUTURE_STAYS' ? archiveError.problem?.stays : undefined;

  return (
    <Screen scroll>
      <TextField
        label={t('settings.roomName')}
        value={name}
        onChangeText={(v) => {
          save.reset();
          setName(v);
        }}
        maxLength={100}
      />
      <Text style={{ color: colors.textMuted }}>{t('settings.roomBeds')}</Text>
      <Stepper
        value={beds}
        min={1}
        max={MAX_BEDS}
        onChange={(b) => {
          save.reset();
          setBeds(b);
        }}
        label={t('settings.roomBeds')}
        format={bedsLabel}
      />
      {structure.groups.length > 1 ? (
        <>
          <Text style={{ color: colors.textMuted }}>{t('settings.roomGroup')}</Text>
          {structure.groups.map((g) => (
            <Button
              key={g.id}
              title={g.name}
              variant={g.id === groupId ? 'primary' : 'secondary'}
              onPress={() => {
                save.reset();
                setGroupId(g.id);
              }}
            />
          ))}
        </>
      ) : null}

      {bedsBelow ? (
        <View style={{ gap: 8 }}>
          <ErrorText message={t('settings.bedsBelowTitle')} />
          <StayList stays={bedsBelow} />
          <Button title={t('settings.saveAnyway')} variant="danger" disabled={busy} onPress={() => save.mutate(true)} />
        </View>
      ) : save.isError ? (
        <ErrorText message={errorMessage(save.error, t)} />
      ) : null}
      <Button
        title={t('common.save')}
        disabled={!changed || busy}
        loading={save.isPending}
        onPress={() => save.mutate(false)}
      />

      <Text style={{ color: colors.textMuted }}>{t('settings.order')}</Text>
      <Button
        title={t('settings.moveUp')}
        variant="secondary"
        disabled={index <= 0 || busy}
        onPress={() => move.mutate(index - 1)}
      />
      <Button
        title={t('settings.moveDown')}
        variant="secondary"
        disabled={index < 0 || index >= groupRooms.length - 1 || busy}
        onPress={() => move.mutate(index + 1)}
      />
      {move.isError ? <ErrorText message={errorMessage(move.error, t)} /> : null}

      {futureStays ? (
        <View style={{ gap: 8 }}>
          <ErrorText message={t('settings.futureStaysTitle')} />
          <StayList stays={futureStays} />
        </View>
      ) : archive.isError ? (
        <ErrorText message={errorMessage(archive.error, t)} />
      ) : null}
      <Button
        title={t('settings.archive')}
        variant="danger"
        disabled={busy}
        loading={archive.isPending}
        onPress={confirmArchive}
      />
    </Screen>
  );
}
