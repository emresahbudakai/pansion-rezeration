import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export const UNDO_VISIBLE_MS = 6000;

type Props = {
  message: string;
  onUndo: () => void;
  /** Called when the bar times out, so the parent can clear its undo state. */
  onHide?: () => void;
  /** Change it to show (and restart the timer for) the same message again. Defaults to the message. */
  id?: string | number;
};

/** Message with an undo action; disappears by itself after 6 seconds. */
export function UndoBar({ message, onUndo, onHide, id }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const barId = id ?? message;
  // Remember which bar timed out, so a new message/id shows again without resetting state in an effect.
  const [expiredFor, setExpiredFor] = useState<string | number | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setExpiredFor(barId);
      onHide?.();
    }, UNDO_VISIBLE_MS);
    return () => clearTimeout(timer);
    // onHide is read when the timer fires; restarting the timer on every parent render would never let it expire
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barId]);

  useEffect(() => {
    // Android announces live regions itself; iOS needs an explicit announcement.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [barId, message]);

  if (expiredFor === barId) return null;
  return (
    <View accessibilityLiveRegion="polite" style={[styles.bar, { backgroundColor: colors.text }]}>
      <Text style={[type.body, styles.message, { color: colors.background }]}>{message}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('stays.undo')} onPress={onUndo} style={styles.action}>
        <Text style={[type.bodyStrong, styles.actionText, { color: colors.background }]}>{t('stays.undo')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.md, paddingLeft: space.lg, paddingRight: space.xs },
  message: { flex: 1, paddingVertical: space.md },
  action: { minHeight: hit.min, minWidth: hit.min, paddingHorizontal: space.md, alignItems: 'center', justifyContent: 'center' },
  actionText: { textDecorationLine: 'underline' },
});
