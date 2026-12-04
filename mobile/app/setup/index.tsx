import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Text } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { BedChooser } from '@/setup/BedChooser';
import { RoomTiles } from '@/setup/RoomTiles';
import {
  ERR_RANGE_CLASH,
  ERR_RANGE_INVALID,
  ERR_RANGE_TOO_LARGE,
  initialSetupState,
  rangeClashes,
  rangeNames,
  setupReducer,
  toCreateGroupRequest,
} from '@/setup/setupMachine';
import { fetchStructure, structureQueryKey } from '@/setup/structure';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

/**
 * Guided setup (spec 5.2). `mode=addGroup` (from settings) behaves the same but finishing goes back
 * to the previous screen instead of the occupancy screen.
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
  const [roomBeds, setRoomBeds] = useState<number | null>(null);

  const structure = useQuery({
    queryKey: structureQueryKey(pensionId),
    queryFn: () => fetchStructure(pensionId),
    enabled: pensionId !== '',
  });
  useEffect(() => {
    if (structure.data) {
      dispatch({ type: 'loadExisting', names: structure.data.groups.flatMap((g) => g.rooms.map((r) => r.name)) });
    }
  }, [structure.data]);

  const afterSave = (names: string[]) => {
    dispatch({ type: 'saved', names });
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
    onSuccess: () => afterSave(rangeNames(s.rangeStart, s.rangeEnd) as string[]),
    onError,
  });
  const saveRoom = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/pensions/{pid}/rooms', {
          params: { path: { pid: pensionId } },
          body: { name: roomName.trim(), beds: roomBeds ?? 1 },
        }),
      ),
    onSuccess: () => {
      afterSave([roomName.trim()]);
      setRoomName('');
      setRoomBeds(null);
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

  const names = rangeNames(s.rangeStart, s.rangeEnd);
  const tileNames = Array.isArray(names) ? names : [];
  const clashes = rangeClashes(tileNames, s.existingNames);
  const rangeTyped = s.rangeStart !== '' && s.rangeEnd !== '';
  const roomClash = rangeClashes([roomName.trim()], s.existingNames).length > 0;

  const heading = (key: string, params: { beds?: number | null } = {}) => (
    <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>
      {t(key, params)}
    </Text>
  );
  const back = <Button title={t('setup.back')} variant="secondary" onPress={() => dispatch({ type: 'back' })} />;

  const rangeError = () => {
    if (s.error === ERR_RANGE_INVALID) return t('setup.rangeInvalid');
    if (s.error === ERR_RANGE_TOO_LARGE) return t('setup.rangeTooLarge');
    if (s.error === ERR_RANGE_CLASH) return t('setup.rangeClash', { names: clashes.join(', ') });
    return s.error;
  };
  const errorText = s.error ? <ErrorText message={rangeError() ?? ''} /> : null;

  switch (s.step) {
    case 'range': {
      let inlineError: string | null = null;
      if (rangeTyped && names === 'invalid') inlineError = t('setup.rangeInvalid');
      if (names === 'tooLarge') inlineError = t('setup.rangeTooLarge');
      if (clashes.length > 0) inlineError = t('setup.rangeClash', { names: clashes.join(', ') });
      return (
        <Screen scroll>
          <TextField
            label={t('setup.groupName')}
            placeholder={t('setup.groupNameHint')}
            value={s.groupName}
            onChangeText={(name) => dispatch({ type: 'setGroupName', name })}
            maxLength={100}
          />
          <Text style={{ color: colors.textMuted }}>{t('setup.rangeHelp')}</Text>
          <TextField
            label={t('setup.rangeStart')}
            value={s.rangeStart}
            keyboardType="number-pad"
            onChangeText={(start) => dispatch({ type: 'setRange', start, end: s.rangeEnd })}
          />
          <TextField
            label={t('setup.rangeEnd')}
            value={s.rangeEnd}
            keyboardType="number-pad"
            onChangeText={(end) => dispatch({ type: 'setRange', start: s.rangeStart, end })}
          />
          {tileNames.length > 0 ? (
            <>
              <Text style={{ color: colors.textMuted }}>{t('setup.roomsCount', { n: tileNames.length })}</Text>
              <RoomTiles names={tileNames} clashes={clashes} />
            </>
          ) : null}
          {inlineError ? <ErrorText message={inlineError} /> : null}
          {structure.isError ? (
            <>
              <ErrorText message={errorMessage(structure.error, t)} />
              <Button title={t('common.retry')} variant="secondary" onPress={() => void structure.refetch()} />
            </>
          ) : null}
          <Button
            title={t('setup.next')}
            // Without the existing room names the clash check cannot run.
            disabled={!structure.isSuccess || tileNames.length === 0 || clashes.length > 0}
            onPress={() => dispatch({ type: 'confirmRange' })}
          />
          <Button title={t('setup.addSingleRoom')} variant="secondary" onPress={() => dispatch({ type: 'addSingleRoom' })} />
        </Screen>
      );
    }
    case 'mostBeds':
      return (
        <Screen scroll>
          {heading('setup.mostBedsQuestion')}
          <BedChooser onChoose={(beds) => dispatch({ type: 'chooseMostBeds', beds })} />
          {back}
        </Screen>
      );
    case 'allSame':
      return (
        <Screen scroll>
          {heading('setup.allSameQuestion', { beds: s.mostBeds })}
          <Button title={t('setup.yes')} onPress={() => dispatch({ type: 'answerAllSame', yes: true })} />
          <Button
            title={t('setup.noDifferent')}
            variant="secondary"
            onPress={() => dispatch({ type: 'answerAllSame', yes: false })}
          />
          {back}
        </Screen>
      );
    case 'otherBeds':
      return (
        <Screen scroll>
          {heading('setup.otherBedsQuestion')}
          <BedChooser exclude={s.mostBeds} onChoose={(beds) => dispatch({ type: 'chooseOtherBeds', beds })} />
          {back}
        </Screen>
      );
    case 'pickRooms':
      return (
        <Screen scroll>
          {heading('setup.pickRoomsQuestion', { beds: s.currentOtherBeds })}
          <RoomTiles
            names={tileNames}
            selected={tileNames.filter((n) => s.overrides[n] === s.currentOtherBeds)}
            locked={tileNames.filter((n) => s.overrides[n] !== undefined && s.overrides[n] !== s.currentOtherBeds)}
            beds={s.overrides}
            onToggle={(name) => dispatch({ type: 'toggleRoom', name })}
          />
          <Button title={t('setup.confirmBeds')} onPress={() => dispatch({ type: 'finishPicking' })} />
          {back}
        </Screen>
      );
    case 'moreBeds':
      return (
        <Screen scroll>
          {heading('setup.moreBedsQuestion')}
          <Button title={t('setup.yes')} onPress={() => dispatch({ type: 'answerMoreBeds', yes: true })} />
          <Button title={t('setup.no')} variant="secondary" onPress={() => dispatch({ type: 'answerMoreBeds', yes: false })} />
          {back}
        </Screen>
      );
    case 'review': {
      const bedsByRoom = Object.fromEntries(tileNames.map((n) => [n, s.overrides[n] ?? s.mostBeds ?? 1]));
      return (
        <Screen scroll>
          {heading('setup.reviewTitle')}
          <Text style={{ color: colors.text, fontSize: 16 }}>
            {s.groupName.trim() ? t('setup.reviewGroup', { name: s.groupName.trim() }) : t('setup.reviewDefaultGroup')}
          </Text>
          <Text style={{ color: colors.textMuted }}>
            {t('setup.reviewRooms', { n: tileNames.length, beds: s.mostBeds })}
          </Text>
          <RoomTiles names={tileNames} beds={bedsByRoom} />
          {errorText}
          <Button title={t('setup.saveGroup')} loading={saveGroup.isPending} onPress={() => saveGroup.mutate()} />
          {saveGroup.isPending ? null : back}
        </Screen>
      );
    }
    case 'next':
      return (
        <Screen scroll>
          {heading('setup.saved')}
          <Button title={t('setup.addAnotherGroup')} onPress={() => dispatch({ type: 'addAnotherGroup' })} />
          <Button title={t('setup.addSingleRoom')} variant="secondary" onPress={() => dispatch({ type: 'addSingleRoom' })} />
          <Button title={t('setup.finish')} variant="secondary" onPress={finish} />
        </Screen>
      );
    case 'singleRoom':
      return (
        <Screen scroll>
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
          <Text style={{ color: colors.textMuted }}>{t('setup.singleRoomBeds')}</Text>
          <BedChooser
            selected={roomBeds}
            onOpenMany={() => setRoomBeds(null)}
            onChoose={(beds) => {
              setRoomBeds(beds);
              dispatch({ type: 'clearError' });
            }}
          />
          {errorText}
          <Button
            title={t('setup.saveRoom')}
            disabled={roomName.trim() === '' || roomBeds === null || roomClash}
            loading={saveRoom.isPending}
            onPress={() => saveRoom.mutate()}
          />
          {saveRoom.isPending ? null : back}
        </Screen>
      );
    case 'done':
      return null;
  }
}
