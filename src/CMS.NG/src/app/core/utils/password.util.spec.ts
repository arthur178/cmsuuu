import { meetsPasswordComplexity } from './password.util';

describe('meetsPasswordComplexity', () => {
  it('rejects passwords shorter than 8 characters, even with all four classes', () => {
    expect(meetsPasswordComplexity('Aa1!')).toBe(false);
    expect(meetsPasswordComplexity('Aa1!Aa')).toBe(false); // 6 chars
    expect(meetsPasswordComplexity('Aa1!Aa1')).toBe(false); // 7 chars
  });

  it('rejects passwords covering fewer than 3 of the 4 classes', () => {
    expect(meetsPasswordComplexity('alllowercase')).toBe(false); // 1 class
    expect(meetsPasswordComplexity('ALLUPPERCASE')).toBe(false); // 1 class
    expect(meetsPasswordComplexity('123456789')).toBe(false); // 1 class
    expect(meetsPasswordComplexity('lowerUPPER')).toBe(false); // 2 classes
    expect(meetsPasswordComplexity('password123')).toBe(false); // 2 classes (lower + digit)
  });

  it('accepts a password ≥ 8 chars covering at least 3 of the 4 classes', () => {
    expect(meetsPasswordComplexity('Password1')).toBe(true); // upper + lower + digit
    expect(meetsPasswordComplexity('password1!')).toBe(true); // lower + digit + symbol
    expect(meetsPasswordComplexity('PASSWORD1!')).toBe(true); // upper + digit + symbol
    expect(meetsPasswordComplexity('Password!!')).toBe(true); // upper + lower + symbol
    expect(meetsPasswordComplexity('Aa1!Aa1!')).toBe(true); // all four, 8 chars
  });

  it('treats null/undefined/empty as invalid', () => {
    expect(meetsPasswordComplexity(null)).toBe(false);
    expect(meetsPasswordComplexity(undefined)).toBe(false);
    expect(meetsPasswordComplexity('')).toBe(false);
  });
});
