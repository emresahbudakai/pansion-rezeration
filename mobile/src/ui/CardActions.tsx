import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon, type IconName } from './Icon';

export type CardAction = { title: string; accessibilityLabel: string; icon: IconName; onPress: () => void };

type Props = { actions: CardAction[]; disabled?: boolean };

/** Full-width action rows at the bottom of a Card, each under a hairline; they cancel the card's padding. */
export function CardActions({ actions, disabled = false }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.strip}>
      {actions.map((action) => (
        <Pressable
          key={action.title}
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={action.onPress}
          style={[styles.row, { borderTopColor: colors.surfaceAlt }]}>
          <View style={[styles.content, disabled && styles.inactive]}>
            <Icon name={action.icon} size={18} color={colors.primary} />
            <Text style={[type.bodyStrong, styles.title, { color: colors.primary }]}>{action.title}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // The opposite of Card's own padding: the lines run from edge to edge.
  strip: { marginHorizontal: -space.lg, marginBottom: -space.md },
  row: { minHeight: hit.min, borderTopWidth: 1, paddingHorizontal: space.lg, paddingVertical: space.sm, justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  title: { flexShrink: 1 },
  inactive: { opacity: 0.45 },
});
