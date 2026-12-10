import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ErrorText } from '@/ui/ErrorText';
import { Icon } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

const LOST = ['rooms', 'stays', 'guests', 'team'] as const;

const plain = (name: string) => name.trim().toLocaleLowerCase('tr');

/** For a pension owner: what goes with the account, confirmed by typing the name of each owned pension. */
export default function DeleteAccount() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { me, deleteAccount, refreshMe } = useSession();
  const owned = me?.memberships.filter((m) => m.role === 'OWNER') ?? [];
  const [typed, setTyped] = useState<Record<string, string>>({});
  const confirmed = owned.length > 0 && owned.every((m) => plain(typed[m.pensionId] ?? '') === plain(m.pensionName));
  const remove = useMutation({
    mutationFn: () => deleteAccount(owned.map((m) => m.pensionId)),
    onError: () => refreshMe().catch(() => {}), // the owned pensions may have changed on another phone
  });

  return (
    <Screen scroll>
      <Text style={[type.body, { color: colors.text }]}>
        {t('deleteAccount.ownerIntro', { pensions: owned.map((m) => m.pensionName).join(', ') })}
      </Text>
      <Card style={styles.list}>
        {LOST.map((key) => (
          <View key={key} style={styles.row}>
            <Icon name="close" size={18} color={colors.danger} />
            <Text style={[type.body, styles.rowText, { color: colors.text }]}>{t(`deleteAccount.lost.${key}`)}</Text>
          </View>
        ))}
      </Card>
      <Text style={[type.body, { color: colors.textMuted }]}>{t('deleteAccount.hold')}</Text>
      {owned.map((m) => (
        <TextField
          key={m.pensionId}
          label={owned.length === 1 ? t('deleteAccount.typeName') : t('deleteAccount.typeThisName', { name: m.pensionName })}
          value={typed[m.pensionId] ?? ''}
          onChangeText={(text) => setTyped((all) => ({ ...all, [m.pensionId]: text }))}
          autoCorrect={false}
        />
      ))}
      {remove.isError ? <ErrorText message={errorMessage(remove.error, t)} /> : null}
      <Button
        title={t('deleteAccount.submitOwner')}
        variant="danger"
        fullWidth
        disabled={!confirmed}
        loading={remove.isPending}
        onPress={() => remove.mutate()}
      />
      <Button title={t('common.cancel')} variant="quiet" fullWidth disabled={remove.isPending} onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rowText: { flex: 1 },
});
