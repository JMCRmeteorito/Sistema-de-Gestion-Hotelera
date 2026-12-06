import { validateEnv } from './env.validation';

const valid = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db', JWT_SECRET: 'x'.repeat(32) };

describe('validateEnv', () => {
  it('acepta una configuración válida', () => {
    expect(validateEnv(valid)).toEqual(valid);
  });

  it('exige DATABASE_URL', () => {
    expect(() => validateEnv({ ...valid, DATABASE_URL: '' })).toThrow('DATABASE_URL');
    expect(() => validateEnv({ JWT_SECRET: valid.JWT_SECRET })).toThrow('DATABASE_URL');
  });

  it('exige un JWT_SECRET de al menos 32 caracteres', () => {
    expect(() => validateEnv({ ...valid, JWT_SECRET: 'corta' })).toThrow('JWT_SECRET');
    expect(() => validateEnv({ DATABASE_URL: valid.DATABASE_URL })).toThrow('JWT_SECRET');
  });

  it('reporta todos los errores juntos', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL.*JWT_SECRET/);
  });
});
