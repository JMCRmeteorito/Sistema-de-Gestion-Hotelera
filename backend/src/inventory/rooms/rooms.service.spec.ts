import { ConflictException, NotFoundException } from '@nestjs/common';
import { RoomsService } from './rooms.service';
import { RoomTypesService } from '../room-types/room-types.service';
import { RoomStatus } from './room-status.enum';

describe('RoomsService', () => {
  let types: RoomTypesService;
  let rooms: RoomsService;
  let typeId: string;

  beforeEach(() => {
    types = new RoomTypesService();
    rooms = new RoomsService(types);
    typeId = types.create({ name: 'Sencilla', capacity: 1, basePrice: 100 }).id;
  });

  it('crea la habitación como DISPONIBLE por defecto', () => {
    const r = rooms.create({ number: '101', floor: 1, typeId });
    expect(r.status).toBe(RoomStatus.AVAILABLE);
  });

  it('respeta el estado enviado al crear', () => {
    const r = rooms.create({ number: '102', floor: 1, typeId, status: RoomStatus.MAINTENANCE });
    expect(r.status).toBe(RoomStatus.MAINTENANCE);
  });

  it('rechaza números duplicados', () => {
    rooms.create({ number: '101', floor: 1, typeId });
    expect(() => rooms.create({ number: '101', floor: 1, typeId })).toThrow(ConflictException);
  });

  it('rechaza tipos inexistentes', () => {
    expect(() =>
      rooms.create({ number: '103', floor: 1, typeId: '00000000-0000-4000-8000-000000000000' }),
    ).toThrow(NotFoundException);
  });

  it('cambia el estado operativo', () => {
    const r = rooms.create({ number: '101', floor: 1, typeId });
    expect(rooms.updateStatus(r.id, RoomStatus.CLEANING).status).toBe(RoomStatus.CLEANING);
  });

  it('filtra por estado y por tipo', () => {
    const a = rooms.create({ number: '101', floor: 1, typeId });
    rooms.create({ number: '102', floor: 1, typeId, status: RoomStatus.OCCUPIED });
    expect(rooms.findAll({ status: RoomStatus.AVAILABLE })).toEqual([a]);
    expect(rooms.findAll({ typeId })).toHaveLength(2);
    expect(rooms.countByType(typeId)).toBe(2);
  });

  it('actualiza número y tipo validando duplicados', () => {
    rooms.create({ number: '101', floor: 1, typeId });
    const b = rooms.create({ number: '102', floor: 1, typeId });
    expect(() => rooms.update(b.id, { number: '101' })).toThrow(ConflictException);
    expect(rooms.update(b.id, { number: '102', floor: 2, typeId }).floor).toBe(2);
    expect(rooms.update(b.id, { number: '103' }).number).toBe('103');
  });

  it('elimina y luego lanza 404', () => {
    const r = rooms.create({ number: '101', floor: 1, typeId });
    rooms.remove(r.id);
    expect(() => rooms.findOne(r.id)).toThrow(NotFoundException);
  });
});