import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { addToHistory, clearHistory, loadHistory } from '@/guests/searchHistory';
import { useSession } from '@/session/SessionProvider';
import { guestSearchKey } from '@/stays/keys';
import { GUEST_SEARCH_MAX } from '@/stays/limits';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Avatar } from '@/ui/Avatar';
import { ErrorText } from '@/ui/ErrorText';
import { Icon } from '@/ui/Icon';
import { IconButton } from '@/ui/IconButton';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { Tag } from '@/ui/Tag';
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
  const [history, setHistory] = useState<string[]>([]);

  useEffect(() => {
    if (pensionId === '') return;
    let cancelled = false;
    void loadHistory(pensionId).then((list) => {
      if (!cancelled) setHistory(list);
    });
    return () => {
      cancelled = true;
    };
  }, [pensionId]);

  // A phrase is saved when the user submits the search or taps a result, never on every debounce.
  const remember = (phrase: string) => {
    if (pensionId === '') return;
    void addToHistory(pensionId, phrase).then(setHistory);
  };
  const forget = () => {
    setHistory([]);
    void clearHistory(pensionId);
  };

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
      <ScreenHeader title={t('tabs.guests')} />
      <TextField
        label={t('guests.search')}
        value={text}
        onChangeText={setText}
        onSubmitEditing={() => remember(text)}
        placeholder={t('guests.searchPlaceholder')}
        autoCorrect={false}
        returnKeyType="search"
        maxLength={GUEST_SEARCH_MAX}
        trailing={
          <View style={styles.trailing}>
            {text !== '' ? <IconButton icon="close" accessibilityLabel={t('guests.clearSearch')} onPress={() => setText('')} /> : null}
            <Icon name="search" color={colors.textMuted} />
          </View>
        }
      />
      {tooShort ? <Text style={[type.caption, { color: colors.textMuted }]}>{t('guests.searchHint')}</Text> : null}
      {text.trim() === '' && history.length > 0 ? (
        // One line: the phrases scroll sideways when they do not fit, "Temizle" always stays in view after them.
        <View style={styles.history}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.phrases} contentContainerStyle={styles.phraseRow}>
            {history.map((phrase) => (
              <Tag key={phrase} label={phrase} onPress={() => setText(phrase)} />
            ))}
          </ScrollView>
          <Tag danger label={t('guests.clearHistoryShort')} accessibilityLabel={t('guests.clearHistory')} onPress={forget} />
        </View>
      ) : null}
      {!tooShort && ready && !search.data && search.isFetching ? (
        <Text style={[type.body, { color: colors.textMuted }]}>{t('common.loading')}</Text>
      ) : null}
      {!tooShort && search.error ? <ErrorText message={errorMessage(search.error, t)} /> : null}
      {results && results.length === 0 ? <Text style={[type.body, { color: colors.text }]}>{t('guests.noResults')}</Text> : null}
      {results && results.length > 0 ? (
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={styles.list}>
          <View style={styles.rows}>
            {results.map((g) => {
              const visits = t('stays.visits', { count: g.visitCount });
              return (
                <ListRow
                  key={g.id}
                  title={g.name}
                  left={<Avatar name={g.name} />}
                  subtitle={g.phone ? t('guests.resultLine', { phone: g.phone, visits }) : visits}
                  onPress={() => {
                    remember(text);
                    router.push(`/guests/${g.id}`);
                  }}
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
  rows: { gap: space.sm },
  history: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  phrases: { flexGrow: 0, flexShrink: 1 },
  phraseRow: { gap: space.sm },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
