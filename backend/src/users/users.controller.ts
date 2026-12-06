import { Body, Controller, Get, Post } from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import { CreateUserDto } from './dto/create-user.dto';
import { toProfile, type UserProfile, UsersService } from './users.service';

@Controller('users')
@Roles(Role.ADMIN)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  async create(@Body() dto: CreateUserDto): Promise<UserProfile> {
    return toProfile(await this.users.create(dto));
  }

  @Get()
  findAll(): Promise<UserProfile[]> {
    return this.users.findAll();
  }
}
