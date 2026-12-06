import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { fakeRepositoryProvider } from '../testing/fake.repository';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { Role } from './role.enum';

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        AuthService,
        UsersService,
        fakeRepositoryProvider(User),
        { provide: JwtService, useValue: new JwtService({ secret: 'secreto-de-pruebas-de-32-caracteres-min' }) },
      ],
    }).compile();
    controller = module.get(AuthController);
  });

  it('registra, inicia sesión y devuelve el usuario autenticado', async () => {
    const dto = { email: 'ana@hotel.com', password: 'Clave12345', fullName: 'Ana' };
    const profile = await controller.register(dto);
    const { accessToken, user } = await controller.login({
      email: dto.email,
      password: dto.password,
    });

    expect(accessToken).toEqual(expect.any(String));
    expect(user.id).toBe(profile.id);
    const authUser = { id: profile.id, email: profile.email, role: Role.GUEST };
    expect(controller.me(authUser)).toEqual(authUser);
  });
});
