import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { hashPassword } from '../auth/password.util';
import { Role } from '../auth/role.enum';
import { User } from './user.entity';

export type UserProfile = Omit<User, 'passwordHash'>;

export function toProfile(user: User): UserProfile {
  const { passwordHash: _omitted, ...profile } = user;
  return profile;
}

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly repo: Repository<User>) {}

  async create(data: {
    email: string;
    password: string;
    fullName: string;
    role: Role;
  }): Promise<User> {
    const email = data.email.trim().toLowerCase();
    if (await this.repo.existsBy({ email })) {
      throw new ConflictException('Ya existe un usuario con ese correo');
    }
    return this.repo.save(
      this.repo.create({
        email,
        passwordHash: await hashPassword(data.password),
        fullName: data.fullName,
        role: data.role,
      }),
    );
  }

  findByEmail(email: string): Promise<User | null> {
    return this.repo.findOneBy({ email: email.trim().toLowerCase() });
  }

  async findAll(): Promise<UserProfile[]> {
    return (await this.repo.find()).map(toProfile);
  }
}
