import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { components } from '@/api/schema';
import { phoneText } from '@/stays/phone';
import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionButtons, type Action } from '@/ui/ActionButtons';

import { bookRows, splitMatch, type BookRow } from './bookRows';

type Guest = components['schemas']['GuestSummary'];
type Row = BookRow<Guest> | { kind: 'actions'; letter: string; guest: Guest };

// Fixed heights (grown with the font): the list can then jump to any letter without drawing what is in between.
const GUEST_HEIGHT = 54;
const LETTER_HEIGHT = 26;
const ACTIONS_HEIGHT = 64;
const INDEX_LETTER_HEIGHT = 20;

type Props = {
  guests: Guest[];
  /** In alphabetical order under letters, with the index at the side; otherwise as given. */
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
  // The letter row that is at the top of the list.
  const [topLetter, setTopLetter] = useState(0);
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
    const heights = { guest: GUEST_HEIGHT * scale, letter: LETTER_HEIGHT * scale, actions: ACTIONS_HEIGHT * scale };
    const starts = [0];
    all.forEach((row, i) => starts.push(starts[i] + heights[row.kind]));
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
    const fill = open ? colors.table.cells[1] : colors.surface;
    if (item.kind === 'actions') {
      return (
        <View testID="guest-actions" style={[styles.actions, size, { backgroundColor: fill }]}>
          <ActionButtons actions={actionsOf(guest)} />
        </View>
      );
    }
    const phone = guest.phone ? phoneText(guest.phone, countryCode) : t('guests.noPhone');
    const visits = guest.visitCount > 0 ? t('stays.visits', { count: guest.visitCount }) : null;
    const [before, match, after] = splitMatch(guest.name, query);
    const first = index === 0 || rows[index - 1].kind === 'letter';
    return (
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
          size,
          { backgroundColor: pressed ? colors.surfaceAlt : fill },
          !first && { borderTopWidth: 1, borderTopColor: colors.table.line },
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
            const { y } = e.nativeEvent.contentOffset;
            scrolled.current = y;
            // Rounded up: a jump may stop a fraction of a pixel short of its letter.
            setTopLetter(Math.max(0, stickies.findLastIndex((i) => offsets[i] <= Math.ceil(y))));
          }}
          scrollEventThrottle={32}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        />
      </View>
      {lettered && height > 0 && total > height ? (
        <LetterIndex
          letters={stickies.map((i) => rows[i].letter)}
          current={topLetter}
          height={height}
          onPick={(i) => list.current?.scrollToOffset({ offset: offsets[stickies[i]], animated: false })}
        />
      ) : null}
    </View>
  );
}

type IndexProps = { letters: string[]; current: number; height: number; onPick: (index: number) => void };

/** The letters that have guests, at the side: a tap or a slide jumps to one. Screen readers use the headings and the search. */
function LetterIndex({ letters, current, height, onPick }: IndexProps) {
  const { colors } = useTheme();
  const cell = Math.min(INDEX_LETTER_HEIGHT, height / letters.length);
  const picked = useRef(-1);
  const pick = (y: number) => {
    const i = Math.max(0, Math.min(letters.length - 1, Math.floor(y / cell)));
    if (i === picked.current) return;
    picked.current = i;
    onPick(i);
  };
  return (
    <View
      testID="letter-index"
      // The letters take no touches: the place of the finger is then always measured from the top of the strip.
      pointerEvents="box-only"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        picked.current = -1;
        pick(e.nativeEvent.locationY);
      }}
      onResponderMove={(e) => pick(e.nativeEvent.locationY)}
      style={[styles.index, { height: cell * letters.length }]}>
      {letters.map((letter, i) => (
        <View key={letter} style={[styles.indexLetter, { height: cell }]}>
          <Text maxFontSizeMultiplier={1} style={[type.small, { color: i === current ? colors.primary : colors.textMuted }]}>
            {letter}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', alignItems: 'flex-start' },
  card: { flex: 1, maxHeight: '100%', borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  letter: { justifyContent: 'center', paddingHorizontal: space.md },
  guest: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md },
  texts: { flex: 1 },
  actions: { flexDirection: 'row', paddingHorizontal: space.xs, paddingBottom: space.sm },
  // Reaches into the screen's side padding, for a wider touch area.
  index: { width: hit.min - space.md, marginRight: -space.md },
  indexLetter: { alignItems: 'center', justifyContent: 'center' },
});
