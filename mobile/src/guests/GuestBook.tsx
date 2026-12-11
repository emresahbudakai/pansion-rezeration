import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { components } from '@/api/schema';
import { phoneText } from '@/stays/phone';
import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionStrip, STRIP_BORDER, type Action } from '@/ui/ActionStrip';

import { bookRows, splitMatch, type BookRow } from './bookRows';

type Guest = components['schemas']['GuestSummary'];
type Row = BookRow<Guest> | { kind: 'actions'; letter: string; guest: Guest };

// Fixed heights (grown with the font): where each row is, is known without drawing the ones before it.
const GUEST_HEIGHT = 54;
const LETTER_HEIGHT = 26;
// The strip and the space around it; only the names under the icons grow.
const ACTIONS_HEIGHT = 62;
const ACTIONS_TEXT_HEIGHT = 18;

type Props = {
  guests: Guest[];
  /** In alphabetical order under letters; otherwise as given. */
  lettered: boolean;
  /** The searched text, marked in the names. */
  query?: string;
  countryCode: string | undefined;
  actionsOf: (guest: Guest) => Action[];
  /** A guest has been opened. */
  onOpen?: () => void;
};

/** The guests as a phone book. A tap on one opens its actions under it. */
export function GuestBook({ guests, lettered, query = '', countryCode, actionsOf, onOpen }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const scale = Math.max(1, useWindowDimensions().fontScale);
  const [openId, setOpenId] = useState<string | null>(null);
  const [height, setHeight] = useState(0);
  const list = useRef<FlatList<Row>>(null);
  const scrolled = useRef(0);

  const closed = useMemo<Row[]>(
    () => (lettered ? bookRows(guests) : guests.map((guest) => ({ kind: 'guest', letter: '', guest }))),
    [guests, lettered],
  );
  const { rows, offsets, total, stickies } = useMemo(() => {
    const all = closed.flatMap<Row>((row) =>
      row.kind === 'guest' && row.guest.id === openId ? [row, { kind: 'actions', letter: row.letter, guest: row.guest }] : [row],
    );
    const heights = { guest: GUEST_HEIGHT * scale, letter: LETTER_HEIGHT * scale, actions: ACTIONS_HEIGHT + ACTIONS_TEXT_HEIGHT * scale };
    const starts = [0];
    // The opened guest's frame keeps clear of the row above it.
    all.forEach((row, i) => starts.push(starts[i] + heights[row.kind] + (row.kind === 'guest' && row.guest.id === openId ? space.sm : 0)));
    return {
      rows: all,
      offsets: starts,
      total: starts[all.length],
      stickies: all.flatMap((row, i) => (row.kind === 'letter' ? [i] : [])),
    };
  }, [closed, openId, scale]);

  // Actions that would open below the edge are brought into view.
  const actionsAt = rows.findIndex((row) => row.kind === 'actions');
  const actionsEnd = actionsAt < 0 ? 0 : offsets[actionsAt + 1];
  useEffect(() => {
    if (height > 0 && actionsEnd > scrolled.current + height) {
      list.current?.scrollToOffset({ offset: actionsEnd - height, animated: true });
    }
    // Only when a guest is opened, not when the list is moved or resized.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  const renderRow = ({ item, index }: { item: Row; index: number }) => {
    const size = { height: offsets[index + 1] - offsets[index] };
    if (item.kind === 'letter') {
      return (
        <View style={[styles.letter, size, { backgroundColor: colors.table.group }]}>
          <Text accessibilityRole="header" style={[type.bar, { color: colors.text }]}>
            {item.letter}
          </Text>
        </View>
      );
    }
    const { guest } = item;
    const open = guest.id === openId;
    if (item.kind === 'actions') {
      return (
        <View testID="guest-actions" style={[styles.actions, size]}>
          <ActionStrip actions={actionsOf(guest)} pointAt={0.5} />
        </View>
      );
    }
    const phone = guest.phone ? phoneText(guest.phone, countryCode) : t('guests.noPhone');
    const visits = guest.visitCount > 0 ? t('stays.visits', { count: guest.visitCount }) : null;
    const [before, match, after] = splitMatch(guest.name, query);
    const first = index === 0 || rows[index - 1].kind === 'letter';
    return (
      <View style={[size, !first && { borderTopWidth: 1, borderTopColor: colors.table.line }, open && styles.around]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[guest.name, phone, ...(visits ? [visits] : [])].join(', ')}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            setOpenId(open ? null : guest.id);
            if (!open) onOpen?.();
          }}
          style={({ pressed }) => [
            styles.guest,
            { backgroundColor: pressed ? colors.surfaceAlt : colors.surface },
            open && [styles.open, { borderColor: colors.primary }],
          ]}>
          <View style={styles.texts}>
            <Text numberOfLines={1} style={[type.bodyStrong, { color: colors.text }]}>
              {before}
              {match ? <Text style={{ backgroundColor: colors.status.option.fill, color: colors.status.option.onFill }}>{match}</Text> : null}
              {after}
            </Text>
            <Text numberOfLines={1} style={[type.caption, { color: colors.textMuted }]}>
              {phone}
            </Text>
          </View>
          {visits ? <Text style={[type.caption, { color: colors.textMuted }]}>{visits}</Text> : null}
        </Pressable>
      </View>
    );
  };

  return (
    <View testID="guest-book-root" style={styles.root} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {/* As tall as its rows, at most the space there is. */}
      <View style={[styles.card, { height: total + 2, borderColor: colors.border, backgroundColor: colors.surface }]}>
        <FlatList
          ref={list}
          testID="guest-book"
          data={rows}
          keyExtractor={(row) => (row.kind === 'letter' ? row.letter : `${row.kind}-${row.guest.id}`)}
          renderItem={renderRow}
          getItemLayout={(_, index) => ({ index, offset: offsets[index], length: offsets[index + 1] - offsets[index] })}
          stickyHeaderIndices={stickies}
          initialNumToRender={20}
          onScroll={(e) => {
            scrolled.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={32}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  card: { maxHeight: '100%', borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  letter: { justifyContent: 'center', paddingHorizontal: space.md },
  guest: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md },
  texts: { flex: 1 },
  // The same space around the frames on every side.
  around: { paddingTop: space.sm, paddingHorizontal: space.sm },
  open: { paddingHorizontal: space.sm, borderWidth: STRIP_BORDER, borderRadius: radius.md },
  actions: { padding: space.sm },
});
