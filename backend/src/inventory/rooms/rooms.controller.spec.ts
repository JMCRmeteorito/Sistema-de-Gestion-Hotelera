import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';
import { RoomTypesService } from '../room-types/room-types.service';
import { RoomStatus } from './room-status.enum';

describe('RoomsController', () => {
  let controller: RoomsController;
  let typeId: string;

  beforeEach(() => {
    const types = new RoomTypesService();
    controller = new RoomsController(new RoomsService(types));
    typeId = types.create({ name: 'Sencilla', capacity: 1, basePrice: 100 }).id;
  });

  it('crea, consulta, actualiza y elimina habitaciones', () => {
    const r = controller.create({ number: '101', floor: 1, typeId });
    expect(controller.findOne(r.id)).toEqual(r);
    expect(controller.update(r.id, { floor: 2 }).floor).toBe(2);
    controller.remove(r.id);
    expect(controller.findAll()).toEqual([]);
  });

  it('cambia el estado y filtra por estado y tipo', () => {
    const r = controller.create({ number: '101', floor: 1, typeId });
    controller.updateStatus(r.id, { status: RoomStatus.CLEANING });
    expect(controller.findAll(RoomStatus.CLEANING, typeId)).toHaveLength(1);
    expect(controller.findAll(RoomStatus.AVAILABLE)).toHaveLength(0);
  });
});