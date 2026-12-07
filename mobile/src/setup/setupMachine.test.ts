import {
  DEFAULT_ROOM_COUNT,
  ERR_GROUP_TAKEN,
  ERR_RANGE_CLASH,
  ERR_RANGE_INVALID,
  initialSetupState,
  rangeClashes,
  rangeNames,
  setupReducer,
  toCreateGroupRequest,
  type SetupAction,
  type SetupState,
} from './setupMachine';

function run(actions: SetupAction[], from: SetupState = initialSetupState()): SetupState {
  return actions.reduce(setupReducer, from);
}

const firstFloor: SetupAction[] = [
  { type: 'choosePreset', name: '1. Kat' },
  { type: 'setFirstNumber', value: '101' },
  { type: 'confirmRange' },
];

test('starts on the group step with 10 rooms', () => {
  const s = initialSetupState();
  expect(s.step).toBe('group');
  expect(s.roomCount).toBe(DEFAULT_ROOM_COUNT);
  expect(DEFAULT_ROOM_COUNT).toBe(10);
});

test('choosing a preset goes to the range step', () => {
  const s = run([{ type: 'choosePreset', name: '2. Kat' }]);
  expect(s.step).toBe('range');
  expect(s.groupName).toBe('2. Kat');
});

test('rangeNames: first 101, count 10 gives 101..110', () => {
  expect(rangeNames('101', 10)).toEqual(['101', '102', '103', '104', '105', '106', '107', '108', '109', '110']);
  expect(rangeNames('0', 2)).toEqual(['0', '1']);
});

test('rangeNames rejects leading zeros, non-digits, empty and counts outside 1..100', () => {
  expect(rangeNames('0101', 10)).toBe('invalid');
  expect(rangeNames('A1', 10)).toBe('invalid');
  expect(rangeNames('', 10)).toBe('invalid');
  expect(rangeNames('1', 0)).toBe('invalid');
  expect(rangeNames('1', 101)).toBe('invalid');
  expect(rangeNames('1', 100)).toHaveLength(100);
});

test('an invalid first number keeps the range step with ERR_RANGE_INVALID', () => {
  const s = run([
    { type: 'choosePreset', name: '1. Kat' },
    { type: 'setFirstNumber', value: '01' },
    { type: 'confirmRange' },
  ]);
  expect(s.step).toBe('range');
  expect(s.error).toBe(ERR_RANGE_INVALID);
});

test('an existing room 105 clashes with 101..110', () => {
  expect(rangeClashes(rangeNames('101', 10) as string[], ['105'])).toEqual(['105']);
  expect(rangeClashes(['A1'], ['a1'])).toEqual(['A1']);
  const s = run([{ type: 'loadExisting', names: ['105'], groups: [] }, ...firstFloor]);
  expect(s.step).toBe('range');
  expect(s.error).toBe(ERR_RANGE_CLASH);
});

test('beds default to 2; only rooms that differ become overrides', () => {
  let s = run(firstFloor);
  expect(s.step).toBe('beds');
  s = run([{ type: 'setBeds', name: '103', beds: 3 }], s);
  expect(toCreateGroupRequest(s)).toEqual({
    name: '1. Kat',
    rangeStart: 101,
    rangeEnd: 110,
    defaultBeds: 2,
    bedOverrides: { '103': 3 },
  });
  s = run([{ type: 'setBeds', name: '103', beds: 2 }], s);
  expect(toCreateGroupRequest(s).bedOverrides).toEqual({});
});

test('bed counts stay inside 1..50', () => {
  const s = run([...firstFloor, { type: 'setBeds', name: '101', beds: 0 }, { type: 'setBeds', name: '102', beds: 51 }]);
  expect(s.beds).toEqual({ '101': 1, '102': 50 });
});

