import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/useTheme';

export const UNDO_VISIBLE_MS = 6000;

/** Message with an undo action; disappears by itself after 6 seconds. */
export function UndoBar({ message, onUndo }: { message: string; onUndo: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  // Remember which message timed out, so a new message shows again without resetting state in an effect.
  const [expiredFor, setExpiredFor] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setExpiredFor(message), UNDO_VISIBLE_MS);
    return () => clearTimeout(id);
  }, [message]);

  if (expiredFor === message) return null;
  return (
    <View accessibilityLiveRegion="polite" style={[styles.bar, { backgroundColor: colors.text }]}>
      <Text style={[styles.message, { color: colors.background }]}>{message}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('stays.undo')} onPress={onUndo} style={styles.action}>
        <Text style={[styles.actionText, { color: colors.background }]}>{t('stays.undo')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 8, paddingLeft: 16, paddingRight: 4 },
  message: { flex: 1, fontSize: 15, paddingVertical: 12 },
  action: { minHeight: 48, minWidth: 48, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' },
});
