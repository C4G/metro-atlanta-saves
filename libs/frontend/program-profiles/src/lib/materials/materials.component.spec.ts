import { ProgramMaterialView } from '@mas/models';
import { groupMaterials, matchesFilter } from '@mas/frontend-shared-data-access';

const material = (id: string, overrides: Partial<ProgramMaterialView> = {}): ProgramMaterialView => ({
  id,
  programId: 'program-1',
  title: id,
  description: null,
  kind: 'document',
  month: null,
  sessionId: null,
  url: null,
  fileName: 'file.pdf',
  fileType: 'application/pdf',
  fileSize: 1024,
  isShared: false,
  createdAt: '2026-11-20T12:00:00.000Z',
  viewed: false,
  openedCount: null,
  ...overrides,
});

describe('participant materials', () => {
  it('puts this month first, then the whole program, other months and portal how-tos', () => {
    const groups = groupMaterials(
      [
        material('worksheet'),
        material('november', { month: 4 }),
        material('october', { month: 3 }),
        material('december', { month: 5 }),
        material('how-to', { isShared: true, programId: null }),
      ],
      4,
    );
    expect(groups.map(({ title, items }) => [title, items.map(({ id }) => id)])).toEqual([
      ['This month · Month 4', ['november']],
      ['Whole program', ['worksheet']],
      ['Month 3', ['october']],
      ['Month 5 · coming up', ['december']],
      ['Portal how-to', ['how-to']],
    ]);
  });

  it('filters by kind, with images under documents', () => {
    expect(matchesFilter('image', 'document')).toBe(true);
    expect(matchesFilter('video', 'slides')).toBe(false);
    expect(matchesFilter('link', 'all')).toBe(true);
  });
});
