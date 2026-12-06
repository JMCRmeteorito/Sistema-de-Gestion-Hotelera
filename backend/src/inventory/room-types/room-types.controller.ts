import {
  Body, ConflictException, Controller, Delete, Get, HttpCode,
  Param, ParseUUIDPipe, Patch, Post,
} from '@nestjs/common';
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

  @Post() create(@Body() dto: CreateRoomTypeDto) { return this.types.create(dto); }
  @Get() findAll() { return this.types.findAll(); }
  @Get(':id') findOne(@Param('id', ParseUUIDPipe) id: string) { return this.types.findOne(id); }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoomTypeDto) {
    return this.types.update(id, dto);
  }

  @Delete(':id') @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    if (this.rooms.countByType(id) > 0) {
      throw new ConflictException('No se puede eliminar: el tipo tiene habitaciones asociadas');
    }
    this.types.remove(id);
  }
}