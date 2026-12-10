import type { components } from '@/api/schema';

import { canCheckIn } from './checkInTargets';
import { stayKind } from './visual';

type Status = components['schemas']['StayDto']['status'];
export type CancelReason = components['schemas']['CancelRequest']['reason'];

export type Action =
  | 'checkIn'
  | 'payment'
  | 'extend'
  | 'edit'
  | 'undoCheckIn'
  | 'confirmOption'
  | 'extendOption'
  | 'releaseOption'
  | 'noShow'
  | 'cancel'
  | 'share';

/** The buttons the stay detail offers, in display order (spec 5.6). A viewer only shares. */
export function stayActions(
  stay: { status: Status; checkIn: string; optionExpiresAt?: string | null },
  ctx: { today: string; now: Date; canEdit: boolean },
): Action[] {
  if (!ctx.canEdit) return ['share'];
  const live = stay.status !== 'CANCELLED';
  const open = live && stay.status !== 'CHECKED_OUT';
  const actions: Action[] = [];
  if (canCheckIn(stay.status, stay.checkIn, ctx.today)) actions.push('checkIn');
  if (live) actions.push('payment');
  if (open) actions.push('extend', 'edit');
  if (stay.status === 'CHECKED_IN') actions.push('undoCheckIn');
  if (stay.status === 'OPTION') actions.push('confirmOption', 'extendOption', 'releaseOption');
  if (stayKind(stay, ctx.today, ctx.now) === 'overdue') actions.push('noShow');
  if (live) actions.push('cancel');
  actions.push('share');
  return actions;
}

/**
 * Whether "Bütün rezervasyon" can be offered: there is another live room, and the backend accepts the reason for
 * every one of them (NO_SHOW only for CONFIRMED, OPTION_RELEASED only for OPTION; else 409 INVALID_TRANSITION).
 */
export function bookingScopeFits(reason: CancelReason, siblings: { status: Status }[]): boolean {
  const live = siblings.filter((s) => s.status !== 'CANCELLED');
  if (live.length === 0) return false;
  if (reason === 'NO_SHOW') return live.every((s) => s.status === 'CONFIRMED');
  if (reason === 'OPTION_RELEASED') return live.every((s) => s.status === 'OPTION');
  return true;
}
