import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, BackHandler, Pressable, StyleSheet, Text } from 'react-native';

import { hit, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * "Vazgeç" on the left of a form's header (forms open as full-screen modals, see the (app) layout).
 * With unsaved changes it asks first; so does Android's back button.
 */
export function FormCancel({ dirty }: { dirty: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();

  const cancel = useCallback(() => {
    if (!dirty) {
      router.back();
      return;
    }
    Alert.alert(t('form.discardTitle'), undefined, [
      { text: t('form.keepEditing'), style: 'cancel' },
      { text: t('form.discard'), style: 'destructive', onPress: () => router.back() },
    ]);
  }, [dirty, router, t]);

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

  return (
    <Stack.Screen
      options={{
        headerLeft: () => (
          <Pressable accessibilityRole="button" onPress={cancel} hitSlop={space.sm} style={styles.button}>
            <Text style={[type.bodyStrong, { color: colors.danger }]}>{t('common.cancel')}</Text>
          </Pressable>
        ),
      }}
    />
  );
}

const styles = StyleSheet.create({
  button: { minHeight: hit.min, justifyContent: 'center' },
});
