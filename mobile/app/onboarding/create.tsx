import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { ActionBar } from '@/ui/ActionBar';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

export default function CreatePension() {
  const { t } = useTranslation();
  const router = useRouter();
  const { refreshMe, selectPension } = useSession();
  const [name, setName] = useState('');
  const createdId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      // Once created, a retry must not POST again (it would create a second pension).
      if (createdId.current === null) {
        // Turkey only for now; the backend still keeps both fields.
        const pension = unwrap(
          await api.POST('/api/pensions', {
            body: { name: name.trim(), countryCode: 'TR', timezone: 'Europe/Istanbul' },
          }),
        );
        createdId.current = pension.id;
      }
      await refreshMe();
      await selectPension(createdId.current);
      // Drop the onboarding screens: back from setup must not offer "create" again (a second pension).
      if (router.canDismiss()) router.dismissAll();
      router.replace('/setup');
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      scroll
      bar={
        <ActionBar>
          {error ? <ErrorText message={error} /> : null}
          <Button
            title={t('onboarding.createSubmit')}
            fullWidth
            onPress={submit}
            loading={busy}
            disabled={name.trim().length === 0}
          />
        </ActionBar>
      }>
      <TextField label={t('onboarding.pensionName')} value={name} onChangeText={setName} maxLength={100} />
    </Screen>
  );
}
