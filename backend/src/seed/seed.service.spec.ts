import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Role } from '../auth/role.enum';
import { fakeRepositoryProvider } from '../testing/fake.repository';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { SeedService } from './seed.service';

async function build(env: Record<string, string>) {
  const module = await Test.createTestingModule({
    providers: [
      SeedService,
      UsersService,
      fakeRepositoryProvider(User),
      { provide: ConfigService, useValue: { get: (key: string) => env[key] } },
    ],
  }).compile();
  return { seed: module.get(SeedService), users: module.get(UsersService) };
}

describe('SeedService', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('crea los usuarios definidos por variables de entorno con su rol', async () => {
    const { seed, users } = await build({
      SEED_ADMIN_EMAIL: 'admin@hotel.local',
      SEED_ADMIN_PASSWORD: 'Admin12345!',
      SEED_RECEPTIONIST_EMAIL: 'recepcion@hotel.local',
      SEED_RECEPTIONIST_PASSWORD: 'Recepcion12345!',
    });
    await seed.onApplicationBootstrap();

    expect((await users.findByEmail('admin@hotel.local'))?.role).toBe(Role.ADMIN);
    expect((await users.findByEmail('recepcion@hotel.local'))?.role).toBe(Role.RECEPTIONIST);
    expect(await users.findByEmail('huesped@hotel.local')).toBeNull();
  }, 30000);

  it('omite usuarios sin correo o sin contraseña', async () => {
    const { seed, users } = await build({ SEED_ADMIN_EMAIL: 'admin@hotel.local' });
    await seed.onApplicationBootstrap();
    expect(await users.findAll()).toHaveLength(0);
  }, 30000);

  it('es idempotente: no duplica usuarios existentes', async () => {
    const { seed, users } = await build({
      SEED_ADMIN_EMAIL: 'admin@hotel.local',
      SEED_ADMIN_PASSWORD: 'Admin12345!',
    });
    await seed.onApplicationBootstrap();
    await seed.onApplicationBootstrap();
    expect(await users.findAll()).toHaveLength(1);
  }, 30000);
});
