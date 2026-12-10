import { canonicalJson } from './idempotency.service.js';

describe('canonicalJson', () => {
  it('keys का क्रम मायने नहीं रखता', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(
      canonicalJson({ a: { c: 3, d: 2 }, b: 1 }),
    );
  });

  it('अलग values = अलग text', () => {
    expect(canonicalJson({ amount: 100 })).not.toBe(canonicalJson({ amount: 101 }));
  });

  it('undefined fields छूट जाते हैं, arrays का क्रम रहता है', () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
    expect(canonicalJson([2, 1])).toBe('[2,1]');
  });
});
