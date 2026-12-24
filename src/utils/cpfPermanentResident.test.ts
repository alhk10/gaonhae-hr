import { describe, it, expect } from 'vitest';
import { calculateCPF, prYearFor, isPermanentResident } from './cpfCalculations';

// Expected amounts are worked from CPF Board's published Tables 1–5 (2025, 2026 and 2027 editions).
const DOB: Record<number, string> = { 36: '1990-01-01', 58: '1968-06-01', 62: '1964-06-01', 68: '1958-06-01', 72: '1954-06-01' };
const cpf = (wage: number, age: number, period: string, granted: string, scheme: string | null, status = 'Permanent Resident Year 1') =>
  calculateCPF(wage, status, 30, { contributionPeriod: period, dateOfBirth: DOB[age], prGrantedDate: granted, scheme });
const Y1 = '2026-06-10'; // first year in 2026-12
const Y2 = '2025-06-10'; // second year in 2026-12

describe('CPF for first- and second-year permanent residents', () => {
  it.each([
    // scheme, granted, age, [employee, employer]
    ['G/G', Y1, 36, 150, 120], ['G/G', Y1, 58, 150, 120], ['G/G', Y1, 62, 150, 105], ['G/G', Y1, 68, 150, 105], ['G/G', Y1, 72, 150, 105],
    ['G/G', Y2, 36, 450, 270], ['G/G', Y2, 58, 375, 180], ['G/G', Y2, 62, 225, 105], ['G/G', Y2, 68, 150, 105], ['G/G', Y2, 72, 150, 105],
    ['F/G', Y1, 36, 150, 510], ['F/G', Y1, 58, 150, 480], ['F/G', Y1, 62, 150, 375], ['F/G', Y1, 68, 150, 270], ['F/G', Y1, 72, 150, 225],
    ['F/G', Y2, 36, 450, 510], ['F/G', Y2, 58, 375, 480], ['F/G', Y2, 62, 225, 375], ['F/G', Y2, 68, 150, 270], ['F/G', Y2, 72, 150, 225],
    ['F/F', Y1, 36, 600, 510], ['F/F', Y2, 58, 540, 480],
  ] as const)('%s granted %s age %i on S$3,000 in 12/2026', (scheme, granted, age, employee, employer) => {
    expect(cpf(3000, age, '2026-12', granted, scheme)).toEqual({ employeeCPF: employee, employerCPF: employer, totalCPF: employee + employer });
  });

  it('F/G follows the full employer rate of the contribution year', () => {
    expect(cpf(3000, 58, '2025-12', '2025-06-10', 'F/G')).toEqual({ employeeCPF: 150, employerCPF: 465, totalCPF: 615 });
    expect(cpf(3000, 58, '2027-03', '2025-06-10', 'F/G')).toEqual({ employeeCPF: 375, employerCPF: 495, totalCPF: 870 });
  });

  it('uses the lower-wage formulas and the ordinary wage ceiling', () => {
    expect(cpf(400, 36, '2026-12', Y1, 'G/G')).toEqual({ employeeCPF: 0, employerCPF: 16, totalCPF: 16 });
    expect(cpf(600, 36, '2026-12', Y1, 'G/G')).toEqual({ employeeCPF: 15, employerCPF: 24, totalCPF: 39 });
    expect(cpf(600, 36, '2026-12', Y2, 'G/G')).toEqual({ employeeCPF: 45, employerCPF: 54, totalCPF: 99 });
    expect(cpf(9000, 36, '2026-12', Y1, 'G/G')).toEqual({ employeeCPF: 400, employerCPF: 320, totalCPF: 720 });
    expect(cpf(9000, 36, '2025-12', '2025-06-10', 'G/G')).toEqual({ employeeCPF: 370, employerCPF: 296, totalCPF: 666 });
  });

  it('moves to year 2 and to full rates the month after each anniversary', () => {
    expect(prYearFor('2025-06-15', '2025-06')).toBe(1);
    expect(prYearFor('2025-06-15', '2026-06')).toBe(1);
    expect(prYearFor('2025-06-15', '2026-07')).toBe(2);
    expect(prYearFor('2025-06-15', '2027-06')).toBe(2);
    expect(prYearFor('2025-06-15', '2027-07')).toBe(3);
    // third year: full Table 1 rates whatever the saved type, even none
    expect(cpf(3000, 36, '2027-07', '2025-06-15', null)).toEqual({ employeeCPF: 600, employerCPF: 510, totalCPF: 1110 });
  });

  it('refuses only when information is missing, naming the field', () => {
    expect(() => cpf(3000, 36, '2026-12', Y1, null)).toThrow('CPF Contribution Type');
    expect(() => calculateCPF(3000, 'PR', 30, { contributionPeriod: '2026-12', dateOfBirth: DOB[36] })).toThrow('PR Start Date');
    expect(() => cpf(3000, 36, '2026-05', Y1, 'G/G')).toThrow('before the PR Start Date');
  });

  it('recognises every saved permanent-resident label and leaves others unchanged', () => {
    expect(isPermanentResident('PR')).toBe(true);
    expect(isPermanentResident('Permanent Resident Year 2')).toBe(true);
    expect(isPermanentResident('Singapore Citizen')).toBe(false);
    expect(cpf(3000, 36, '2026-12', Y1, 'G/G', 'PR').employeeCPF).toBe(150);
    expect(calculateCPF(3000, 'Singapore Citizen', 30, { contributionPeriod: '2026-12', dateOfBirth: DOB[36] })).toEqual({ employeeCPF: 600, employerCPF: 510, totalCPF: 1110 });
    expect(calculateCPF(3000, 'S Pass', 30, { contributionPeriod: '2026-12' }).totalCPF).toBe(0);
  });
});
