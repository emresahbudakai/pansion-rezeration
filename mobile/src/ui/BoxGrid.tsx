import { Fragment } from 'react';
import { PixelRatio, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Palette } from '@/theme/colors';
import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon, type IconName } from './Icon';

export type BoxTone = 'plain' | 'attention' | 'option' | 'unpaid' | 'done';

export type BoxAction = { icon: IconName; title: string; accessibilityLabel: string; onPress: () => void; disabled?: boolean };

export type Box = {
  key: string;
  /** The room, on a small plate; its tone and the tag's are the only colours of a box. */
  plate: string;
  plateTone?: 'plain' | 'attention' | 'option';
  tag?: { text: string; tone: BoxTone };
  /** What a tap does at once, for a box without actions. */
  icon?: IconName;
  title: string;
  lines: { text: string; tone?: BoxTone }[];
  accessibilityLabel: string;
  /** Without it the box only shows its texts. */
  onPress?: () => void;
  /** Opened under the box while it is the open one. */
  actions?: BoxAction[];
};

const BORDER = 1.5;
const PLATE = 28;
const POINTER = 12;

// A large font gets the whole width.
const boxesPerRow = (fontScale: number) => (fontScale > 1.3 ? 1 : 2);

/** The width a box leaves for its texts, on a screen with the usual side padding. */
export function boxTextWidth(windowWidth: number, fontScale: number): number {
  const perRow = boxesPerRow(fontScale);
  return (windowWidth - space.lg * 2 - space.sm * (perRow - 1)) / perRow - (space.md + BORDER) * 2;
}

const toneColor = (tone: BoxTone, colors: Palette): string =>
  ({
    plain: colors.textMuted,
    attention: colors.status.attention.color,
    option: colors.status.option.color,
    unpaid: colors.status.unpaid.color,
    done: colors.status.checkedIn.color,
  })[tone];

/** Calm boxes, two to a row. Tapping one opens its actions in a strip under its row, pointing at it. */
export function BoxGrid({ boxes, openKey = null }: { boxes: Box[]; openKey?: string | null }) {
  const perRow = boxesPerRow(PixelRatio.getFontScale());
  const rows: Box[][] = [];
  for (let i = 0; i < boxes.length; i += perRow) rows.push(boxes.slice(i, i + perRow));
  return (
    <View style={styles.grid}>
      {rows.map((row) => {
        const openAt = row.findIndex((b) => b.key === openKey);
        const actions = openAt < 0 ? undefined : row[openAt].actions;
        return (
          <Fragment key={row[0].key}>
            <View style={styles.row}>
              {row.map((box) => (
                <BoxView key={box.key} box={box} open={box.key === openKey} />
              ))}
              {row.length < perRow ? <View testID="box-spacer" style={styles.spacer} /> : null}
            </View>
            {actions ? <ActionStrip actions={actions} pointAt={(openAt + 0.5) / perRow} /> : null}
          </Fragment>
        );
      })}
    </View>
  );
}

function BoxView({ box, open }: { box: Box; open: boolean }) {
  const { colors } = useTheme();
  const { attention, option } = colors.status;
  const plate = {
    plain: { fill: colors.surfaceAlt, text: colors.text },
    attention: { fill: colors.attentionSoft, text: attention.color },
    option: { fill: option.fill, text: option.onFill },
  }[box.plateTone ?? 'plain'];
  const style = [styles.box, { backgroundColor: colors.surface, borderColor: open ? colors.primary : colors.border }];
  const body = (
    <>
      <View style={styles.head}>
        <View style={[styles.plate, { backgroundColor: plate.fill }]}>
          <Text numberOfLines={1} style={[type.subheading, { color: plate.text }]}>
            {box.plate}
          </Text>
        </View>
        {box.tag ? (
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[type.small, styles.tag, { color: toneColor(box.tag.tone, colors) }]}>
            {box.tag.text}
          </Text>
        ) : null}
        {box.icon ? <Icon name={box.icon} size={18} color={colors.primary} /> : null}
      </View>
      <Text numberOfLines={1} style={[type.bodyStrong, { color: colors.text }]}>
        {box.title}
      </Text>
      {box.lines.map((line) => (
        <Text key={line.text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[type.caption, { color: toneColor(line.tone ?? 'plain', colors) }]}>
          {line.text}
        </Text>
      ))}
    </>
  );
  if (!box.onPress) {
    return (
      <View accessible accessibilityLabel={box.accessibilityLabel} style={style}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={box.accessibilityLabel}
      accessibilityState={box.actions ? { expanded: open } : undefined}
      onPress={box.onPress}
      style={style}>
      {body}
    </Pressable>
  );
}

/** `pointAt`: where the open box's middle is, 0-1 of the width. */
function ActionStrip({ actions, pointAt }: { actions: BoxAction[]; pointAt: number }) {
  const { colors } = useTheme();
  const edge = { backgroundColor: colors.surface, borderColor: colors.primary };
  return (
    <View testID="box-actions" style={[styles.strip, edge]}>
      <View style={[styles.pointer, edge, { left: `${pointAt * 100}%` }]} />
      {actions.map((a, i) => (
        <Pressable
          key={a.title}
          accessibilityRole="button"
          accessibilityLabel={a.accessibilityLabel}
          accessibilityState={{ disabled: a.disabled ?? false }}
          disabled={a.disabled}
          onPress={a.onPress}
          style={({ pressed }) => [
            styles.action,
            i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.border },
            pressed && { backgroundColor: colors.surfaceAlt },
            a.disabled && styles.inactive,
          ]}>
          <Icon name={a.icon} color={colors.primary} />
          <Text numberOfLines={1} adjustsFontSizeToFit style={[type.bar, { color: colors.primary }]}>
            {a.title}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  // As wide as a box: with flex, the padding and the edge count on top.
  spacer: { flex: 1, paddingHorizontal: space.md + BORDER },
  box: { flex: 1, borderWidth: BORDER, borderRadius: radius.md, padding: space.md, paddingTop: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginBottom: space.xs },
  plate: { minHeight: PLATE, minWidth: PLATE, flexShrink: 1, paddingHorizontal: space.sm, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  tag: { flexShrink: 1 },
  strip: { flexDirection: 'row', borderWidth: BORDER, borderRadius: radius.md, padding: space.xs },
  // A square turned on its corner, half of it over the strip's top edge.
  pointer: {
    position: 'absolute',
    top: -(POINTER / 2 + BORDER),
    width: POINTER,
    height: POINTER,
    marginLeft: -POINTER / 2,
    borderTopWidth: BORDER,
    borderLeftWidth: BORDER,
    transform: [{ rotate: '45deg' }],
  },
  action: { flex: 1, minHeight: hit.min + space.sm, alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingHorizontal: space.xs / 2 },
  inactive: { opacity: 0.45 },
});
