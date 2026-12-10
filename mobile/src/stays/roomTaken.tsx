import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '@/api/client';
import { unwrap, type Problem } from '@/api/errors';
import type { components } from '@/api/schema';
import { useConfirm } from '@/ui/Dialog';
import { Tile } from '@/ui/Tile';

import { bedsLabel, roomLabel } from './roomLabel';

type Room = components['schemas']['RoomDto'];
type Availability = components['schemas']['AvailabilityResponse'];

/** Query of the rooms free over a range, whatever their size. */
export const roomsFreeQuery = (pensionId: string, range: { checkIn: string; checkOut: string }) => ({
  queryKey: ['availability', pensionId, range.checkIn, range.checkOut, 1],
  queryFn: async () =>
    unwrap(
      await api.GET('/api/pensions/{pid}/availability', {
        params: { path: { pid: pensionId }, query: { ...range, guests: 1 } },
      }),
    ),
});

/** Taken by a real booking on those dates. A room held only by an option can be picked: saving asks about it. */
export const isTaken = (a: Availability | undefined, roomId: string): boolean =>
  // `optionRoomIds` is missing on a backend older than this app.
  a !== undefined && !a.rooms.some((r) => r.roomId === roomId) && !(a.optionRoomIds ?? []).includes(roomId);

/** The rooms a STAY_CONFLICT names as really taken (not just held by an option); empty when it names none. */
export function refusedRooms(problem: Problem | undefined): string {
  const names = (problem?.conflicts ?? []).filter((c) => c.status !== 'OPTION').map((c) => roomLabel(c.roomName));
  return [...new Set(names)].join(', ');
}

/** The one window for a taken room, with only "Tamam"; resolves when it is closed. `rooms` empty: no room is named. */
export function useRoomTaken(): (rooms: string, hint: string) => Promise<void> {
  const confirm = useConfirm();
  const { t } = useTranslation();
  return useCallback(
    async (rooms, hint) => {
      await confirm({
        title: rooms === '' ? t('errors.STAY_CONFLICT') : t('stays.roomTaken', { rooms }),
        message: hint,
        confirmLabel: t('common.ok'),
      });
    },
    [confirm, t],
  );
}

type Props = {
  room: Room;
  /** Undefined until the answer arrives, or when it says nothing about this room: shown as free. */
  availability: Availability | undefined;
  /** Given: the box is one option of a pick-one group. */
  selected?: boolean;
  onPress: () => void;
};

/** A room to pick: dimmed and locked with "Dolu" when taken, "Opsiyonlu" when held by an option. */
export function RoomPickTile({ room, availability, selected, onPress }: Props) {
  const { t } = useTranslation();
  const taken = isTaken(availability, room.id);
  const held = availability?.optionRoomIds?.includes(room.id) ?? false;
  const state = taken ? t('stays.roomStateTaken') : held ? t('stays.roomStateOption') : null;
  const label = t('stays.addRoomOption', { room: roomLabel(room.name), beds: bedsLabel(room.beds) });
  return (
    <Tile
      title={roomLabel(room.name)}
      subtitle={state ?? bedsLabel(room.beds)}
      accessibilityLabel={state ? `${label}, ${state}` : label}
      role={selected === undefined ? undefined : 'radio'}
      selected={selected}
      disabled={taken}
      onPress={onPress}
    />
  );
}
