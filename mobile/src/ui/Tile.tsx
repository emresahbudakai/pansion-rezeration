import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { useCardStyle } from './Card';

export const TILES_PER_ROW = 3;

/** Small boxes (rooms), three to a row; a short last row is centred. Its children are `Tile`s or Cards with `tileStyle`. */
export function TileGrid({ children }: { children: ReactNode }) {
  const items = Children.toArray(children);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += TILES_PER_ROW) rows.push(items.slice(i, i + TILES_PER_ROW));
  return (
    <View style={styles.wrap}>
      {rows.map((row, i) => (
        <View key={i} testID="tile-row" style={[styles.row, row.length < TILES_PER_ROW ? styles.shortRow : styles.fullRow]}>
          {row}
        </View>
      ))}
    </View>
  );
}

type Props = {
  title: string;
  subtitle: string;
  accessibilityLabel: string;
  /** Without it the tile only shows its room. */
  onPress?: () => void;
  /** Given: the tile can be picked (see `role`). Not given: a tap acts at once. */
  selected?: boolean;
  /** With `selected`: 'checkbox' when several can be picked, 'radio' for one of a group. */
  role?: 'checkbox' | 'radio';
  disabled?: boolean;
};

/** One box of a TileGrid; a picked one gets the card's selected frame. */
export function Tile({ title, subtitle, accessibilityLabel, onPress, selected, role = 'checkbox', disabled = false }: Props) {
  const { colors } = useTheme();
  const style = [useCardStyle({ selected }), tileStyle, styles.pick, disabled && styles.inactive];
  const body = (
    <>
      <Text numberOfLines={2} style={[type.bodyStrong, styles.text, { color: colors.text }]}>
        {title}
      </Text>
      <Text style={[type.caption, styles.text, { color: colors.textMuted }]}>{subtitle}</Text>
    </>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} style={style}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole={selected === undefined ? 'button' : role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected === undefined ? { disabled } : { checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={style}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  fullRow: { justifyContent: 'space-between' },
  shortRow: { justifyContent: 'center' },
  tile: {
    // A third of the row minus its share of the two gaps, so three always fit.
    flexBasis: '30%',
    flexGrow: 1,
    flexShrink: 1,
    maxWidth: '32%',
    paddingHorizontal: space.xs,
    paddingVertical: space.sm,
    alignItems: 'center',
    gap: space.sm,
  },
  pick: { minHeight: hit.min, justifyContent: 'center', gap: space.xs },
  inactive: { opacity: 0.45 },
  text: { textAlign: 'center' },
});

export const tileStyle = styles.tile;
