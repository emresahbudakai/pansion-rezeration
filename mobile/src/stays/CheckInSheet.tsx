import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { roomLabel } from '@/stays/roomLabel';
import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Checkbox } from '@/ui/Checkbox';

type Props = {
  visible: boolean;
  targets: { stayId: string; roomName: string }[];
  initiallyChecked: string[];
  onConfirm: (stayIds: string[]) => void;
  onClose: () => void;
};

/** Bottom sheet asking which rooms of a booking arrived. "Tamam" needs at least one ticked room. */
export function CheckInSheet({ visible, targets, initiallyChecked, onConfirm, onClose }: Props) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessible={false} />
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {/* Mounted per opening, so the ticks start from initiallyChecked every time. */}
          {visible ? <Body targets={targets} initiallyChecked={initiallyChecked} onConfirm={onConfirm} onClose={onClose} /> : null}
        </View>
      </View>
    </Modal>
  );
}

function Body({ targets, initiallyChecked, onConfirm, onClose }: Omit<Props, 'visible'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [checked, setChecked] = useState(() => new Set(initiallyChecked));
  const toggle = (stayId: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(stayId)) next.delete(stayId);
      else next.add(stayId);
      return next;
    });
  const picked = targets.filter((r) => checked.has(r.stayId)).map((r) => r.stayId);

  return (
    <>
      <Text style={[type.heading, { color: colors.text }]}>{t('stays.checkInSheet.title')}</Text>
      {targets.map((r) => (
        <Checkbox key={r.stayId} label={roomLabel(r.roomName)} checked={checked.has(r.stayId)} onPress={() => toggle(r.stayId)} />
      ))}
      <Button title={t('stays.checkInSheet.confirm')} fullWidth disabled={picked.length === 0} onPress={() => onConfirm(picked)} />
      <Button title={t('common.cancel')} variant="secondary" fullWidth onPress={onClose} />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1 },
  sheet: {
    borderTopWidth: 1,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: space.lg,
    paddingBottom: space.xxl,
    gap: space.sm,
  },
});
