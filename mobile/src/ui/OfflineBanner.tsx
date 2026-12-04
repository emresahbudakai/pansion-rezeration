import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/useTheme';

/** Persistent banner at the top while there is no connection (the app is online-only). */
export function OfflineBanner() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    // isConnected is null while unknown: that is not offline.
    return NetInfo.addEventListener((state) => setOffline(state.isConnected === false));
  }, []);

  if (!offline) return null;
  return (
    <View
      accessibilityRole="alert"
      style={[styles.banner, { backgroundColor: colors.danger, paddingTop: insets.top + 8 }]}>
      <Text style={[styles.text, { color: colors.onDanger }]}>{t('offline.banner')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { paddingHorizontal: 16, paddingBottom: 8, alignItems: 'center' },
  text: { fontSize: 14, fontWeight: '600' },
});
