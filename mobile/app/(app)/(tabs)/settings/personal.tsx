import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { usePushDenied } from '@/notifications/push';
import { activePension } from '@/session/activePension';
import { useCan, useSession } from '@/session/SessionProvider';
import { loadThemePreference, saveThemePreference, type ThemePreference } from '@/theme/themePreference';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { useConfirm } from '@/ui/Dialog';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { Segmented } from '@/ui/Segmented';

export default function Personal() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const router = useRouter();
  const { manage } = useCan();
  const { me, activePensionId, activeMembership, refreshMe, deleteAccount } = useSession();
  const pushDenied = usePushDenied();
  const pensionId = activePensionId ?? '';
  const [theme, setTheme] = useState<ThemePreference>('system');
  useEffect(() => {
    loadThemePreference().then(setTheme);
  }, []);
  const onTheme = (key: string) => {
    setTheme(key as ThemePreference);
    saveThemePreference(key as ThemePreference).catch(() => {});
  };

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

  const remove = useMutation({ mutationFn: () => deleteAccount([]), onError: () => refreshMe().catch(() => {}) });

  // An owner loses the pension too: that gets its own page. Everyone else confirms here.
  const onDeleteAccount = () => {
    if (me?.memberships.some((m) => m.role === 'OWNER')) {
      router.push('/settings/delete-account');
      return;
    }
    void confirm({
      title: t('deleteAccount.confirmTitle'),
      message: t('deleteAccount.confirmMessage'),
      confirmLabel: t('deleteAccount.title'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    }).then((yes) => {
      if (yes) remove.mutate();
    });
  };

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
      <View style={styles.section}>
        <SectionHeader title={t('settings.sectionAppearance')} />
        <Segmented
          accessibilityLabel={t('settings.sectionAppearance')}
          value={theme}
          onChange={onTheme}
          options={[
            { key: 'system', label: t('settings.themeSystem') },
            { key: 'light', label: t('settings.themeLight') },
            { key: 'dark', label: t('settings.themeDark') },
          ]}
        />
      </View>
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
      <View style={styles.section}>
        <SectionHeader title={t('personal.account')} />
        <Button title={t('deleteAccount.title')} variant="danger" fullWidth loading={remove.isPending} onPress={onDeleteAccount} />
        {remove.isError ? <ErrorText message={errorMessage(remove.error, t)} /> : null}
      </View>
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

const styles = StyleSheet.create({
  section: { gap: space.sm },
});
