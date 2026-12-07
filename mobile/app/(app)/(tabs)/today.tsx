import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api } from "@/api/client";
import type { components } from "@/api/schema";
import { errorMessage, unwrap } from "@/api/errors";
import { useCan, useSession } from "@/session/SessionProvider";
import { CheckInSheet } from "@/stays/CheckInSheet";
import { checkInTargets } from "@/stays/checkInTargets";
import { todayKey } from "@/stays/keys";
import { useRefreshOnFocus } from "@/stays/useRefreshOnFocus";
import { useStayMutation } from "@/stays/useStayMutation";
import { stayKind } from "@/stays/visual";
import { useTheme } from "@/theme/useTheme";
import { Button } from "@/ui/Button";
import { ErrorText } from "@/ui/ErrorText";
import { ListRow } from "@/ui/ListRow";
import { StatusBadge } from "@/ui/StatusBadge";
import { roomLabel } from "@/stays/roomLabel";

type Item = components["schemas"]["TodayItem"];
type Section = "arrivals" | "departures";

const isSection = (value: string | undefined): value is Section =>
  value === "arrivals" || value === "departures";

// `section` (arrivals | departures) comes from notification taps: it picks the segment that is shown.
export default function Today() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { edit: canEdit } = useCan();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? "";
  const { section } = useLocalSearchParams<{ section?: string }>();

  const today = useQuery({
    queryKey: todayKey(pensionId),
    queryFn: async () =>
      unwrap(
        await api.GET("/api/pensions/{pid}/today", {
          params: { path: { pid: pensionId } },
        }),
      ),
    enabled: pensionId !== "",
  });
  // Several people share the pension: coming back to the tab shows fresh data.
  useRefreshOnFocus(today.refetch);

  const mutation = useStayMutation((run: () => Promise<unknown>) => run(), {
    pensionId,
  });
  const path = (stayId: string) => ({ pid: pensionId, sid: stayId });
  const checkInStays = (stayIds: string[]) =>
    mutation.mutate(async () =>
      unwrap(
        await api.POST("/api/pensions/{pid}/stays/check-in", {
          params: { path: { pid: pensionId } },
          body: { stayIds },
        }),
      ),
    );
  const paymentReceived = (item: Item) =>
    mutation.mutate(async () =>
      unwrap(
        await api.POST("/api/pensions/{pid}/stays/{sid}/payment", {
          params: { path: path(item.stayId) },
          body: { received: true },
        }),
      ),
    );

  // The shown segment survives refetches; a (new) section param forces it, also on an already mounted tab.
  const [segment, setSegment] = useState<Section>(
    isSection(section) ? section : "arrivals",
  );
  const [seenSection, setSeenSection] = useState(section);
  if (section !== seenSection) {
    setSeenSection(section);
    if (isSection(section)) setSegment(section);
  }
  // Geldi on a row: the shown rooms of the same booking that can arrive; several open the picker.
  const [pick, setPick] = useState<
    { stayId: string; roomName: string }[] | null
  >(null);

  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await today.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const data = today.data;
  const attention = data
    ? [...data.attention.overdueArrivals, ...data.attention.expiredOptions]
    : [];
  // Unpaid first (they are the ones to collect from); the order within each group is kept.
  const departures = data
    ? [...data.departuresTomorrow].sort(
        (a, b) => Number(a.paymentReceived) - Number(b.paymentReceived),
      )
    : [];
  // After a write the rows stay locked until the refetch brings the changed ones.
  const busy = mutation.isPending || today.isFetching;

  const arrivalsShown = data
    ? [...data.attention.overdueArrivals, ...data.arrivals]
    : [];
  const checkIn = (item: Item, shown: Item[]) => {
    const targets = checkInTargets(
      shown.filter((i) => i.bookingId === item.bookingId),
      data?.date ?? "",
    );
    if (targets.length > 1) setPick(targets);
    else checkInStays([item.stayId]);
  };

  const row = (
    item: Item,
    buttons: { title: string; onPress: () => void }[] = [],
    showUnpaid = false,
    note?: string,
  ) => {
    const people = t("stays.guestsValue", { count: item.guestCount });
    const nights = t("stays.nights", { count: item.nights });
    const kind = stayKind(item, data?.date ?? "", new Date());
    return (
      <ListRow
        key={item.stayId}
        title={t("today.rowTitle", {
          room: roomLabel(item.roomName),
          guest: item.guestName,
        })}
        subtitle={t("today.rowSubtitle", { people, nights })}
        onPress={() => router.push(`/stays/${item.stayId}`)}
        right={
          <View style={styles.right}>
            {kind !== "confirmed" ? <StatusBadge kind={kind} /> : null}
            {showUnpaid && !item.paymentReceived ? (
              <Text
                accessibilityLabel={t("today.unpaid")}
                style={[styles.unpaid, { color: colors.status.unpaid.color }]}
              >
                {colors.status.unpaid.icon}
              </Text>
            ) : null}
            {note ? (
              <Text
                style={[styles.note, { color: colors.status.attention.color }]}
              >
                {note}
              </Text>
            ) : null}
            {canEdit
              ? buttons.map((button) => (
                  <Button
                    key={button.title}
                    title={button.title}
                    accessibilityLabel={t("today.buttonLabel", {
                      action: button.title,
                      room: roomLabel(item.roomName),
                      guest: item.guestName,
                    })}
                    disabled={busy}
                    onPress={button.onPress}
                  />
                ))
              : null}
          </View>
        }
      />
    );
  };

  let body: ReactNode;
  if (!data) {
    body = today.error ? (
      <>
        <ErrorText message={errorMessage(today.error, t)} />
        <Button
          title={t("common.retry")}
          variant="secondary"
          onPress={() => void today.refetch()}
        />
      </>
    ) : (
      <Text style={{ color: colors.text }}>{t("common.loading")}</Text>
    );
  } else {
    body = (
      <>
        {today.isRefetchError ? (
          <ErrorText message={errorMessage(today.error, t)} />
        ) : null}
        {mutation.error ? (
          <ErrorText message={errorMessage(mutation.error, t)} />
        ) : null}
        {segment === "arrivals" ? (
          <>
            {attention.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.attentionHeading}>
                  <Text
                    importantForAccessibility="no"
                    style={[
                      styles.heading,
                      { color: colors.status.attention.color },
                    ]}
                  >
                    {colors.status.attention.icon}
                  </Text>
                  <Text
                    accessibilityRole="header"
                    style={[
                      styles.heading,
                      { color: colors.status.attention.color },
                    ]}
                  >
                    {t("today.attention")}
                  </Text>
                </View>
                {data.attention.overdueArrivals.map((item) =>
                  row(item, [
                    {
                      title: t("today.checkIn"),
                      onPress: () => checkIn(item, arrivalsShown),
                    },
                  ]),
                )}
                {data.attention.expiredOptions.map((item) => row(item))}
              </View>
            ) : null}

            <View testID="today-section-arrivals" style={styles.section}>
              <Text
                accessibilityRole="header"
                style={[styles.heading, { color: colors.text }]}
              >
                {t("today.arrivals")}
              </Text>
              {data.arrivals.length === 0 ? (
                <Text style={{ color: colors.textMuted }}>
                  {t("today.noArrivals")}
                </Text>
              ) : (
                data.arrivals.map((item) =>
                  row(
                    item,
                    item.status === "CONFIRMED"
                      ? [
                          {
                            title: t("today.checkIn"),
                            onPress: () => checkIn(item, arrivalsShown),
                          },
                        ]
                      : [],
                  ),
                )
              )}
            </View>
          </>
        ) : (
          <View testID="today-section-departures" style={styles.section}>
            <Text
              accessibilityRole="header"
              style={[styles.heading, { color: colors.text }]}
            >
              {t("today.departures")}
            </Text>
            {departures.length === 0 ? (
              <Text style={{ color: colors.textMuted }}>
                {t("today.noDepartures")}
              </Text>
            ) : (
              departures.map((item) => {
                const unmarked =
                  item.status === "CONFIRMED" || item.status === "OPTION";
                const buttons = [
                  ...(unmarked
                    ? [
                        {
                          title: t("today.checkIn"),
                          onPress: () => checkIn(item, departures),
                        },
                      ]
                    : []),
                  ...(item.paymentReceived
                    ? []
                    : [
                        {
                          title: t("today.paymentReceived"),
                          onPress: () => paymentReceived(item),
                        },
                      ]),
                ];
                return row(
                  item,
                  buttons,
                  true,
                  unmarked ? t("today.notCheckedIn") : undefined,
                );
              })
            )}
          </View>
        )}
      </>
    );
  }

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={[styles.root, { backgroundColor: colors.background }]}
    >
      <View style={styles.tabs}>
        {(["arrivals", "departures"] as const).map((key) => {
          const selected = segment === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setSegment(key)}
              style={[
                styles.tab,
                {
                  backgroundColor: selected ? colors.primary : colors.surface,
                  borderColor: colors.primary,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: selected ? colors.onPrimary : colors.text },
                ]}
              >
                {t(
                  key === "arrivals"
                    ? "today.segmentArrivals"
                    : "today.segmentDepartures",
                )}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <ScrollView
        testID="today-scroll"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
          />
        }
      >
        {body}
      </ScrollView>
      <CheckInSheet
        visible={pick !== null}
        targets={pick ?? []}
        initiallyChecked={(pick ?? []).map((r) => r.stayId)}
        onConfirm={(stayIds) => {
          setPick(null);
          checkInStays(stayIds);
        }}
        onClose={() => setPick(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 32 },
  section: { gap: 8 },
  attentionHeading: { flexDirection: "row", alignItems: "center", gap: 6 },
  heading: { fontSize: 18, fontWeight: "700" },
  right: { alignItems: "flex-end", gap: 6 },
  note: { fontSize: 13, fontWeight: "600" },
  tabs: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 16 },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 8,
  },
  tabText: { fontSize: 16, fontWeight: "600" },
  unpaid: { fontSize: 20, fontWeight: "700" },
});
