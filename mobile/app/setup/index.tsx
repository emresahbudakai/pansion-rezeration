import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Text } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { GroupChips } from '@/setup/GroupChips';
import { availablePresets, groupNameTaken } from '@/setup/groupNames';
import { RoomTiles } from '@/setup/RoomTiles';
import {
  bedsOf,
  DEFAULT_BEDS,
  ERR_GROUP_TAKEN,
  ERR_RANGE_CLASH,
  ERR_RANGE_INVALID,
  initialSetupState,
  MAX_ROOMS_PER_RANGE,
  rangeClashes,
  rangeNames,
  setupReducer,
  toCreateGroupRequest,
} from '@/setup/setupMachine';
import { fetchStructure, structureQueryKey } from '@/setup/structure';
import { BEDS_MAX } from '@/stays/limits';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';
import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionBar } from '@/ui/ActionBar';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { Stepper } from '@/ui/Stepper';
import { TextField } from '@/ui/TextField';

/**
 * Guided setup: group name → first room number and room count → beds per room. `mode=addGroup`
 * (from settings) behaves the same but finishing goes back to the previous screen instead of the
 * occupancy screen.
 */
export default function Setup() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';
  const queryClient = useQueryClient();

  const [s, dispatch] = useReducer(setupReducer, undefined, () => initialSetupState());
  const [roomName, setRoomName] = useState('');
  const [roomBeds, setRoomBeds] = useState(DEFAULT_BEDS);

  const structure = useQuery({
    queryKey: structureQueryKey(pensionId),
    queryFn: () => fetchStructure(pensionId),
    enabled: pensionId !== '',
  });
  useEffect(() => {
    if (structure.data) {
      dispatch({
        type: 'loadExisting',
        names: structure.data.groups.flatMap((g) => g.rooms.map((r) => r.name)),
        groups: structure.data.groups.map((g) => g.name),
      });
    }
  }, [structure.data]);

  const names = rangeNames(s.firstNumber, s.roomCount);
  const tileNames = Array.isArray(names) ? names : [];

  const afterSave = (saved: string[], group?: string) => {
    dispatch({ type: 'saved', names: saved, group });
    // Fire and forget: a failed refresh must not turn a saved group into a retryable one.
    void queryClient.invalidateQueries({ queryKey: structureQueryKey(pensionId) });
  };
  const onError = (e: unknown) => dispatch({ type: 'saveFailed', message: errorMessage(e, t) });

  const saveGroup = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/pensions/{pid}/groups', {
          params: { path: { pid: pensionId } },
          body: toCreateGroupRequest(s),
        }),
      ),
    onSuccess: () => afterSave(tileNames, s.groupName),
    onError,
  });
  const saveRoom = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/pensions/{pid}/rooms', {
          params: { path: { pid: pensionId } },
          body: { name: roomName.trim(), beds: roomBeds },
        }),
      ),
    onSuccess: () => {
      afterSave([roomName.trim()]);
      setRoomName('');
      setRoomBeds(DEFAULT_BEDS);
    },
    onError,
  });

  // Android hardware back walks the wizard's own steps. It only leaves the screen on a step without
  // history: back to settings in addGroup mode, out of the app on first-run setup (nothing below it).
  const canStepBack = s.history.length > 0;
  const saving = saveGroup.isPending || saveRoom.isPending;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (saving) return true; // the on-screen Back is hidden while saving as well
        if (!canStepBack) return false;
        dispatch({ type: 'back' });
        return true;
      });
      return () => sub.remove();
    }, [saving, canStepBack]),
  );

  const finish = () => {
    dispatch({ type: 'finish' });
    if (mode === 'addGroup') router.back();
    else router.replace('/occupancy');
  };

  const clashes = rangeClashes(tileNames, s.existingNames);
  const clashText = t('setup.rangeClash', { names: clashes.map(roomLabel).join(', ') });
  const roomClash = rangeClashes([roomName.trim()], s.existingNames).length > 0;

  const heading = (text: string) => <ScreenHeader title={text} />;
  const back = <Button title={t('setup.back')} variant="secondary" fullWidth onPress={() => dispatch({ type: 'back' })} />;
  const structureError = structure.isError ? (
    <>
      <ErrorText message={errorMessage(structure.error, t)} />
      <Button title={t('common.retry')} variant="secondary" fullWidth onPress={() => void structure.refetch()} />
    </>
  ) : null;

  const stepError = () => {
    if (s.error === ERR_RANGE_INVALID) return t('setup.rangeInvalid');
    if (s.error === ERR_RANGE_CLASH) return clashText;
    if (s.error === ERR_GROUP_TAKEN) return t('setup.groupTaken');
    return s.error;
  };
  const errorText = s.error ? <ErrorText message={stepError() ?? ''} /> : null;

  switch (s.step) {
    case 'group': {
      const otherTaken = groupNameTaken(s.otherName, s.existingGroups);
      return (
        <Screen
          scroll
          bar={
            <ActionBar>
              {otherTaken ? null : errorText}
              {structureError}
              {s.otherOpen ? (
                <Button
                  title={t('setup.next')}
                  fullWidth
                  disabled={s.otherName.trim() === '' || otherTaken}
                  onPress={() => dispatch({ type: 'confirmOther' })}
                />
              ) : null}
              <Button title={t('setup.addSingleRoom')} variant="secondary" fullWidth onPress={() => dispatch({ type: 'addSingleRoom' })} />
            </ActionBar>
          }>
          {heading(t('setup.groupQuestion'))}
          <GroupChips
            presets={availablePresets(s.existingGroups)}
            selected={s.groupName}
            otherSelected={s.otherOpen}
            // Without the existing names neither taken presets nor clashing rooms can be checked.
            disabled={!structure.isSuccess}
            onPreset={(name) => dispatch({ type: 'choosePreset', name })}
            onOther={() => dispatch({ type: 'chooseOther' })}
          />
          {s.otherOpen ? (
            <TextField
              label={t('setup.groupName')}
              placeholder={t('setup.groupNameHint')}
              value={s.otherName}
              onChangeText={(name) => dispatch({ type: 'setOtherName', name })}
              maxLength={100}
              error={otherTaken ? t('setup.groupTaken') : undefined}
            />
          ) : null}
        </Screen>
      );
    }
    case 'range': {
      let inlineError: string | null = null;
      if (s.firstNumber !== '' && names === 'invalid') inlineError = t('setup.rangeInvalid');
      if (clashes.length > 0) inlineError = clashText;
      return (
        <Screen
          scroll
          bar={
            <ActionBar>
              {inlineError ? null : errorText}
              {structureError}
              <Button
                title={t('setup.next')}
                fullWidth
                // Without the existing room names the clash check cannot run.
                disabled={!structure.isSuccess || tileNames.length === 0 || clashes.length > 0}
                onPress={() => dispatch({ type: 'confirmRange' })}
              />
              {back}
            </ActionBar>
          }>
          {heading(s.groupName)}
          <TextField
            label={t('setup.rangeStart')}
            value={s.firstNumber}
            keyboardType="number-pad"
            maxLength={9}
            onChangeText={(value) => dispatch({ type: 'setFirstNumber', value })}
          />
          <Text style={[type.body, { color: colors.textMuted }]}>{t('setup.roomCount')}</Text>
          <Stepper
            value={s.roomCount}
            min={1}
            max={MAX_ROOMS_PER_RANGE}
            onChange={(count) => dispatch({ type: 'setRoomCount', count })}
            label={t('setup.roomCount')}
          />
          {tileNames.length > 0 ? (
            <Text style={[type.subheading, { color: colors.text }]}>
              {tileNames.length === 1
                ? tileNames[0]
                : t('setup.rangePreview', { first: tileNames[0], last: tileNames[tileNames.length - 1] })}
            </Text>
          ) : null}
          {inlineError ? <ErrorText message={inlineError} /> : null}
        </Screen>
      );
    }
    case 'beds':
      return (
        <Screen
          scroll
          bar={
            <ActionBar>
              {errorText}
              <Button title={t('setup.saveGroup')} fullWidth loading={saveGroup.isPending} onPress={() => saveGroup.mutate()} />
              {saveGroup.isPending ? null : back}
            </ActionBar>
          }>
          {heading(t('setup.bedsQuestion'))}
          <Text style={[type.body, { color: colors.textMuted }]}>{t('setup.bedsHelp', { beds: bedsLabel(DEFAULT_BEDS) })}</Text>
          <RoomTiles
            names={tileNames}
            beds={Object.fromEntries(tileNames.map((n) => [n, bedsOf(s, n)]))}
            onBedsChange={(name, beds) => dispatch({ type: 'setBeds', name, beds })}
          />
        </Screen>
      );
    case 'next':
      return (
        <Screen
          scroll
          bar={
            <ActionBar>
              <Button title={t('setup.addAnotherGroup')} fullWidth onPress={() => dispatch({ type: 'addAnotherGroup' })} />
              <Button title={t('setup.addSingleRoom')} variant="secondary" fullWidth onPress={() => dispatch({ type: 'addSingleRoom' })} />
              <Button title={t('setup.finish')} variant="secondary" fullWidth onPress={finish} />
            </ActionBar>
          }>
          {heading(t('setup.saved'))}
        </Screen>
      );
    case 'singleRoom':
      return (
        <Screen
          scroll
          bar={
            <ActionBar>
              {errorText}
              <Button
                title={t('setup.saveRoom')}
                fullWidth
                disabled={roomName.trim() === '' || roomClash}
                loading={saveRoom.isPending}
                onPress={() => saveRoom.mutate()}
              />
              {saveRoom.isPending ? null : back}
            </ActionBar>
          }>
          <TextField
            label={t('setup.singleRoomName')}
            placeholder={t('setup.singleRoomHint')}
            value={roomName}
            onChangeText={(v) => {
              setRoomName(v);
              dispatch({ type: 'clearError' });
            }}
            maxLength={100}
            error={roomClash ? t('setup.singleRoomClash') : undefined}
          />
          <Text style={[type.body, { color: colors.textMuted }]}>{t('setup.singleRoomBeds')}</Text>
          <Stepper
            value={roomBeds}
            min={1}
            max={BEDS_MAX}
            onChange={(beds) => {
              setRoomBeds(beds);
              dispatch({ type: 'clearError' });
            }}
            label={t('setup.singleRoomBeds')}
            format={bedsLabel}
          />
        </Screen>
      );
    case 'done':
      return null;
  }
}
