import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { ApiError, errorMessage, unwrap } from '@/api/errors';
import type { components } from '@/api/schema';
import { reorderPatches } from '@/settings/reorder';
import { StayList } from '@/settings/StayList';
import { useStructure } from '@/settings/useStructure';
import { BEDS_MAX } from '@/stays/limits';
import { structureQueryKey } from '@/setup/structure';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionBar } from '@/ui/ActionBar';
import { Button } from '@/ui/Button';
import { useConfirm } from '@/ui/Dialog';
import { ChoiceChip, ChoiceChipGroup } from '@/ui/ChoiceChip';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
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
            <Button title={t('common.retry')} variant="secondary" fullWidth onPress={() => void structure.refetch()} />
          </>
        ) : (
          <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>
        )}
      </Screen>
    );
  }
  if (!room) {
    return (
      <Screen>
        <Text style={[type.body, { color: colors.text }]}>{t('settings.roomNotFound')}</Text>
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
    <Screen
      bar={
        <ActionBar message={undo.isError ? errorMessage(undo.error, t) : null}>
          <Button title={t('settings.done')} fullWidth disabled={undo.isPending} onPress={() => router.back()} />
          <Button title={t('settings.undo')} variant="secondary" fullWidth loading={undo.isPending} onPress={() => undo.mutate()} />
        </ActionBar>
      }>
      <Text style={[type.heading, { color: colors.text }]}>{t('settings.archived')}</Text>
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
  const confirm = useConfirm();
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
    void confirm({
      title: t('settings.archiveTitle'),
      message: t('settings.archiveMessage', { name: roomLabel(room.name) }),
      confirmLabel: t('settings.archive'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    }).then((yes) => {
      if (yes) archive.mutate();
    });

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
    <Screen
      scroll
      bar={
        <ActionBar message={!bedsBelow && save.isError ? errorMessage(save.error, t) : null}>
          {bedsBelow ? (
            <Button title={t('settings.saveAnyway')} variant="danger" fullWidth disabled={busy} onPress={() => save.mutate(true)} />
          ) : null}
          <Button
            title={t('common.save')}
            fullWidth
            disabled={!changed || busy}
            loading={save.isPending}
            onPress={() => save.mutate(false)}
          />
        </ActionBar>
      }>
      <TextField
        label={t('settings.roomName')}
        value={name}
        onChangeText={(v) => {
          save.reset();
          setName(v);
        }}
        maxLength={100}
      />
      <SectionHeader title={t('settings.roomBeds')} />
      <Stepper
        value={beds}
        min={1}
        max={BEDS_MAX}
        onChange={(b) => {
          save.reset();
          setBeds(b);
        }}
        label={t('settings.roomBeds')}
        format={bedsLabel}
      />
      {structure.groups.length > 1 ? (
        <>
          <SectionHeader title={t('settings.roomGroup')} />
          <ChoiceChipGroup accessibilityLabel={t('settings.roomGroup')}>
            {structure.groups.map((g) => (
              <ChoiceChip
                key={g.id}
                label={g.name}
                selected={g.id === groupId}
                onPress={() => {
                  save.reset();
                  setGroupId(g.id);
                }}
              />
            ))}
          </ChoiceChipGroup>
        </>
      ) : null}

      {bedsBelow ? (
        <View style={styles.block}>
          <ErrorText message={t('settings.bedsBelowTitle')} />
          <StayList stays={bedsBelow} />
        </View>
      ) : null}

      <SectionHeader title={t('settings.order')} />
      <Button
        title={t('settings.moveUp')}
        variant="secondary"
        fullWidth
        disabled={index <= 0 || busy}
        onPress={() => move.mutate(index - 1)}
      />
      <Button
        title={t('settings.moveDown')}
        variant="secondary"
        fullWidth
        disabled={index < 0 || index >= groupRooms.length - 1 || busy}
        onPress={() => move.mutate(index + 1)}
      />
      {move.isError ? <ErrorText message={errorMessage(move.error, t)} /> : null}

      {futureStays ? (
        <View style={styles.block}>
          <ErrorText message={t('settings.futureStaysTitle')} />
          <StayList stays={futureStays} />
        </View>
      ) : archive.isError ? (
        <ErrorText message={errorMessage(archive.error, t)} />
      ) : null}
      <Button
        title={t('settings.archive')}
        variant="danger"
        fullWidth
        disabled={busy}
        loading={archive.isPending}
        onPress={confirmArchive}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
});
