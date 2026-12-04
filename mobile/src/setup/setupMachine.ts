import type { components } from '@/api/schema';

export type CreateGroupRequest = components['schemas']['CreateGroupRequest'];

export type SetupStep =
  | 'range'
  | 'mostBeds'
  | 'allSame'
  | 'otherBeds'
  | 'pickRooms'
  | 'moreBeds'
  | 'review'
  | 'next'
  | 'singleRoom'
  | 'done';

export type SetupState = {
  step: SetupStep;
  groupName: string;
  rangeStart: string;
  rangeEnd: string;
  mostBeds: number | null;
  currentOtherBeds: number | null;
  overrides: Record<string, number>;
  existingNames: string[];
  /** Steps visited before the current one (for Back). */
  history: SetupStep[];
  /** Either one of the ERR_* markers below (screen translates it) or an already translated message. */
  error: string | null;
};

export const ERR_RANGE_INVALID = 'RANGE_INVALID';
export const ERR_RANGE_TOO_LARGE = 'RANGE_TOO_LARGE';
export const ERR_RANGE_CLASH = 'RANGE_CLASH';

export const MAX_ROOMS_PER_RANGE = 100;
const MAX_DIGITS = 9; // stays inside int32

export type SetupAction =
  | { type: 'setGroupName'; name: string }
  | { type: 'setRange'; start: string; end: string }
  | { type: 'loadExisting'; names: string[] }
  | { type: 'confirmRange' }
  | { type: 'chooseMostBeds'; beds: number }
  | { type: 'answerAllSame'; yes: boolean }
  | { type: 'chooseOtherBeds'; beds: number }
  | { type: 'toggleRoom'; name: string }
  | { type: 'finishPicking' }
  | { type: 'answerMoreBeds'; yes: boolean }
  | { type: 'saved'; names: string[] }
  | { type: 'saveFailed'; message: string }
  | { type: 'addAnotherGroup' }
  | { type: 'addSingleRoom' }
  | { type: 'back' }
  | { type: 'clearError' }
  | { type: 'finish' };

export function initialSetupState(existingNames: string[] = []): SetupState {
  return {
    step: 'range',
    groupName: '',
    rangeStart: '',
    rangeEnd: '',
    mostBeds: null,
    currentOtherBeds: null,
    overrides: {},
    existingNames,
    history: [],
    error: null,
  };
}

export function rangeNames(start: string, end: string): string[] | 'invalid' | 'tooLarge' {
  const digits = new RegExp(`^\\d{1,${MAX_DIGITS}}$`);
  if (!digits.test(start) || !digits.test(end)) return 'invalid';
  const from = Number(start);
  const to = Number(end);
  if (from > to) return 'invalid';
  if (to - from + 1 > MAX_ROOMS_PER_RANGE) return 'tooLarge';
  const names: string[] = [];
  for (let n = from; n <= to; n++) names.push(String(n));
  return names;
}

export function rangeClashes(names: string[], existing: string[]): string[] {
  const taken = new Set(existing.map((n) => n.trim().toLowerCase()));
  return names.filter((n) => taken.has(n.trim().toLowerCase()));
}

export function toCreateGroupRequest(s: SetupState): CreateGroupRequest {
  const defaultBeds = s.mostBeds ?? 1;
  const bedOverrides: Record<string, number> = {};
  for (const [name, beds] of Object.entries(s.overrides)) {
    if (beds !== defaultBeds) bedOverrides[name] = beds;
  }
  return {
    name: s.groupName.trim(),
    rangeStart: Number(s.rangeStart),
    rangeEnd: Number(s.rangeEnd),
    defaultBeds,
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

const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, MAX_DIGITS);

function transition(s: SetupState, a: SetupAction): SetupState {
  switch (a.type) {
    case 'setGroupName':
      return { ...s, groupName: a.name, error: null };
    case 'setRange':
      return { ...s, rangeStart: digitsOnly(a.start), rangeEnd: digitsOnly(a.end), error: null };
    case 'loadExisting':
      return { ...s, existingNames: mergeNames(s.existingNames, a.names) };
    case 'confirmRange': {
      if (s.step !== 'range') return s;
      const names = rangeNames(s.rangeStart, s.rangeEnd);
      if (names === 'invalid') return { ...s, error: ERR_RANGE_INVALID };
      if (names === 'tooLarge') return { ...s, error: ERR_RANGE_TOO_LARGE };
      if (rangeClashes(names, s.existingNames).length > 0) return { ...s, error: ERR_RANGE_CLASH };
      return { ...s, step: 'mostBeds', error: null };
    }
    case 'chooseMostBeds':
      if (s.step !== 'mostBeds') return s;
      return { ...s, step: 'allSame', mostBeds: a.beds, overrides: {}, currentOtherBeds: null, error: null };
    case 'answerAllSame':
      if (s.step !== 'allSame') return s;
      return a.yes ? { ...s, step: 'review', error: null } : { ...s, step: 'otherBeds', error: null };
    case 'chooseOtherBeds':
      if (s.step !== 'otherBeds' || a.beds === s.mostBeds) return s;
      return { ...s, step: 'pickRooms', currentOtherBeds: a.beds, error: null };
    case 'toggleRoom': {
      if (s.step !== 'pickRooms' || s.currentOtherBeds === null) return s;
      const taken = s.overrides[a.name];
      if (taken === undefined) return { ...s, overrides: { ...s.overrides, [a.name]: s.currentOtherBeds } };
      if (taken !== s.currentOtherBeds) return s; // belongs to another bed count
      const rest = { ...s.overrides };
      delete rest[a.name];
      return { ...s, overrides: rest };
    }
    case 'finishPicking':
      return s.step === 'pickRooms' ? { ...s, step: 'moreBeds' } : s;
    case 'answerMoreBeds':
      if (s.step !== 'moreBeds') return s;
      return a.yes
        ? { ...s, step: 'otherBeds' }
        : { ...s, step: 'review' };
    case 'saved':
      return { ...s, step: 'next', existingNames: mergeNames(s.existingNames, a.names), error: null };
    case 'saveFailed':
      return { ...s, error: a.message };
    case 'addAnotherGroup':
      return initialSetupState(s.existingNames);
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
    return {
      ...s,
      step: previous,
      history: s.history.slice(0, -1),
      error: null,
      currentOtherBeds: previous === 'otherBeds' ? null : s.currentOtherBeds,
    };
  }
  const next = transition(s, a);
  if (next.step === s.step) return next;
  if (a.type === 'saved' || a.type === 'addAnotherGroup') return { ...next, history: [] };
  return { ...next, history: [...s.history, s.step] };
}
