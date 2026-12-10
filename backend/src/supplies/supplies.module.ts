import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryModule } from '../inventory/inventory.module';
import { Reservation } from '../reservations/reservation.entity';
import { ChargesService } from './charges.service';
import { ReservationChargesController } from './reservation-charges.controller';
import { ReservationCharge } from './reservation-charge.entity';
import { RoomSuppliesController, SupplyAlertsController } from './room-supplies.controller';
import { RoomSupply } from './room-supply.entity';
import { RoomSuppliesService } from './room-supplies.service';
import { SupplyItem } from './supply-item.entity';
import { SupplyItemsController } from './supply-items.controller';
import { SupplyItemsService } from './supply-items.service';

@Module({
  imports: [
    InventoryModule,
    TypeOrmModule.forFeature([SupplyItem, RoomSupply, ReservationCharge, Reservation]),
  ],
  controllers: [
    SupplyItemsController,
    RoomSuppliesController,
    SupplyAlertsController,
    ReservationChargesController,
  ],
  providers: [SupplyItemsService, RoomSuppliesService, ChargesService],
  exports: [RoomSuppliesService, ChargesService],
})
export class SuppliesModule {}
