import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { errorMessage } from '@/api/errors';
import { GoogleUnavailableError } from '@/auth/google';
import { PendingDeletionNotice } from '@/session/PendingDeletionNotice';
import { useSession } from '@/session/SessionProvider';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { TextField } from '@/ui/TextField';

export default function SignIn() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { signInWithGoogle, signInDev, pendingDeletion } = useSession();
  const [busy, setBusy] = useState<'google' | 'dev' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');

  async function run(kind: 'google' | 'dev', action: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof GoogleUnavailableError ? t('auth.googleUnavailable') : errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  }

  if (pendingDeletion) return <PendingDeletionNotice pending={pendingDeletion} />;

  return (
    <Screen scroll>
      <Text accessibilityRole="header" style={[type.title, styles.title, { color: colors.text }]}>
        {t('app.name')}
      </Text>
      <Button
        title={t('auth.googleButton')}
        fullWidth
        loading={busy === 'google'}
        disabled={busy !== null}
        onPress={() => run('google', signInWithGoogle)}
      />
      {__DEV__ ? (
        <>
          <SectionHeader title={t('auth.devTitle')} />
          <TextField
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />
          <Button
            title={t('auth.devButton')}
            variant="secondary"
            fullWidth
            loading={busy === 'dev'}
            disabled={busy !== null || email.trim() === ''}
            onPress={() => run('dev', () => signInDev(email.trim()))}
          />
        </>
      ) : null}
      {error ? <ErrorText message={error} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginVertical: space.xl, textAlign: 'center' },
});
