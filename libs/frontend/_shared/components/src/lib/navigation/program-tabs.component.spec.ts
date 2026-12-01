import { PROGRAM_TABS_STORAGE_KEY, readProgramTabsExpanded } from './program-tabs.component';

describe('program tabs memory', () => {
  afterEach(() => localStorage.clear());

  it('starts expanded', () => {
    expect(readProgramTabsExpanded()).toBe(true);
  });

  it('stays collapsed after someone collapses it', () => {
    localStorage.setItem(PROGRAM_TABS_STORAGE_KEY, 'true');
    expect(readProgramTabsExpanded()).toBe(false);
  });
});