test('a shorter range drops overrides of rooms that are no longer in it', () => {
  const s = run([
    ...firstFloor,
    { type: 'setBeds', name: '110', beds: 4 },
    { type: 'back' },
    { type: 'setRoomCount', count: 5 },
    { type: 'confirmRange' },
  ]);
  expect(toCreateGroupRequest(s)).toMatchObject({ rangeEnd: 105, bedOverrides: {} });
});

test('Diğer: the typed name is normalized', () => {
  const s = run([
    { type: 'chooseOther' },
    { type: 'setOtherName', name: '  bahçe   evi ' },
    { type: 'confirmOther' },
  ]);
  expect(s.step).toBe('range');
  expect(s.groupName).toBe('Bahçe Evi');
});

test('Diğer: "2.kat" while a group "2. Kat" exists is an error', () => {
  const s = run([
    { type: 'loadExisting', names: [], groups: ['2. Kat'] },
    { type: 'chooseOther' },
    { type: 'setOtherName', name: '2.kat' },
    { type: 'confirmOther' },
  ]);
  expect(s.step).toBe('group');
  expect(s.error).toBe(ERR_GROUP_TAKEN);
});

test('Diğer with an empty name does not continue', () => {
  const s = run([{ type: 'chooseOther' }, { type: 'setOtherName', name: '   ' }, { type: 'confirmOther' }]);
  expect(s.step).toBe('group');
});

test('back walks the steps and keeps the answers', () => {
  let s = run([...firstFloor, { type: 'setBeds', name: '103', beds: 3 }]);
  s = run([{ type: 'back' }], s);
  expect(s.step).toBe('range');
  expect(s.firstNumber).toBe('101');
  s = run([{ type: 'back' }], s);
  expect(s.step).toBe('group');
  expect(s.groupName).toBe('1. Kat');
  expect(run([{ type: 'back' }], s).step).toBe('group');
  s = run([{ type: 'choosePreset', name: '1. Kat' }, { type: 'confirmRange' }], s);
  expect(s.step).toBe('beds');
  expect(s.beds).toEqual({ '103': 3 });
});

test('a failed save keeps the beds step and its answers', () => {
  const beds = run([...firstFloor, { type: 'setBeds', name: '103', beds: 3 }]);
  const failed = run([{ type: 'saveFailed', message: 'Sunucuya ulaşılamadı' }], beds);
  expect(failed.step).toBe('beds');
  expect(failed.beds).toEqual({ '103': 3 });
  expect(failed.error).toBe('Sunucuya ulaşılamadı');
});

test('after saving, another floor starts fresh and knows the new rooms and group', () => {
  const saved = run([{ type: 'saved', names: rangeNames('101', 10) as string[], group: '1. Kat' }], run(firstFloor));
  expect(saved.step).toBe('next');
  const s = run([{ type: 'addAnotherGroup' }], saved);
  expect(s.step).toBe('group');
  expect(s.groupName).toBe('');
  expect(s.firstNumber).toBe('');
  expect(s.beds).toEqual({});
  expect(s.existingNames).toContain('110');
  expect(s.existingGroups).toEqual(['1. Kat']);
  expect(s.history).toEqual([]);
  expect(run([{ type: 'choosePreset', name: '1. Kat' }], s).error).toBe(ERR_GROUP_TAKEN);
});

test('single room flow and finish', () => {
  let s = run([{ type: 'addSingleRoom' }]);
  expect(s.step).toBe('singleRoom');
  expect(run([{ type: 'back' }], s).step).toBe('group');
  s = run([{ type: 'saved', names: ['Bahçe evi'] }], s);
  expect(s.step).toBe('next');
  expect(s.existingNames).toEqual(['Bahçe evi']);
  s = run([{ type: 'addSingleRoom' }, { type: 'back' }], s);
  expect(s.step).toBe('next');
  expect(run([{ type: 'finish' }], s).step).toBe('done');
});

test('clearError clears a stale error', () => {
  const s = run([{ type: 'saveFailed', message: 'x' }, { type: 'clearError' }]);
  expect(s.error).toBeNull();
});
