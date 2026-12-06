import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Role } from '../auth/role.enum';
import { verifyPassword } from '../auth/password.util';
import { fakeRepositoryProvider } from '../testing/fake.repository';
import { User } from './user.entity';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [UsersService, fakeRepositoryProvider(User)],
    }).compile();
    service = module.get(UsersService);
  });

  const data = { email: 'Ana@Hotel.com ', password: 'Clave12345', fullName: 'Ana', role: Role.GUEST };

  it('crea usuarios con el correo normalizado y la contraseña hasheada', async () => {
    const user = await service.create(data);
    expect(user.email).toBe('ana@hotel.com');
    expect(user.passwordHash).not.toContain('Clave12345');
    expect(await verifyPassword('Clave12345', user.passwordHash)).toBe(true);
  });

  it('rechaza correos duplicados sin importar mayúsculas', async () => {
    await service.create(data);
    await expect(service.create({ ...data, email: 'ANA@hotel.com' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('busca por correo normalizado', async () => {
    await service.create(data);
    expect(await service.findByEmail(' ANA@hotel.com')).toMatchObject({ fullName: 'Ana' });
    expect(await service.findByEmail('nadie@hotel.com')).toBeNull();
  });

  it('lista perfiles sin exponer el hash de la contraseña', async () => {
    await service.create(data);
    const [profile] = await service.findAll();
    expect(profile).toMatchObject({ email: 'ana@hotel.com', role: Role.GUEST });
    expect(profile).not.toHaveProperty('passwordHash');
  });
});
