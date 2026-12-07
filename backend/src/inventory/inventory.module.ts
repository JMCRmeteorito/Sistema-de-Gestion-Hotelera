import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RoomType } from './room-types/room-type.entity';
import { RoomTypesController } from './room-types/room-types.controller';
import { RoomTypesService } from './room-types/room-types.service';
import { Room } from './rooms/room.entity';
import { RoomsController } from './rooms/rooms.controller';
import { RoomsService } from './rooms/rooms.service';

@Module({
  imports: [TypeOrmModule.forFeature([RoomType, Room])],
  controllers: [RoomTypesController, RoomsController],
  providers: [RoomTypesService, RoomsService],
  exports: [RoomTypesService, RoomsService],
})
export class InventoryModule {}
