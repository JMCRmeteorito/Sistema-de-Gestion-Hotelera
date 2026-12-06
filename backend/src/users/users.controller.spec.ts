import { Test } from '@nestjs/testing';
import { Role } from '../auth/role.enum';
import { fakeRepositoryProvider } from '../testing/fake.repository';
import { User } from './user.entity';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('UsersController', () => {
  let controller: UsersController;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [UsersService, fakeRepositoryProvider(User)],
    }).compile();
    controller = module.get(UsersController);
  });

  it('crea personal con el rol indicado sin devolver el hash', async () => {
    const profile = await controller.create({
      email: 'recepcion@hotel.com',
      password: 'Clave12345',
      fullName: 'Rita',
      role: Role.RECEPTIONIST,
    });
    expect(profile.role).toBe(Role.RECEPTIONIST);
    expect(profile).not.toHaveProperty('passwordHash');
    expect(await controller.findAll()).toHaveLength(1);
  });
});
