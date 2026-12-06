import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '../auth/role.enum';
import { UsersService } from '../users/users.service';

const SEED_USERS: { prefix: string; role: Role; fullName: string }[] = [
  { prefix: 'SEED_ADMIN', role: Role.ADMIN, fullName: 'Administrador' },
  { prefix: 'SEED_RECEPTIONIST', role: Role.RECEPTIONIST, fullName: 'Recepcionista' },
  { prefix: 'SEED_GUEST', role: Role.GUEST, fullName: 'Huésped de prueba' },
];

/**
 * Crea usuarios iniciales a partir de variables de entorno (SEED_ADMIN_EMAIL,
 * SEED_ADMIN_PASSWORD, ...). Así ninguna contraseña queda escrita en el repositorio.
 * Si las variables no están definidas, se omite ese usuario.
 */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly users: UsersService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    for (const seed of SEED_USERS) {
      const email = this.config.get<string>(`${seed.prefix}_EMAIL`);
      const password = this.config.get<string>(`${seed.prefix}_PASSWORD`);
      if (!email || !password) continue;
      if (await this.users.findByEmail(email)) continue;

      await this.users.create({ email, password, fullName: seed.fullName, role: seed.role });
      this.logger.log({ event: 'seed_user_created', role: seed.role });
    }
  }
}
