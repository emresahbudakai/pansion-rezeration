import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { api } from "@/api/client";
import type { components } from "@/api/schema";
import { unwrap } from "@/api/errors";
import { roomRange, type RoomLine } from "@/stays/bookingForm";
import { nightsBetween } from "@/stays/dates";
import { STAY_NIGHTS_MAX, maxGuests } from "@/stays/limits";
import { bedsLabel, roomLabel } from "@/stays/roomLabel";
import { useTheme } from "@/theme/useTheme";
import { Button } from "@/ui/Button";
import { ConflictNotice } from "@/ui/ConflictNotice";
import { DateField } from "@/ui/DateField";
import { NightsPicker } from "@/ui/NightsPicker";
import { Stepper } from "@/ui/Stepper";

type Room = components["schemas"]["RoomDto"];

const MIN_GUESTS = 1;

type Props = {
  pensionId: string;
  room: Room;
  line: RoomLine;
  /** The card being edited; the others collapse to one summary line. */
  open: boolean;
  onOpen: () => void;
  checkIn: string;
  checkOut: string;
  onGuests: (n: number) => void;
  onRemove: () => void;
  onOwnDates: (own: RoomLine["ownDates"]) => void;
  /** Offer "its dates differ": only an added room of a multi-room booking can differ from the booking dates. */
  canOwnDates: boolean;
  /** Conflict lines for this room from the last refused save. */
  notice: string[];
};

/** One room of a new booking: guests, and optionally its own dates instead of the common ones. */
export function RoomCard({
  pensionId,
  room,
  line,
  open,
  onOpen,
  checkIn,
  checkOut,
  onGuests,
  onRemove,
  onOwnDates,
  canOwnDates,
  notice,
}: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const label = roomLabel(room.name);
  const range = roomRange(line, checkIn, checkOut);
  const nights = nightsBetween(range.checkIn, range.checkOut);
  const own = line.ownDates;

  // Rooms on the common dates get the screen's busy hint; a room with its own dates checks them here.
  const availability = useQuery({
    queryKey: ["availability", pensionId, range.checkIn, range.checkOut, 1],
    queryFn: async () =>
      unwrap(
        await api.GET("/api/pensions/{pid}/availability", {
          params: {
            path: { pid: pensionId },
            query: {
              checkIn: range.checkIn,
              checkOut: range.checkOut,
              guests: 1,
            },
          },
        }),
      ),
    enabled: own !== null,
  });
  const busy =
    own !== null &&
    availability.data !== undefined &&
    !availability.data.rooms.some((r) => r.roomId === room.id);

  return (
    <View
      testID={`room-card-${room.id}`}
      style={[
        styles.line,
        { borderColor: colors.border, backgroundColor: colors.surface },
      ]}
    >
      {open ? (
        <>
          <Text style={[styles.lineTitle, { color: colors.text }]}>
            {t("stays.roomLine", { room: label, beds: bedsLabel(room.beds) })}
          </Text>
          <View style={styles.stepper}>
            <Stepper
              value={line.guestCount}
              min={MIN_GUESTS}
              max={maxGuests(room.beds)}
              onChange={onGuests}
              label={t("stays.roomGuests", { room: label })}
              format={(n) => t("stays.guestsValue", { count: n })}
            />
            <Button
              title={t("stays.removeRoom")}
              variant="secondary"
              accessibilityLabel={t("stays.removeRoomLabel", { room: label })}
              onPress={onRemove}
            />
          </View>
          {line.guestCount > room.beds ? (
            <Text style={{ color: colors.status.attention.color }}>
              {t("stays.overBeds", {
                room: label,
                beds: bedsLabel(room.beds),
                count: line.guestCount,
              })}
            </Text>
          ) : null}
          {canOwnDates ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={t("stays.roomOwnDates")}
              accessibilityState={{ checked: own !== null }}
              onPress={() =>
                onOwnDates(
                  own
                    ? null
                    : { checkIn, nights: nightsBetween(checkIn, checkOut) },
                )
              }
              style={styles.checkRow}
            >
              <View
                style={[
                  styles.box,
                  {
                    borderColor: colors.primary,
                    backgroundColor: own ? colors.primary : colors.surface,
                  },
                ]}
              />
              <Text style={{ color: colors.text }}>
                {t("stays.roomOwnDates")}
              </Text>
            </Pressable>
          ) : null}
          {own ? (
            <View
              accessibilityLabel={t("stays.roomDates", { room: label })}
              style={styles.own}
            >
              <DateField
                label={t("stays.roomCheckIn", { room: label })}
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
          {busy ? (
            <Text style={{ color: colors.status.attention.color }}>
              {t("stays.roomBusy", { rooms: label })}
            </Text>
          ) : null}
        </>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={onOpen}
          style={styles.summary}
        >
          <Text style={[styles.lineTitle, { color: colors.text }]}>
            {t("stays.roomSummary", {
              room: label,
              guests: t("stays.guestsValue", { count: line.guestCount }),
              nights: t("stays.nights", { count: nights }),
            })}
          </Text>
        </Pressable>
      )}
      {notice.length > 0 ? <ConflictNotice lines={notice} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 8 },
  lineTitle: { fontSize: 16, fontWeight: "600" },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  summary: { minHeight: 44, justifyContent: "center" },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
  },
  box: { width: 24, height: 24, borderWidth: 2, borderRadius: 4 },
  own: { gap: 12 },
});
