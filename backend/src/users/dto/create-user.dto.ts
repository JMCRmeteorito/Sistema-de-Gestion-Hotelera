import { IsEnum } from 'class-validator';
import { RegisterDto } from '../../auth/dto/register.dto';
import { Role } from '../../auth/role.enum';

export class CreateUserDto extends RegisterDto {
  @IsEnum(Role) role: Role;
}
