import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { guestSearchKey } from '@/stays/keys';
import { GUEST_SEARCH_MAX } from '@/stays/limits';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { useTheme } from '@/theme/useTheme';
import { ErrorText } from '@/ui/ErrorText';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

// Decision 8: at least 2 characters, searched once typing pauses for 300 ms.
const MIN_CHARS = 2;
const SEARCH_DELAY_MS = 300;

export default function Guests() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const ready = query.length >= MIN_CHARS;
  const search = useQuery({
    queryKey: guestSearchKey(pensionId, query),
    queryFn: async () =>
      unwrap(await api.POST('/api/pensions/{pid}/guests/search', { params: { path: { pid: pensionId } }, body: { query } })),
    enabled: pensionId !== '' && ready,
    // The old results stay on screen until the new answer arrives.
    placeholderData: keepPreviousData,
  });
  useRefreshOnFocus(() => {
    if (ready) void search.refetch();
  });

  const tooShort = text.trim().length < MIN_CHARS;
  const results = !tooShort && ready ? search.data : undefined;

  return (
    <Screen>
      <TextField
        label={t('guests.search')}
        value={text}
        onChangeText={setText}
        placeholder={t('guests.searchPlaceholder')}
        autoCorrect={false}
        returnKeyType="search"
        maxLength={GUEST_SEARCH_MAX}
      />
      {tooShort ? <Text style={{ color: colors.textMuted }}>{t('guests.searchHint')}</Text> : null}
      {!tooShort && ready && !search.data && search.isFetching ? (
        <Text style={{ color: colors.textMuted }}>{t('common.loading')}</Text>
      ) : null}
      {!tooShort && search.error ? <ErrorText message={errorMessage(search.error, t)} /> : null}
      {results && results.length === 0 ? <Text style={{ color: colors.text }}>{t('guests.noResults')}</Text> : null}
      {results && results.length > 0 ? (
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.list}>
          <View>
            {results.map((g) => {
              const visits = t('stays.visits', { count: g.visitCount });
              return (
                <ListRow
                  key={g.id}
                  title={g.name}
                  subtitle={g.phone ? t('guests.resultLine', { phone: g.phone, visits }) : visits}
                  onPress={() => router.push(`/guests/${g.id}`)}
                />
              );
            })}
          </View>
        </ScrollView>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
});
