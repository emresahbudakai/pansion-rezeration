import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { components } from '@/api/schema';
import { roomRange, type RoomLine } from '@/stays/bookingForm';
import { nightsBetween } from '@/stays/dates';
import { STAY_NIGHTS_MAX, maxGuests } from '@/stays/limits';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';
import { hit, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Card } from '@/ui/Card';
import { Checkbox } from '@/ui/Checkbox';
import { Icon } from '@/ui/Icon';
import { IconButton } from '@/ui/IconButton';
import { DateField } from '@/ui/DateField';
import { NightsPicker } from '@/ui/NightsPicker';
import { Stepper } from '@/ui/Stepper';

type Room = components['schemas']['RoomDto'];

const MIN_GUESTS = 1;

type Props = {
  room: Room;
  line: RoomLine;
  /** The card being edited; the others collapse to one summary line. */
  open: boolean;
  onOpen: () => void;
  checkIn: string;
  checkOut: string;
  onGuests: (n: number) => void;
  /** Absent: the room cannot be taken out (the booking was started from it). */
  onRemove?: () => void;
  onOwnDates: (own: RoomLine['ownDates']) => void;
  /** Offer "its dates differ": only an added room of a multi-room booking can differ from the booking dates. */
  canOwnDates: boolean;
};

/** One room of a new booking: guests, and optionally its own dates instead of the common ones. */
export function RoomCard({ room, line, open, onOpen, checkIn, checkOut, onGuests, onRemove, onOwnDates, canOwnDates }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const label = roomLabel(room.name);
  const range = roomRange(line, checkIn, checkOut);
  const nights = nightsBetween(range.checkIn, range.checkOut);
  const own = line.ownDates;

  return (
    <Card testID={`room-card-${room.id}`} style={styles.line}>
      {open ? (
        <>
          <View style={styles.head}>
            <Text style={[type.subheading, styles.title, { color: colors.text }]}>
              {t('stays.roomLine', { room: label, beds: bedsLabel(room.beds) })}
            </Text>
            {onRemove ? (
              <IconButton icon="close" accessibilityLabel={t('stays.removeRoomLabel', { room: label })} onPress={onRemove} />
            ) : null}
          </View>
          <Stepper
            value={line.guestCount}
            min={MIN_GUESTS}
            max={maxGuests(room.beds)}
            onChange={onGuests}
            label={t('stays.roomGuests', { room: label })}
            format={(n) => t('stays.guestsValue', { count: n })}
          />
          {line.guestCount > room.beds ? (
            <Text style={[type.body, { color: colors.status.attention.color }]}>
              {t('stays.overBeds', { room: label, beds: bedsLabel(room.beds), count: line.guestCount })}
            </Text>
          ) : null}
          {canOwnDates ? (
            <Checkbox
              label={t('stays.roomOwnDates')}
              checked={own !== null}
              onPress={() => onOwnDates(own ? null : { checkIn, nights: nightsBetween(checkIn, checkOut) })}
            />
          ) : null}
          {own ? (
            <View accessibilityLabel={t('stays.roomDates', { room: label })} style={styles.own}>
              <DateField
                label={t('stays.roomCheckIn', { room: label })}
                value={own.checkIn}
                onChange={(day) => onOwnDates({ ...own, checkIn: day })}
              />
              <NightsPicker
                checkIn={own.checkIn}
                nights={own.nights}
                onChange={(n) => onOwnDates({ ...own, nights: n })}
                max={STAY_NIGHTS_MAX}
              />
            </View>
          ) : null}
        </>
      ) : (
        <Pressable accessibilityRole="button" onPress={onOpen} style={styles.summary}>
          <Text style={[type.body, styles.title, { color: colors.text }]}>
            {t('stays.roomSummary', {
              room: label,
              guests: t('stays.guestsValue', { count: line.guestCount }),
              nights: t('stays.nights', { count: nights }),
            })}
          </Text>
          <Icon name="chevronRight" />
        </Pressable>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  line: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  title: { flexShrink: 1 },
  summary: { minHeight: hit.min, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  own: { gap: space.md },
});
