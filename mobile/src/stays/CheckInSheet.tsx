import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { roomLabel } from '@/stays/roomLabel';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';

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
      <Text style={[styles.title, { color: colors.text }]}>{t('stays.checkInSheet.title')}</Text>
      {targets.map((r) => {
        const on = checked.has(r.stayId);
        return (
          <Pressable
            key={r.stayId}
            accessibilityRole="checkbox"
            accessibilityLabel={roomLabel(r.roomName)}
            accessibilityState={{ checked: on }}
            onPress={() => toggle(r.stayId)}
            style={styles.row}>
            <View style={[styles.box, { borderColor: colors.primary, backgroundColor: on ? colors.primary : colors.surface }]} />
            <Text style={[styles.room, { color: colors.text }]}>{roomLabel(r.roomName)}</Text>
          </Pressable>
        );
      })}
      <Button title={t('stays.checkInSheet.confirm')} disabled={picked.length === 0} onPress={() => onConfirm(picked)} />
      <Button title={t('common.cancel')} variant="secondary" onPress={onClose} />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1 },
  sheet: { borderTopWidth: 1, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, paddingBottom: 32, gap: 8 },
  title: { fontSize: 18, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  box: { width: 24, height: 24, borderWidth: 2, borderRadius: 4 },
  room: { fontSize: 16 },
});
