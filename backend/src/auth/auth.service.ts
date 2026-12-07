import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { toProfile, type UserProfile, UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtPayload } from './auth.types';
import { verifyPassword } from './password.util';
import { Role } from './role.enum';

export interface LoginResult {
  accessToken: string;
  user: UserProfile;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  /** El registro público siempre crea huéspedes; el personal lo crea un administrador. */
  async register(dto: RegisterDto): Promise<UserProfile> {
    const user = await this.users.create({
      email: dto.email,
      password: dto.password,
      fullName: dto.fullName,
      role: Role.GUEST,
    });
    return toProfile(user);
  }

  async login(dto: LoginDto): Promise<LoginResult> {
    const user = await this.users.findByEmail(dto.email);
    const valid = user ? await verifyPassword(dto.password, user.passwordHash) : false;

    if (!user || !valid) {
      this.logger.warn({ event: 'login_failed', email: dto.email.trim().toLowerCase() });
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role };
    return { accessToken: await this.jwt.signAsync(payload), user: toProfile(user) };
  }
}
