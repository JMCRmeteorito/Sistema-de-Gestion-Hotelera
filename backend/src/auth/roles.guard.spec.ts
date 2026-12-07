import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from './role.enum';
import { RolesGuard } from './roles.guard';

function context(user?: { role: Role }): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  let reflector: Reflector;
  let guard: RolesGuard;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('permite el acceso si la ruta no define roles', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(context({ role: Role.GUEST }))).toBe(true);
  });

  it('permite el acceso si la lista de roles está vacía', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([]);
    expect(guard.canActivate(context({ role: Role.GUEST }))).toBe(true);
  });

  it('permite el acceso si el rol del usuario está incluido', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.ADMIN, Role.RECEPTIONIST]);
    expect(guard.canActivate(context({ role: Role.RECEPTIONIST }))).toBe(true);
  });

  it('prohíbe el acceso si el rol no está incluido', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.ADMIN]);
    expect(() => guard.canActivate(context({ role: Role.GUEST }))).toThrow(ForbiddenException);
  });

  it('prohíbe el acceso si no hay usuario autenticado', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.ADMIN]);
    expect(() => guard.canActivate(context(undefined))).toThrow(ForbiddenException);
  });
});
