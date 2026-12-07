import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

type Props = {
  presets: string[];
  /** The selected preset; ignored while "Diğer" is selected. */
  selected?: string | null;
  otherSelected?: boolean;
  onPreset: (name: string) => void;
  onOther: () => void;
  disabled?: boolean;
};

/** Floor/group name presets as chips, plus "Diğer" for a free name. */
export function GroupChips({ presets, selected = null, otherSelected = false, onPreset, onOther, disabled = false }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const chip = (key: string, title: string, isSelected: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        isSelected
          ? { backgroundColor: colors.primary, borderColor: colors.primary }
          : { backgroundColor: colors.surface, borderColor: colors.border },
        disabled && styles.inactive,
      ]}>
      <Text style={[styles.title, { color: isSelected ? colors.onPrimary : colors.text }]}>{title}</Text>
    </Pressable>
  );
  return (
    <View style={styles.wrap}>
      {presets.map((p) => chip(p, p, !otherSelected && p === selected, () => onPreset(p)))}
      {chip('other', t('setup.groupOther'), otherSelected, onOther)}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactive: { opacity: 0.5 },
  title: { fontSize: 16 },
});
