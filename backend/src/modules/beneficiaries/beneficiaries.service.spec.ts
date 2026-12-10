import { maskHolderName } from './beneficiaries.service.js';

describe('maskHolderName', () => {
  it('पहला नाम + आख़िरी नाम का पहला अक्षर', () => {
    expect(maskHolderName('Mohd Shadab')).toBe('Mohd S.');
    expect(maskHolderName('  Asha  Rani verma ')).toBe('Asha V.');
    expect(maskHolderName('Oliver')).toBe('Oliver');
  });
});
