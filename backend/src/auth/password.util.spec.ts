import { hashPassword, verifyPassword } from './password.util';

describe('password.util', () => {
  it('verifica una contraseña correcta', async () => {
    const hash = await hashPassword('Clave12345');
    expect(await verifyPassword('Clave12345', hash)).toBe(true);
  });

  it('rechaza una contraseña incorrecta', async () => {
    const hash = await hashPassword('Clave12345');
    expect(await verifyPassword('otra-clave', hash)).toBe(false);
  });

  it('no guarda la contraseña en claro y usa sal distinta cada vez', async () => {
    const a = await hashPassword('Clave12345');
    const b = await hashPassword('Clave12345');
    expect(a).not.toContain('Clave12345');
    expect(a).not.toBe(b);
  });

  it('rechaza hashes con formato inválido', async () => {
    expect(await verifyPassword('x', 'sin-formato')).toBe(false);
    expect(await verifyPassword('x', ':')).toBe(false);
  });

  it('rechaza un hash con longitud distinta', async () => {
    expect(await verifyPassword('x', 'abcd:abcd')).toBe(false);
  });
});
