import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text } from 'react-native';

import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { errorMessage, unwrap } from '@/api/errors';
import { GuestBook } from '@/guests/GuestBook';
import { addToHistory, clearHistory, loadHistory } from '@/guests/searchHistory';
import { useCan, useSession } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { guestListKey, guestSearchKey } from '@/stays/keys';
import { GUEST_SEARCH_LIMIT, GUEST_SEARCH_MAX } from '@/stays/limits';
import { callUrl, whatsAppUrl } from '@/stays/phone';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Action } from '@/ui/ActionButtons';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { RecentSearches } from '@/ui/RecentSearches';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { SearchField } from '@/ui/SearchField';

type Guest = components['schemas']['GuestSummary'];

// Decision 8: at least 2 characters, searched once typing pauses for 300 ms.
const MIN_CHARS = 2;
const SEARCH_DELAY_MS = 300;

export default function Guests() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';
  const { edit: canEdit } = useCan();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);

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

  // Only for the way the numbers are written.
  const pension = useQuery({
    queryKey: pensionQueryKey(pensionId),
    queryFn: async () => unwrap(await api.GET('/api/pensions/{pid}', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  const book = useQuery({
    queryKey: guestListKey(pensionId),
    queryFn: async () => unwrap(await api.GET('/api/pensions/{pid}/guests', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });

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
    void book.refetch();
    if (ready) void search.refetch();
  });

  const tooShort = text.trim().length < MIN_CHARS;
  // The book stays on screen until a search is really asked.
  const searching = !tooShort && ready;
  const results = searching ? search.data : undefined;
  const asked = searching ? search : book;

  // Like any search box: the last searches drop down only while the empty box is being used.
  const suggesting = focused && text.trim() === '' && history.length > 0;

  const openUrl = (url: string) => {
    // No dialer (e.g. a tablet) or no browser: nothing useful to add for the owner.
    Linking.openURL(url).catch(() => undefined);
  };
  const actionsOf = (guest: Guest): Action[] => {
    const action = (title: string, icon: Action['icon'], onPress: () => void): Action => ({
      title,
      icon,
      accessibilityLabel: t('guests.buttonLabel', { action: title, guest: guest.name }),
      onPress,
    });
    const phone = guest.phone;
    return [
      action(t('guests.details'), 'details', () => router.push(`/guests/${guest.id}`)),
      ...(phone
        ? [
            action(t('stays.call'), 'call', () => openUrl(callUrl(phone))),
            action(t('stays.whatsApp'), 'whatsapp', () => openUrl(whatsAppUrl(phone))),
          ]
        : []),
      // A booking is made on a phone number; the form finds the guest by it.
      ...(phone && canEdit
        ? [action(t('guests.book'), 'book', () => router.push({ pathname: '/stays/new', params: { phone: phone.replace(/\D/g, '') } }))]
        : []),
    ];
  };

  const count = results
    ? t(results.length < GUEST_SEARCH_LIMIT ? 'guests.results' : 'guests.firstResults', { count: results.length })
    : !searching && book.data
      ? t('guests.count', { count: book.data.length })
      : '';
  const shown = searching ? results : book.data;

  return (
    <Screen>
      <ScreenHeader title={t('tabs.guests')} right={<Text style={[type.caption, { color: colors.textMuted }]}>{count}</Text>} />
      <SearchField
        label={t('guests.search')}
        clearLabel={t('guests.clearSearch')}
        value={text}
        onChangeText={setText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={() => remember(text)}
        placeholder={t('guests.searchPlaceholder')}
        maxLength={GUEST_SEARCH_MAX}
      />
      {suggesting ? <RecentSearches phrases={history} onPick={setText} onClear={forget} /> : null}
      {tooShort && text.trim() !== '' ? (
        <Text style={[type.caption, { color: colors.textMuted }]}>{t('guests.searchHint')}</Text>
      ) : null}
      {asked.error ? (
        <>
          <ErrorText message={errorMessage(asked.error, t)} />
          <Button title={t('common.retry')} variant="secondary" fullWidth onPress={() => void asked.refetch()} />
        </>
      ) : null}
      {!shown && !asked.error ? <Text style={[type.body, { color: colors.textMuted }]}>{t('common.loading')}</Text> : null}
      {shown && shown.length === 0 ? (
        <Text style={[type.body, { color: colors.text }]}>{t(searching ? 'guests.noResults' : 'guests.none')}</Text>
      ) : null}
      {shown && shown.length > 0 ? (
        <GuestBook
          key={searching ? 'results' : 'book'}
          guests={shown}
          lettered={!searching}
          query={searching ? query : ''}
          countryCode={pension.data?.countryCode}
          actionsOf={actionsOf}
          onOpen={searching ? () => remember(text) : undefined}
        />
      ) : null}
    </Screen>
  );
}
