import { ProgramMaterialView } from '@mas/models';
import { materialFormData } from '@mas/frontend-shared-data-access';
import { materialDisplay, materialMeta } from '@mas/frontend-shared-components';
import { draftFor, draftProblem, materialFileProblem } from './material-dialog.component';
import { matchesStaffFilter } from '@mas/frontend-shared-data-access';
import { placementLabel } from './staff-materials.component';

const material = (overrides: Partial<ProgramMaterialView> = {}): ProgramMaterialView => ({
  id: 'material-1',
  programId: 'program-1',
  title: 'Credit and debt workshop',
  description: null,
  kind: 'slides',
  month: 4,
  sessionId: null,
  url: null,
  fileName: 'credit.pdf',
  fileType: 'application/pdf',
  fileSize: 24 * 1024 * 1024,
  isShared: false,
  createdAt: '2026-11-20T12:00:00.000Z',
  viewed: false,
  openedCount: 3,
  ...overrides,
});

describe('materials', () => {
  it('describes and shows each kind of material', () => {
    expect(materialMeta(material())).toBe('Slides · 24 MB');
    expect(
      materialMeta(
        material({ url: 'https://www.youtube.com/watch?v=a', fileSize: null, kind: 'video', isShared: true }),
      ),
    ).toBe('Video · youtube.com · Portal how-to');
    expect(materialDisplay(material())).toBe('pdf');
    expect(materialDisplay(material({ fileType: 'video/mp4' }))).toBe('video');
    expect(materialDisplay(material({ fileType: 'application/vnd.ms-powerpoint' }))).toBe('download');
    expect(materialDisplay(material({ url: 'https://vimeo.com/123', fileType: null }))).toBe('embed');
    expect(materialDisplay(material({ url: 'https://forms.google.com/x', fileType: null }))).toBe('link');
  });

  it('checks files before uploading', () => {
    const file = (type: string, size: number) => ({ type, size }) as File;
    expect(materialFileProblem(file('text/plain', 10))).toContain('Upload a video');
    expect(materialFileProblem(file('video/mp4', 600 * 1024 * 1024))).toContain('Videos can be up to 500 MB');
    expect(materialFileProblem(file('application/pdf', 60 * 1024 * 1024))).toBe(
      'Files other than videos can be up to 50 MB.',
    );
    expect(materialFileProblem(file('application/pdf', 1024))).toBe('');
  });

  it('explains what is missing before saving', () => {
    const draft = { ...draftFor(null, 4), title: 'Slides' };
    expect(draftProblem({ ...draft, title: ' ' }, true, true, 'file')).toBe('Give the material a title.');
    expect(draftProblem(draft, false, true, 'file')).toBe('Choose a file to upload.');
    expect(draftProblem({ ...draft, url: 'http://x' }, false, true, 'link')).toBe(
      'Paste a link that starts with https://',
    );
    expect(draftProblem({ ...draft, placement: 'session', sessionId: null }, true, true, 'file')).toBe(
      'Choose the session.',
    );
    expect(draftProblem(draft, true, true, 'file')).toBe('');
  });

  it('sends only the fields that apply', () => {
    const form = materialFormData(
      { ...draftFor(null, 4), title: ' Slides ', placement: 'program', url: 'https://ignored.example', notify: true },
      new File(['x'], 'slides.pdf', { type: 'application/pdf' }),
    );
    expect(form.get('title')).toBe('Slides');
    expect(form.has('month')).toBe(false);
    expect(form.has('url')).toBe(false);
    expect(form.get('notify')).toBe('true');
    expect(form.get('file')).toBeInstanceOf(File);
  });

  it('labels and filters where materials show', () => {
    const names = new Map([['session-1', 'Workshop · Nov 23']]);
    expect(placementLabel(material({ sessionId: 'session-1' }), names)).toBe('Workshop · Nov 23');
    expect(placementLabel(material({ month: null }), names)).toBe('Whole program');
    expect(placementLabel(material({ isShared: true, programId: null }), names)).toBe('Every program');
    expect(matchesStaffFilter(material(), 4)).toBe(true);
    expect(matchesStaffFilter(material(), 'program')).toBe(false);
    expect(matchesStaffFilter(material({ month: null }), 'program')).toBe(true);
  });
});
