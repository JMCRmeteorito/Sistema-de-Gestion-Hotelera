import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseEnumPipe,
  ParseUUIDPipe, Patch, Post, Query,
} from '@nestjs/common';
import { Roles } from '../../auth/decorators';
import { Role } from '../../auth/role.enum';
import { RoomsService } from './rooms.service';
import { RoomStatus } from './room-status.enum';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { UpdateRoomStatusDto } from './dto/update-room-status.dto';

@Controller('rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Post()
  @Roles(Role.ADMIN)
  create(@Body() dto: CreateRoomDto) { return this.rooms.create(dto); }

  @Get()
  @Roles(Role.ADMIN, Role.RECEPTIONIST)
  findAll(
    @Query('status', new ParseEnumPipe(RoomStatus, { optional: true })) status?: RoomStatus,
    @Query('typeId', new ParseUUIDPipe({ optional: true })) typeId?: string,
  ) {
    return this.rooms.findAll({ status, typeId });
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.RECEPTIONIST)
  findOne(@Param('id', ParseUUIDPipe) id: string) { return this.rooms.findOne(id); }

  @Patch(':id')
  @Roles(Role.ADMIN)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoomDto) {
    return this.rooms.update(id, dto);
  }

  @Patch(':id/status')
  @Roles(Role.ADMIN, Role.RECEPTIONIST)
  updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoomStatusDto) {
    return this.rooms.updateStatus(id, dto.status);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) { return this.rooms.remove(id); }
}
