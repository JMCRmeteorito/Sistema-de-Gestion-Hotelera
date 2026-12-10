import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import { CreateSupplyItemDto } from './dto/create-supply-item.dto';
import { UpdateSupplyItemDto } from './dto/update-supply-item.dto';
import { SupplyItemsService } from './supply-items.service';

@Controller('supply-items')
export class SupplyItemsController {
  constructor(private readonly items: SupplyItemsService) {}

  @Post()
  @Roles(Role.ADMIN)
  create(@Body() dto: CreateSupplyItemDto) {
    return this.items.create(dto);
  }

  @Get()
  @Roles(Role.ADMIN, Role.RECEPTIONIST)
  findAll() {
    return this.items.findAll();
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSupplyItemDto) {
    return this.items.update(id, dto);
  }
}
