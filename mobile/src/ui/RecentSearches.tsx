import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { useCardStyle } from './Card';
import { Icon } from './Icon';

type Props = { phrases: string[]; onPick: (phrase: string) => void; onClear: () => void };

/** The list that drops down under a focused, empty search box: one row per earlier search, "Temizle" in its heading. */
export function RecentSearches({ phrases, onPick, onClear }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const card = useCardStyle();
  return (
    <View testID="recent-searches" style={[card, styles.box]}>
      <View style={styles.head}>
        <Text style={[type.label, styles.grow, { color: colors.textMuted }]}>{t('guests.recentSearches')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('guests.clearHistory')} onPress={onClear} style={styles.clear}>
          <Text style={[type.caption, { color: colors.danger }]}>{t('guests.clearHistoryShort')}</Text>
        </Pressable>
      </View>
      {phrases.map((phrase) => (
        <Pressable key={phrase} accessibilityRole="button" accessibilityLabel={phrase} onPress={() => onPick(phrase)} style={styles.phrase}>
          <Icon name="history" size={18} color={colors.textMuted} />
          <Text numberOfLines={1} style={[type.body, styles.grow, { color: colors.text }]}>
            {phrase}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingHorizontal: space.lg, paddingBottom: space.xs },
  head: { flexDirection: 'row', alignItems: 'center' },
  clear: { minHeight: hit.min, minWidth: hit.min, justifyContent: 'center', alignItems: 'flex-end' },
  phrase: { minHeight: hit.min, flexDirection: 'row', alignItems: 'center', gap: space.md },
  grow: { flex: 1 },
});
