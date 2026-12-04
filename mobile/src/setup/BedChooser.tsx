import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';

const MIN_MANY = 4;
const MAX_BEDS = 50;

type Props = {
  onChoose: (beds: number) => void;
  /** A bed count that cannot be chosen (already the default for the group). */
  exclude?: number | null;
  selected?: number | null;
  /** Called when the 4+ picker opens, so a caller holding a selection can drop it until Tamam. */
  onOpenMany?: () => void;
};

/** 1, 2, 3 and "4+"; 4+ opens a number picker (4–50). */
export function BedChooser({ onChoose, exclude = null, selected = null, onOpenMany }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [many, setMany] = useState(selected !== null && selected >= MIN_MANY ? selected : null);

  return (
    <View style={styles.wrap}>
      {[1, 2, 3].map((n) => (
        <Button
          key={n}
          title={t('setup.bedsOption', { n })}
          variant={selected === n ? 'primary' : 'secondary'}
          disabled={exclude === n}
          onPress={() => {
            setMany(null);
            onChoose(n);
          }}
        />
      ))}
      <Button
        title={t('setup.fourPlus')}
        variant={selected !== null && selected >= MIN_MANY ? 'primary' : 'secondary'}
        onPress={() => {
          setMany(many ?? MIN_MANY);
          onOpenMany?.();
        }}
      />
      {many !== null ? (
        <View style={styles.picker}>
          <Button title={t('setup.fewer')} variant="secondary" disabled={many <= MIN_MANY} onPress={() => setMany(many - 1)} />
          <Text style={[styles.count, { color: colors.text }]}>{t('setup.bedsPicked', { n: many })}</Text>
          <Button title={t('setup.more')} variant="secondary" disabled={many >= MAX_BEDS} onPress={() => setMany(many + 1)} />
          <Button title={t('setup.confirmBeds')} disabled={exclude === many} onPress={() => onChoose(many)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  picker: { gap: 12, alignItems: 'stretch' },
  count: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
});
