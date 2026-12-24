import { describe, it, expect } from 'vitest';
import { evidenceIsGrounded, normalizeWhitespace } from '../../src/modules/ai/documents';
import { extractRequirements } from '../../src/modules/ai/screening/screening.service';

const source = normalizeWhitespace(
  'Casual leave: 12 days a year, credited 1 per month. Sick leave: 8 days a year.',
);

describe('evidenceIsGrounded (citation / quotation verification)', () => {
  it('accepts an exact quote from the source (whitespace-insensitive)', () => {
    expect(evidenceIsGrounded('12 days a year, credited 1 per month', source)).toBe(true);
    expect(evidenceIsGrounded('12 days a year,   credited 1   per month', source)).toBe(true);
  });

  it('rejects a fabricated quote not present in the source', () => {
    expect(evidenceIsGrounded('Casual leave: 20 days a year', source)).toBe(false);
  });

  it('rejects a too-short snippet that could match anything', () => {
    expect(evidenceIsGrounded('a', source)).toBe(false);
  });
});

describe('extractRequirements (deterministic JD parsing, no LLM)', () => {
  it('extracts bullet requirements under a Requirements heading', () => {
    const doc = {
      fileName: 'jd.md',
      fullText: [
        '# Job',
        '## Requirements',
        '- 2+ years of experience',
        '- Strong TypeScript skills',
        '## Nice to Have',
        '- Docker',
      ].join('\n'),
      normalizedText: '',
      sections: [],
      pageCount: 1,
    };
    const reqs = extractRequirements(doc);
    expect(reqs).toContain('2+ years of experience');
    expect(reqs).toContain('Strong TypeScript skills');
  });
});
