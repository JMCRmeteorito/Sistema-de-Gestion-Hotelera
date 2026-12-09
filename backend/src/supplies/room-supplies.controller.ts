import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import { QuantityDto } from './dto/quantity.dto';
import { SetStockDto } from './dto/set-stock.dto';
import {
  type ConsumeResult,
  type LowStockAlert,
  RoomSuppliesService,
  type StockLevel,
} from './room-supplies.service';

@Controller('rooms/:roomId/supplies')
@Roles(Role.ADMIN, Role.RECEPTIONIST)
export class RoomSuppliesController {
  constructor(private readonly supplies: RoomSuppliesService) {}

  @Get()
  list(@Param('roomId', ParseUUIDPipe) roomId: string): Promise<StockLevel[]> {
    return this.supplies.listForRoom(roomId);
  }

  /** Conteo de inventario: fija cantidad y umbral. Solo administración. */
  @Put(':itemId')
  @Roles(Role.ADMIN)
  setStock(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: SetStockDto,
  ): Promise<StockLevel> {
    return this.supplies.setStock(roomId, itemId, dto);
  }

  @Post(':itemId/restock')
  @HttpCode(200)
  restock(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: QuantityDto,
  ): Promise<StockLevel> {
    return this.supplies.restock(roomId, itemId, dto.quantity);
  }

  @Post(':itemId/consume')
  @HttpCode(200)
  consume(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: QuantityDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<ConsumeResult> {
    return this.supplies.consume(roomId, itemId, dto.quantity, actor);
  }
}

@Controller('supplies')
@Roles(Role.ADMIN, Role.RECEPTIONIST)
export class SupplyAlertsController {
  constructor(private readonly supplies: RoomSuppliesService) {}

  /** Habitaciones y artículos con existencias en o por debajo del umbral. */
  @Get('low-stock')
  lowStock(): Promise<LowStockAlert[]> {
    return this.supplies.lowStock();
  }
}
