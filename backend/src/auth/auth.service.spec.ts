import { ConflictException, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { fakeRepositoryProvider } from '../testing/fake.repository';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { Role } from './role.enum';

describe('AuthService', () => {
  let auth: AuthService;
  let users: UsersService;
  let jwt: JwtService;
  let warnSpy: jest.SpyInstance;

  beforeEach(async () => {
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        UsersService,
        fakeRepositoryProvider(User),
        { provide: JwtService, useValue: new JwtService({ secret: 'secreto-de-pruebas-de-32-caracteres-min' }) },
      ],
    }).compile();
    auth = module.get(AuthService);
    users = module.get(UsersService);
    jwt = module.get(JwtService);
  });

  afterEach(() => jest.restoreAllMocks());

  const dto = { email: 'ana@hotel.com', password: 'Clave12345', fullName: 'Ana' };

  it('el registro público siempre crea un HUESPED', async () => {
    const profile = await auth.register(dto);
    expect(profile.role).toBe(Role.GUEST);
    expect(profile).not.toHaveProperty('passwordHash');
  });

  it('rechaza registrar el mismo correo dos veces', async () => {
    await auth.register(dto);
    await expect(auth.register(dto)).rejects.toThrow(ConflictException);
  });

  it('el login devuelve un JWT con id, correo y rol', async () => {
    await users.create({ ...dto, role: Role.RECEPTIONIST });
    const result = await auth.login({ email: 'ANA@hotel.com', password: dto.password });

    const payload = await jwt.verifyAsync<{ sub: string; email: string; role: Role }>(
      result.accessToken,
    );
    expect(payload).toMatchObject({ email: 'ana@hotel.com', role: Role.RECEPTIONIST });
    expect(payload.sub).toBeDefined();
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('rechaza contraseña incorrecta y deja registro del intento', async () => {
    await auth.register(dto);
    await expect(auth.login({ email: dto.email, password: 'incorrecta' })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(warnSpy).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'login_failed', email: dto.email }),
    );
  });

  it('rechaza correos que no existen con el mismo mensaje', async () => {
    await expect(auth.login({ email: 'nadie@hotel.com', password: 'x' })).rejects.toThrow(
      'Credenciales inválidas',
    );
  });
});
