import {
  Body, ConflictException, Controller, Delete, Get, HttpCode,
  Param, ParseUUIDPipe, Patch, Post,
} from '@nestjs/common';
import { Roles } from '../../auth/decorators';
import { Role } from '../../auth/role.enum';
import { RoomTypesService } from './room-types.service';
import { RoomsService } from '../rooms/rooms.service';
import { CreateRoomTypeDto } from './dto/create-room-type.dto';
import { UpdateRoomTypeDto } from './dto/update-room-type.dto';

@Controller('room-types')
export class RoomTypesController {
  constructor(
    private readonly types: RoomTypesService,
    private readonly rooms: RoomsService,
  ) {}

  @Post()
  @Roles(Role.ADMIN)
  create(@Body() dto: CreateRoomTypeDto) { return this.types.create(dto); }

  @Get()
  @Roles(Role.ADMIN, Role.RECEPTIONIST)
  findAll() { return this.types.findAll(); }

  @Get(':id')
  @Roles(Role.ADMIN, Role.RECEPTIONIST)
  findOne(@Param('id', ParseUUIDPipe) id: string) { return this.types.findOne(id); }

  @Patch(':id')
  @Roles(Role.ADMIN)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoomTypeDto) {
    return this.types.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    if ((await this.rooms.countByType(id)) > 0) {
      throw new ConflictException('No se puede eliminar: el tipo tiene habitaciones asociadas');
    }
    await this.types.remove(id);
  }
}
