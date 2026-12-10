import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryModule } from '../inventory/inventory.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { SuppliesModule } from '../supplies/supplies.module';
import { AccountService } from './account.service';
import { ReceptionController } from './reception.controller';
import { ReceptionService } from './reception.service';
import { RoomChange } from './room-change.entity';

@Module({
  imports: [
    InventoryModule,
    ReservationsModule,
    SuppliesModule,
    TypeOrmModule.forFeature([RoomChange]),
  ],
  controllers: [ReceptionController],
  providers: [ReceptionService, AccountService],
  exports: [AccountService],
})
export class ReceptionModule {}
