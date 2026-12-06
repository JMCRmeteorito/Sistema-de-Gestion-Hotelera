import { NotFoundException } from '@nestjs/common';
import { RoomTypesService } from './room-types.service';

describe('RoomTypesService', () => {
  let service: RoomTypesService;

  beforeEach(() => {
    service = new RoomTypesService();
  });

  it('crea y lista tipos de habitación', () => {
    const type = service.create({ name: 'Sencilla', capacity: 1, basePrice: 100 });
    expect(type.id).toBeDefined();
    expect(service.findAll()).toEqual([type]);
  });

  it('busca un tipo por id', () => {
    const type = service.create({ name: 'Doble', capacity: 2, basePrice: 180 });
    expect(service.findOne(type.id)).toEqual(type);
  });

  it('lanza NotFoundException si el tipo no existe', () => {
    expect(() => service.findOne('no-existe')).toThrow(NotFoundException);
  });

  it('actualiza un tipo', () => {
    const type = service.create({ name: 'Doble', capacity: 2, basePrice: 180 });
    expect(service.update(type.id, { basePrice: 200 }).basePrice).toBe(200);
  });

  it('elimina un tipo y luego no lo encuentra', () => {
    const type = service.create({ name: 'Suite', capacity: 4, basePrice: 400 });
    service.remove(type.id);
    expect(() => service.findOne(type.id)).toThrow(NotFoundException);
  });
});