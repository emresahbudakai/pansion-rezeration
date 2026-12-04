import {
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

const father201: SetupAction[] = [
  { type: 'setGroupName', name: '2. Kat' },
  { type: 'setRange', start: '201', end: '211' },
  { type: 'confirmRange' },
  { type: 'chooseMostBeds', beds: 2 },
  { type: 'answerAllSame', yes: false },
  { type: 'chooseOtherBeds', beds: 5 },
  { type: 'toggleRoom', name: '211' },
  { type: 'finishPicking' },
  { type: 'answerMoreBeds', yes: false },
];

test('rangeNames 101..110 gives 10 names', () => {
  const names = rangeNames('101', '110');
  expect(names).toHaveLength(10);
  expect(names).toEqual(['101', '102', '103', '104', '105', '106', '107', '108', '109', '110']);
});

test('rangeNames rejects reversed, non-numeric and >100', () => {
  expect(rangeNames('110', '101')).toBe('invalid');
  expect(rangeNames('A', 'B')).toBe('invalid');
  expect(rangeNames('', '')).toBe('invalid');
  expect(rangeNames('1', '101')).toBe('tooLarge');
  expect(rangeNames('1', '100')).toHaveLength(100);
});

test('rangeClashesShownBeforeSend', () => {
  const names = rangeNames('101', '110');
  expect(rangeClashes(names as string[], ['105'])).toEqual(['105']);
  expect(rangeClashes(['A1'], ['a1'])).toEqual(['A1']);

  const s = run(
    [
      { type: 'loadExisting', names: ['105'] },
      { type: 'setRange', start: '101', end: '110' },
      { type: 'confirmRange' },
    ],
  );
  expect(s.step).toBe('range');
  expect(s.error).not.toBeNull();
});

test('father pension: 201..211 mostly 2, 211 has 5 beds', () => {
  const s = run(father201);
  expect(s.step).toBe('review');
  expect(toCreateGroupRequest(s)).toEqual({
    name: '2. Kat',
    rangeStart: 201,
    rangeEnd: 211,
    defaultBeds: 2,
    bedOverrides: { '211': 5 },
  });
});

test('all same gives no overrides', () => {
  const s = run([
    { type: 'setRange', start: '101', end: '110' },
    { type: 'confirmRange' },
    { type: 'chooseMostBeds', beds: 3 },
    { type: 'answerAllSame', yes: true },
  ]);
  expect(s.step).toBe('review');
  expect(toCreateGroupRequest(s).bedOverrides).toEqual({});
});

test('a room picked for one bed count cannot be picked again for another', () => {
  let s = run([
    { type: 'setRange', start: '201', end: '205' },
    { type: 'confirmRange' },
    { type: 'chooseMostBeds', beds: 2 },
    { type: 'answerAllSame', yes: false },
    { type: 'chooseOtherBeds', beds: 3 },
    { type: 'toggleRoom', name: '202' },
    { type: 'finishPicking' },
    { type: 'answerMoreBeds', yes: true },
    { type: 'chooseOtherBeds', beds: 4 },
    { type: 'toggleRoom', name: '202' },
    { type: 'toggleRoom', name: '203' },
  ]);
  expect(s.step).toBe('pickRooms');
  expect(s.overrides).toEqual({ '202': 3, '203': 4 });
  s = run([{ type: 'toggleRoom', name: '203' }], s);
  expect(s.overrides).toEqual({ '202': 3 });
});

test('picking the most common bed count again is ignored', () => {
  const s = run([
    { type: 'setRange', start: '1', end: '3' },
    { type: 'confirmRange' },
    { type: 'chooseMostBeds', beds: 2 },
    { type: 'answerAllSame', yes: false },
    { type: 'chooseOtherBeds', beds: 2 },
  ]);
  expect(s.step).toBe('otherBeds');
});

test('blank group name sends empty name', () => {
  const s = run([
    { type: 'setRange', start: '1', end: '3' },
    { type: 'confirmRange' },
    { type: 'chooseMostBeds', beds: 2 },
    { type: 'answerAllSame', yes: true },
  ]);
  expect(toCreateGroupRequest(s).name).toBe('');
});

test('offlineSaveKeepsWizardState', () => {
  const review = run(father201);
  const failed = run([{ type: 'saveFailed', message: 'Sunucuya ulaşılamadı' }], review);
  expect(failed.step).toBe('review');
  expect(failed.overrides).toEqual(review.overrides);
  expect(failed.rangeStart).toBe('201');
  expect(failed.error).toBe('Sunucuya ulaşılamadı');
});

test('addAnotherGroup resets range but keeps existingNames updated', () => {
  const saved = run([{ type: 'saved', names: rangeNames('201', '211') as string[] }], run(father201));
  expect(saved.step).toBe('next');
  const s = run([{ type: 'addAnotherGroup' }], saved);
  expect(s.step).toBe('range');
  expect(s.rangeStart).toBe('');
  expect(s.groupName).toBe('');
  expect(s.mostBeds).toBeNull();
  expect(s.overrides).toEqual({});
  expect(s.existingNames).toContain('201');
  expect(s.existingNames).toContain('211');
});

test('single room flow and finish', () => {
  let s = run([{ type: 'saved', names: ['101'] }]);
  s = run([{ type: 'addSingleRoom' }], s);
  expect(s.step).toBe('singleRoom');
  s = run([{ type: 'saved', names: ['Bahçe evi'] }], s);
  expect(s.step).toBe('next');
  expect(s.existingNames).toEqual(['101', 'Bahçe evi']);
  expect(run([{ type: 'finish' }], s).step).toBe('done');
});

test('back goes one logical step and keeps answers', () => {
  let s = run(father201);
  const steps: string[] = [];
  for (let i = 0; i < 6; i++) {
    s = run([{ type: 'back' }], s);
    steps.push(s.step);
  }
  expect(steps).toEqual(['moreBeds', 'pickRooms', 'otherBeds', 'allSame', 'mostBeds', 'range']);
  expect(s.rangeStart).toBe('201');
  expect(s.mostBeds).toBe(2);
  expect(s.overrides).toEqual({ '211': 5 });
});

test('back from review after "all same" returns to allSame', () => {
  const s = run([
    { type: 'setRange', start: '1', end: '3' },
    { type: 'confirmRange' },
    { type: 'chooseMostBeds', beds: 2 },
    { type: 'answerAllSame', yes: true },
    { type: 'back' },
  ]);
  expect(s.step).toBe('allSame');
});

test('back from moreBeds then picking again still works', () => {
  const s = run([...father201.slice(0, 8), { type: 'back' }, { type: 'toggleRoom', name: '210' }]);
  expect(s.step).toBe('pickRooms');
  expect(s.overrides).toEqual({ '211': 5, '210': 5 });
});

test('addSingleRoom from the range step; back returns to range until something is saved', () => {
  let s = run([{ type: 'addSingleRoom' }]);
  expect(s.step).toBe('singleRoom');
  s = run([{ type: 'back' }], s);
  expect(s.step).toBe('range');
  s = run([{ type: 'addSingleRoom' }, { type: 'saved', names: ['A3'] }, { type: 'addSingleRoom' }, { type: 'back' }], s);
  expect(s.step).toBe('next');
});

test('clearError clears a stale error', () => {
  const s = run([{ type: 'saveFailed', message: 'x' }, { type: 'clearError' }]);
  expect(s.error).toBeNull();
});
