import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseEnumPipe,
  ParseUUIDPipe, Patch, Post, Query,
} from '@nestjs/common';
import { RoomsService } from './rooms.service';
import { RoomStatus } from './room-status.enum';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { UpdateRoomStatusDto } from './dto/update-room-status.dto';

@Controller('rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Post() create(@Body() dto: CreateRoomDto) { return this.rooms.create(dto); }

  @Get()
  findAll(
    @Query('status', new ParseEnumPipe(RoomStatus, { optional: true })) status?: RoomStatus,
    @Query('typeId') typeId?: string,
  ) {
    return this.rooms.findAll({ status, typeId });
  }

  @Get(':id') findOne(@Param('id', ParseUUIDPipe) id: string) { return this.rooms.findOne(id); }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoomDto) {
    return this.rooms.update(id, dto);
  }

  @Patch(':id/status')
  updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoomStatusDto) {
    return this.rooms.updateStatus(id, dto.status);
  }

  @Delete(':id') @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) { this.rooms.remove(id); }
}