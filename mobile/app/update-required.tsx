import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { errorMessage } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';

export default function UpdateRequired() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { recheckVersion } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function retry() {
    setBusy(true);
    setError(null);
    try {
      if (await recheckVersion()) router.replace('/');
      else setError(t('update.stillOld'));
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title={t('update.title')} />
      <Text style={[type.body, { color: colors.text }]}>{t('update.message')}</Text>
      <Text style={[type.bodyStrong, { color: colors.text }]}>{t('update.install')}</Text>
      {error ? <ErrorText message={error} /> : null}
      <Button title={t('common.retry')} variant="secondary" fullWidth onPress={() => void retry()} loading={busy} />
    </Screen>
  );
}
