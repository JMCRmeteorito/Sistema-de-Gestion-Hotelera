import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard';
import { Role } from './role.enum';

function context(headers: Record<string, string>, req: object = {}): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class Dummy {},
    switchToHttp: () => ({ getRequest: () => Object.assign(req, { headers }) }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({ secret: 'secreto-de-pruebas-de-32-caracteres-min' });
  let reflector: Reflector;
  let guard: JwtAuthGuard;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new JwtAuthGuard(jwt, reflector);
  });

  it('deja pasar las rutas públicas sin token', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    expect(await guard.canActivate(context({}))).toBe(true);
  });

  it('rechaza peticiones sin cabecera Authorization', async () => {
    await expect(guard.canActivate(context({}))).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza esquemas distintos de Bearer', async () => {
    await expect(guard.canActivate(context({ authorization: 'Basic abc' }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rechaza tokens inválidos', async () => {
    await expect(guard.canActivate(context({ authorization: 'Bearer falso' }))).rejects.toThrow(
      'Token inválido',
    );
  });

  it('rechaza tokens firmados con otra clave', async () => {
    const other = new JwtService({ secret: 'otra-clave-distinta-de-32-caracteres-xx' });
    const token = await other.signAsync({ sub: '1', email: 'a@a.com', role: Role.ADMIN });
    await expect(guard.canActivate(context({ authorization: `Bearer ${token}` }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('acepta un token válido y adjunta el usuario a la petición', async () => {
    const token = await jwt.signAsync({ sub: 'u1', email: 'a@a.com', role: Role.RECEPTIONIST });
    const req: { user?: unknown } = {};
    expect(await guard.canActivate(context({ authorization: `Bearer ${token}` }, req))).toBe(true);
    expect(req.user).toEqual({ id: 'u1', email: 'a@a.com', role: Role.RECEPTIONIST });
  });
});
