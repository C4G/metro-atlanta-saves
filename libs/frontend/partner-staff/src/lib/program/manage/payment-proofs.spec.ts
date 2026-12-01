import { MAX_PROOF_FILES, takeProofs } from './record-payment-dialog.component';

const file = (name: string, type = 'image/jpeg', size = 1000) => new File([new Uint8Array(size)], name, { type });

describe('takeProofs', () => {
  it('takes several files at once', () => {
    const { accepted, problem } = takeProofs(0, [file('check.jpg'), file('receipt.pdf', 'application/pdf')]);
    expect(accepted.map(({ name }) => name)).toEqual(['check.jpg', 'receipt.pdf']);
    expect(problem).toBe('');
  });

  it('skips files it cannot use and says why', () => {
    const { accepted, problem } = takeProofs(0, [file('notes.txt', 'text/plain'), file('check.jpg')]);
    expect(accepted.map(({ name }) => name)).toEqual(['check.jpg']);
    expect(problem).toBe('notes.txt: Choose a JPG, PNG, WebP, HEIC or PDF file.');
  });

  it('stops at the limit', () => {
    const { accepted, problem } = takeProofs(MAX_PROOF_FILES - 1, [file('a.jpg'), file('b.jpg')]);
    expect(accepted).toHaveLength(1);
    expect(problem).toBe(`You can attach up to ${MAX_PROOF_FILES} files.`);
  });
});
