import type { components } from '@/api/schema';

import { BEDS_MAX } from '@/stays/limits';

import { groupNameTaken, normalizeGroupName } from './groupNames';

export type CreateGroupRequest = components['schemas']['CreateGroupRequest'];

export type SetupStep = 'group' | 'range' | 'beds' | 'next' | 'singleRoom' | 'done';

export type SetupState = {
  step: SetupStep;
  /** The chosen (already normalized) group name. */
  groupName: string;
  /** "Diğer" is open on the group step, with the name typed so far. */
  otherOpen: boolean;
  otherName: string;
  /** First room number as typed. */
  firstNumber: string;
  roomCount: number;
  /** Bed counts the user changed; every other room has DEFAULT_BEDS. */
  beds: Record<string, number>;
  existingNames: string[];
  existingGroups: string[];
  /** Steps visited before the current one (for Back). */
  history: SetupStep[];
  /** Either one of the ERR_* markers below (screen translates it) or an already translated message. */
  error: string | null;
};

export const ERR_RANGE_INVALID = 'RANGE_INVALID';
export const ERR_RANGE_CLASH = 'RANGE_CLASH';
export const ERR_GROUP_TAKEN = 'GROUP_TAKEN';

export const MAX_ROOMS_PER_RANGE = 100;
export const DEFAULT_ROOM_COUNT = 10;
export const DEFAULT_BEDS = 2;
/** Digits without a leading zero, at most 9 of them (stays inside int32 with up to 100 rooms). */
const FIRST_NUMBER = /^(0|[1-9]\d{0,8})$/;

export type SetupAction =
  | { type: 'loadExisting'; names: string[]; groups: string[] }
  | { type: 'choosePreset'; name: string }
  | { type: 'chooseOther' }
  | { type: 'setOtherName'; name: string }
  | { type: 'confirmOther' }
  | { type: 'setFirstNumber'; value: string }
  | { type: 'setRoomCount'; count: number }
  | { type: 'confirmRange' }
  | { type: 'setBeds'; name: string; beds: number }
  | { type: 'saved'; names: string[]; group?: string }
  | { type: 'saveFailed'; message: string }
  | { type: 'addAnotherGroup' }
  | { type: 'addSingleRoom' }
  | { type: 'back' }
  | { type: 'clearError' }
  | { type: 'finish' };

export function initialSetupState(existingNames: string[] = [], existingGroups: string[] = []): SetupState {
  return {
    step: 'group',
    groupName: '',
    otherOpen: false,
    otherName: '',
    firstNumber: '',
    roomCount: DEFAULT_ROOM_COUNT,
    beds: {},
    existingNames,
    existingGroups,
    history: [],
    error: null,
  };
}

/** Room names `first`, `first + 1`, … (`count` of them), or 'invalid'. */
export function rangeNames(first: string, count: number): string[] | 'invalid' {
  if (!FIRST_NUMBER.test(first) || !Number.isInteger(count) || count < 1 || count > MAX_ROOMS_PER_RANGE) {
    return 'invalid';
  }
  const from = Number(first);
  return Array.from({ length: count }, (_, i) => String(from + i));
}

export function rangeClashes(names: string[], existing: string[]): string[] {
  const taken = new Set(existing.map((n) => n.trim().toLowerCase()));
  return names.filter((n) => taken.has(n.trim().toLowerCase()));
}

export function bedsOf(s: SetupState, name: string): number {
  return s.beds[name] ?? DEFAULT_BEDS;
}

export function toCreateGroupRequest(s: SetupState): CreateGroupRequest {
  const names = rangeNames(s.firstNumber, s.roomCount);
  const list = names === 'invalid' ? [] : names;
  const bedOverrides: Record<string, number> = {};
  for (const name of list) {
    if (bedsOf(s, name) !== DEFAULT_BEDS) bedOverrides[name] = bedsOf(s, name);
  }
  return {
    name: s.groupName,
    rangeStart: Number(s.firstNumber),
    rangeEnd: Number(s.firstNumber) + s.roomCount - 1,
    defaultBeds: DEFAULT_BEDS,
    bedOverrides,
  };
}

function mergeNames(existing: string[], added: string[]): string[] {
  const seen = new Set(existing.map((n) => n.toLowerCase()));
  const merged = [...existing];
  for (const n of added) {
    if (!seen.has(n.toLowerCase())) {
      seen.add(n.toLowerCase());
      merged.push(n);
    }
  }
  return merged;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

function chooseGroup(s: SetupState, name: string): SetupState {
  if (name === '') return s;
  if (groupNameTaken(name, s.existingGroups)) return { ...s, error: ERR_GROUP_TAKEN };
  return { ...s, step: 'range', groupName: name, error: null };
}

function transition(s: SetupState, a: SetupAction): SetupState {
  switch (a.type) {
    case 'loadExisting':
      return {
        ...s,
        existingNames: mergeNames(s.existingNames, a.names),
        existingGroups: mergeNames(s.existingGroups, a.groups),
      };
    case 'choosePreset':
      if (s.step !== 'group') return s;
      return chooseGroup({ ...s, otherOpen: false }, a.name);
    case 'chooseOther':
      return s.step === 'group' ? { ...s, otherOpen: true, error: null } : s;
    case 'setOtherName':
      return { ...s, otherName: a.name, error: null };
    case 'confirmOther':
      if (s.step !== 'group' || !s.otherOpen) return s;
      return chooseGroup(s, normalizeGroupName(s.otherName));
    case 'setFirstNumber':
      return { ...s, firstNumber: a.value.trim(), error: null };
    case 'setRoomCount':
      return { ...s, roomCount: clamp(a.count, 1, MAX_ROOMS_PER_RANGE), error: null };
    case 'confirmRange': {
      if (s.step !== 'range') return s;
      const names = rangeNames(s.firstNumber, s.roomCount);
      if (names === 'invalid') return { ...s, error: ERR_RANGE_INVALID };
      if (rangeClashes(names, s.existingNames).length > 0) return { ...s, error: ERR_RANGE_CLASH };
      return { ...s, step: 'beds', error: null };
    }
    case 'setBeds':
      if (s.step !== 'beds') return s;
      return { ...s, beds: { ...s.beds, [a.name]: clamp(a.beds, 1, BEDS_MAX) }, error: null };
    case 'saved':
      return {
        ...s,
        step: 'next',
        existingNames: mergeNames(s.existingNames, a.names),
        existingGroups: a.group ? mergeNames(s.existingGroups, [a.group]) : s.existingGroups,
        error: null,
      };
    case 'saveFailed':
      return { ...s, error: a.message };
    case 'addAnotherGroup':
      return initialSetupState(s.existingNames, s.existingGroups);
    case 'addSingleRoom':
      return { ...s, step: 'singleRoom', error: null };
    case 'clearError':
      return s.error === null ? s : { ...s, error: null };
    case 'back':
      return s; // handled by setupReducer (needs the step history)
    case 'finish':
      return { ...s, step: 'done' };
  }
}

/** Steps are remembered so Back goes exactly one step back and keeps the answers already given. */
export function setupReducer(s: SetupState, a: SetupAction): SetupState {
  if (a.type === 'back') {
    const previous = s.history[s.history.length - 1];
    if (previous === undefined) return s;
    return { ...s, step: previous, history: s.history.slice(0, -1), error: null };
  }
  const next = transition(s, a);
  if (next.step === s.step) return next;
  if (a.type === 'saved' || a.type === 'addAnotherGroup') return { ...next, history: [] };
  return { ...next, history: [...s.history, s.step] };
}
