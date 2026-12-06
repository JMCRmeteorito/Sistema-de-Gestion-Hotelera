import { ConflictException } from '@nestjs/common';
import { RoomTypesController } from './room-types.controller';
import { RoomTypesService } from './room-types.service';
import { RoomsService } from '../rooms/rooms.service';

describe('RoomTypesController', () => {
  let controller: RoomTypesController;
  let rooms: RoomsService;
  let types: RoomTypesService;

  beforeEach(() => {
    types = new RoomTypesService();
    rooms = new RoomsService(types);
    controller = new RoomTypesController(types, rooms);
  });

  it('crea, lista, consulta y actualiza tipos', () => {
    const t = controller.create({ name: 'Sencilla', capacity: 1, basePrice: 100 });
    expect(controller.findAll()).toEqual([t]);
    expect(controller.findOne(t.id)).toEqual(t);
    expect(controller.update(t.id, { capacity: 2 }).capacity).toBe(2);
  });

  it('elimina un tipo sin habitaciones', () => {
    const t = controller.create({ name: 'Suite', capacity: 4, basePrice: 400 });
    controller.remove(t.id);
    expect(controller.findAll()).toEqual([]);
  });

  it('no elimina un tipo con habitaciones asociadas', () => {
    const t = controller.create({ name: 'Doble', capacity: 2, basePrice: 180 });
    rooms.create({ number: '101', floor: 1, typeId: t.id });
    expect(() => controller.remove(t.id)).toThrow(ConflictException);
  });
});