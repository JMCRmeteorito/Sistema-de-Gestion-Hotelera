import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Room } from '../inventory/rooms/room.entity';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationCharge } from '../supplies/reservation-charge.entity';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [TypeOrmModule.forFeature([Room, Reservation, ReservationCharge])],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
