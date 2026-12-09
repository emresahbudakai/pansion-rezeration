import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '@/api/client';
import { ApiError, errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { normalizeInviteCode } from '@/setup/normalizeInviteCode';
import { ActionBar } from '@/ui/ActionBar';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

export default function JoinPension() {
  const { t } = useTranslation();
  const router = useRouter();
  const { refreshMe, selectPension } = useSession();
  const [code, setCode] = useState('');
  const joinedId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      // Once accepted, a retry only redoes the follow-up steps (the code is already used up).
      if (joinedId.current === null) {
        const joined = unwrap(await api.POST('/api/invites/accept', { body: { code: normalizeInviteCode(code) } }));
        joinedId.current = joined.pensionId;
      }
      await refreshMe();
      await selectPension(joinedId.current);
      // Drop the onboarding screens so back from the app cannot return to them.
      if (router.canDismiss()) router.dismissAll();
      router.replace('/occupancy');
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'ALREADY_MEMBER' ? t('onboarding.alreadyMember') : errorMessage(e, t));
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
            title={t('onboarding.joinSubmit')}
            fullWidth
            onPress={submit}
            loading={busy}
            disabled={normalizeInviteCode(code).length === 0}
          />
        </ActionBar>
      }>
      <TextField
        label={t('onboarding.inviteCode')}
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={12}
      />
    </Screen>
  );
}
