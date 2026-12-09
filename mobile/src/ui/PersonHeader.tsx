import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Avatar } from './Avatar';

type Props = {
  name: string;
  phone?: string | null;
  /** Shown after the phone on the muted line, e.g. "3 kez geldi". */
  detail?: string | null;
  /** Makes the name a link (≥ 48 dp), e.g. to the guest's own screen. */
  onNamePress?: () => void;
  nameHint?: string;
};

/** Top of a person's screen (guest, stay, team member): large initials, the name, a muted phone/detail line. */
export function PersonHeader({ name, phone, detail, onNamePress, nameHint }: Props) {
  const { colors } = useTheme();
  const nameText = (
    <Text accessibilityRole={onNamePress ? undefined : 'header'} style={[type.heading, { color: colors.text }]}>
      {name}
    </Text>
  );
  return (
    <View testID="person-header" style={styles.row}>
      <Avatar name={name} size="lg" />
      <View style={styles.texts}>
        {onNamePress ? (
          <Pressable accessibilityRole="link" accessibilityLabel={name} accessibilityHint={nameHint} onPress={onNamePress} style={styles.link}>
            {nameText}
          </Pressable>
        ) : (
          nameText
        )}
        {phone || detail ? (
          <Text style={[type.body, { color: colors.textMuted }]}>
            {phone ? <Text>{phone}</Text> : null}
            {phone && detail ? <Text>{' · '}</Text> : null}
            {detail ? <Text>{detail}</Text> : null}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  texts: { flex: 1, gap: space.xs },
  link: { minHeight: hit.min, justifyContent: 'center', alignSelf: 'flex-start' },
});
