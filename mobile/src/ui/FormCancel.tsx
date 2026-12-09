import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Pressable, StyleSheet } from 'react-native';

import { hit } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { useConfirm } from './Dialog';
import { Icon } from './Icon';

/**
 * Leaving a form (forms open as full-screen modals, see the (app) layout): closes it right away, or with unsaved
 * changes asks first. Android's back button does the same. The header arrow and the "Vazgeç" button at the
 * bottom of the form both call the returned function.
 */
export function useFormCancel(dirty: boolean): () => void {
  const { t } = useTranslation();
  const router = useRouter();
  const confirm = useConfirm();

  const cancel = useCallback(() => {
    if (!dirty) {
      router.back();
      return;
    }
    void confirm({
      title: t('form.discardTitle'),
      confirmLabel: t('form.discard'),
      cancelLabel: t('form.keepEditing'),
      destructive: true,
    }).then((leave) => {
      if (leave) router.back();
    });
  }, [dirty, router, t, confirm]);

  useFocusEffect(
    useCallback(() => {
      if (!dirty) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        cancel();
        return true;
      });
      return () => sub.remove();
    }, [dirty, cancel]),
  );

  return cancel;
}

/** The back arrow on the left of a form's header, drawn like the stack's own back arrow (primary colour). */
export function FormCancel({ onCancel }: { onCancel: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Stack.Screen
      options={{
        headerLeft: () => (
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={onCancel} style={styles.touch}>
            <Icon name="back" color={colors.primary} />
          </Pressable>
        ),
      }}
    />
  );
}

const styles = StyleSheet.create({
  touch: { minWidth: hit.min, minHeight: hit.min, alignItems: 'center', justifyContent: 'center' },
});
