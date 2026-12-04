import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

type Props = {
  names: string[];
  /** Names shown in the danger style (clash with an existing room). */
  clashes?: string[];
  /** Tapping toggles; when omitted the tiles are display only. */
  onToggle?: (name: string) => void;
  selected?: string[];
  /** Tiles that cannot be toggled (already taken by another choice). */
  locked?: string[];
  /** Bed count shown under the name. */
  beds?: Record<string, number>;
};

export function RoomTiles({ names, clashes = [], onToggle, selected = [], locked = [], beds }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {names.map((name) => {
        const isSelected = selected.includes(name);
        const isLocked = locked.includes(name);
        const isClash = clashes.includes(name);
        const background = isSelected ? colors.primary : colors.surface;
        const textColor = isSelected ? colors.onPrimary : colors.text;
        const mutedColor = isSelected ? colors.onPrimary : colors.textMuted;
        const content = (
          <>
            <Text style={[styles.name, { color: textColor }]}>{name}</Text>
            {beds?.[name] !== undefined ? (
              <Text style={[styles.beds, { color: mutedColor }]}>{t('setup.bedsShort', { n: beds[name] })}</Text>
            ) : null}
          </>
        );
        const tileStyle = [
          styles.tile,
          { backgroundColor: background, borderColor: isClash ? colors.danger : colors.border },
          isClash && styles.thick,
          isLocked && styles.locked,
        ];
        return onToggle ? (
          <Pressable
            key={name}
            accessibilityRole="checkbox"
            accessibilityLabel={name}
            accessibilityState={{ checked: isSelected, disabled: isLocked }}
            disabled={isLocked}
            onPress={() => onToggle(name)}
            style={tileStyle}>
            {content}
          </Pressable>
        ) : (
          <View key={name} style={tileStyle}>
            {content}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    minWidth: 56,
    minHeight: 48,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thick: { borderWidth: 3 },
  locked: { opacity: 0.45 },
  name: { fontSize: 16, fontWeight: '600' },
  beds: { fontSize: 12 },
});
