import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text } from 'react-native';

import { api } from '@/api/client';
import { ApiError, errorMessage, unwrap } from '@/api/errors';
import { usePushDenied } from '@/notifications/push';
import { activePension } from '@/session/activePension';
import { useCan, useSession } from '@/session/SessionProvider';
import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { useConfirm } from '@/ui/Dialog';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';

export default function Personal() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const router = useRouter();
  const { manage } = useCan();
  const { me, activePensionId, activeMembership, refreshMe, signOut } = useSession();
  const pushDenied = usePushDenied();
  const pensionId = activePensionId ?? '';
  const [signingOut, setSigningOut] = useState(false);
  // A second tap while signing out must not run signOut twice.
  const onSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  const testPush = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/me/devices/test')),
  });
  // Returns the result line and whether it is a failure.
  const testPushResult = (): { text: string; failed: boolean } | null => {
    if (testPush.isError) {
      const e = testPush.error;
      if (e instanceof ApiError && e.status === 429) return { text: t('errors.TOO_MANY_REQUESTS'), failed: true };
      return { text: errorMessage(e, t), failed: true };
    }
    const r = testPush.data;
    if (!r) return null;
    if (r.failed > 0) return { text: t('personal.testPushFailed', { error: r.error ?? '' }), failed: true };
    return r.sent > 0 ? { text: t('personal.testPushSent'), failed: false } : { text: t('errors.NO_DEVICE'), failed: true };
  };
  const result = testPushResult();

  const leave = useMutation({
    mutationFn: async () =>
      unwrap(await api.DELETE('/api/pensions/{pid}/members/me', { params: { path: { pid: pensionId } } })),
    onSuccess: async () => {
      // No manual navigation: the Gate in the root layout resolves the next route once /me changes.
      await activePension.clear();
      await refreshMe();
    },
  });

  const confirmLeave = () =>
    void confirm({
      title: t('personal.leaveTitle'),
      message: t('personal.leaveMessage', { pension: activeMembership?.pensionName ?? '' }),
      confirmLabel: t('personal.leave'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    }).then((yes) => {
      if (yes) leave.mutate();
    });

  return (
    <Screen scroll>
      {pushDenied ? (
        <>
          <Text style={[type.body, { color: colors.textMuted }]}>{t('personal.permissionOff')}</Text>
          <Button
            title={t('personal.openSystemSettings')}
            variant="secondary"
            fullWidth
            onPress={() => void Linking.openSettings()}
          />
        </>
      ) : null}
      <Button
        title={t('personal.testPush')}
        variant="secondary"
        fullWidth
        loading={testPush.isPending}
        onPress={() => testPush.mutate()}
      />
      {result ? (
        result.failed ? (
          <ErrorText message={result.text} />
        ) : (
          <Text style={[type.body, { color: colors.textMuted }]}>{result.text}</Text>
        )
      ) : null}
      {(me?.memberships.length ?? 0) > 1 ? (
        <Button
          title={t('personal.switchPension')}
          variant="secondary"
          fullWidth
          onPress={() => router.push('/choose-pension')}
        />
      ) : null}
      {!manage ? (
        <Button title={t('personal.leave')} variant="danger" fullWidth loading={leave.isPending} onPress={confirmLeave} />
      ) : null}
      {leave.isError ? <ErrorText message={errorMessage(leave.error, t)} /> : null}
      <Button title={t('settings.signOut')} variant="secondary" fullWidth loading={signingOut} onPress={onSignOut} />
      <Text style={[type.caption, { color: colors.textMuted }]}>
        {t('settings.version', {
          version: Constants.expoConfig?.version ?? '',
          update:
            Updates.isEmbeddedLaunch || !Updates.updateId
              ? t('settings.updateBuiltIn')
              : Updates.updateId.slice(0, 7),
        })}
      </Text>
    </Screen>
  );
}
