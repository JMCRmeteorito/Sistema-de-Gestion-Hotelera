import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { RoomStatus } from '../inventory/rooms/room-status.enum';
import { Room } from '../inventory/rooms/room.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { buildReceptionFixture, NOON, staff } from '../testing/reception-fixture';
import { RoomChange } from './room-change.entity';

type Fixture = Awaited<ReturnType<typeof buildReceptionFixture>>;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

describe('ReceptionService', () => {
  let f: Fixture;

  beforeEach(async () => {
    f = await buildReceptionFixture();
  });

  const setRoomStatus = async (id: string, status: RoomStatus) => {
    const repo = f.db.repo(Room);
    const room = (await repo.findOne({ where: { id } })) as Room;
    room.status = status;
    await repo.save(room);
  };

  describe('check-in', () => {
    it('registra la llegada: reserva EN_CURSO y habitación OCUPADA', async () => {
      const res = await f.reserve();
      const result = await f.reception.checkIn(res.id, staff, NOON);

      expect(result.status).toBe(ReservationStatus.CHECKED_IN);
      expect((await f.reload(res.id))?.status).toBe(ReservationStatus.CHECKED_IN);
      expect(await f.roomStatus(f.r101.id)).toBe(RoomStatus.OCCUPIED);
    });

    it('usa el día del hotel y no el de UTC (llegada a las 10 p. m. de Bogotá)', async () => {
      const res = await f.reserve({ checkIn: '2026-12-10', checkOut: '2026-12-11' });
      const late = new Date('2026-12-11T03:00:00Z'); // 22:00 del 10 de dic en Bogotá
      await expect(f.reception.checkIn(res.id, staff, late)).resolves.toMatchObject({
        status: ReservationStatus.CHECKED_IN,
      });
    });

    it('solo permite check-in de reservas CONFIRMADAS', async () => {
      const pending = await f.reserve({ status: ReservationStatus.PENDING });
      await expect(f.reception.checkIn(pending.id, staff, NOON)).rejects.toThrow(ConflictException);
      const cancelled = await f.reserve({ status: ReservationStatus.CANCELLED, roomId: f.r102.id });
      await expect(f.reception.checkIn(cancelled.id, staff, NOON)).rejects.toThrow(
        ConflictException,
      );
    });

    it('rechaza llegadas anticipadas y reservas vencidas', async () => {
      const future = await f.reserve({ checkIn: '2026-12-20', checkOut: '2026-12-22' });
      await expect(f.reception.checkIn(future.id, staff, NOON)).rejects.toThrow(
        BadRequestException,
      );
      const expired = await f.reserve({
        checkIn: '2026-12-01',
        checkOut: '2026-12-05',
        roomId: f.r102.id,
      });
      await expect(f.reception.checkIn(expired.id, staff, NOON)).rejects.toThrow('ya venció');
    });

    it.each([RoomStatus.CLEANING, RoomStatus.MAINTENANCE, RoomStatus.OCCUPIED])(
      'no permite el check-in si la habitación está %s y no cambia nada',
      async (status) => {
        const res = await f.reserve();
        await setRoomStatus(f.r101.id, status);
        await expect(f.reception.checkIn(res.id, staff, NOON)).rejects.toThrow(ConflictException);
        expect((await f.reload(res.id))?.status).toBe(ReservationStatus.CONFIRMED);
        expect(await f.roomStatus(f.r101.id)).toBe(status);
      },
    );

    it('lanza 404 si la reserva no existe', async () => {
      await expect(f.reception.checkIn(UNKNOWN_ID, staff, NOON)).rejects.toThrow(NotFoundException);
    });
  });

  describe('check-out', () => {
    it('finaliza la estadía, deja la habitación en limpieza y devuelve la cuenta definitiva', async () => {
      const res = await f.reserve({ status: ReservationStatus.CHECKED_IN });
      await setRoomStatus(f.r101.id, RoomStatus.OCCUPIED);

      const { reservation, account } = await f.reception.checkOut(res.id, staff, NOON);

      expect(reservation.status).toBe(ReservationStatus.COMPLETED);
      expect(await f.roomStatus(f.r101.id)).toBe(RoomStatus.CLEANING);
      expect(account).toMatchObject({ provisional: false, total: 300000 });
    });

    it('exige que la estadía esté EN_CURSO', async () => {
      const res = await f.reserve();
      await expect(f.reception.checkOut(res.id, staff, NOON)).rejects.toThrow(ConflictException);
    });
  });

  describe('cambio de habitación', () => {
    let stay: Awaited<ReturnType<Fixture['reserve']>>;

    beforeEach(async () => {
      stay = await f.reserve({ status: ReservationStatus.CHECKED_IN });
      await setRoomStatus(f.r101.id, RoomStatus.OCCUPIED);
    });

    it('mueve al huésped, deja la anterior en limpieza y guarda el historial', async () => {
      const { reservation, change } = await f.reception.changeRoom(
        stay.id,
        { newRoomId: f.r102.id, reason: '  Ruido en el pasillo ' },
        staff,
        NOON,
      );

      expect(reservation.roomId).toBe(f.r102.id);
      expect(await f.roomStatus(f.r101.id)).toBe(RoomStatus.CLEANING);
      expect(await f.roomStatus(f.r102.id)).toBe(RoomStatus.OCCUPIED);
      expect(change).toMatchObject({
        fromRoomNumber: '101',
        toRoomNumber: '102',
        reason: 'Ruido en el pasillo',
        oldRoomStatus: RoomStatus.CLEANING,
        changedBy: staff.id,
      });
      expect(await f.db.repo(RoomChange).find()).toHaveLength(1);
    });

    it('puede dejar la habitación anterior en mantenimiento y registrar sin motivo', async () => {
      const { change } = await f.reception.changeRoom(
        stay.id,
        { newRoomId: f.r102.id, oldRoomStatus: RoomStatus.MAINTENANCE },
        staff,
        NOON,
      );
      expect(await f.roomStatus(f.r101.id)).toBe(RoomStatus.MAINTENANCE);
      expect(change.reason).toBeNull();
    });

    it('rechaza cambiar a la misma habitación', async () => {
      await expect(
        f.reception.changeRoom(stay.id, { newRoomId: f.r101.id }, staff, NOON),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza una habitación que no está disponible', async () => {
      await setRoomStatus(f.r102.id, RoomStatus.MAINTENANCE);
      await expect(
        f.reception.changeRoom(stay.id, { newRoomId: f.r102.id }, staff, NOON),
      ).rejects.toThrow(ConflictException);
    });

    it('rechaza una habitación sin capacidad suficiente', async () => {
      const couple = await f.reserve({
        status: ReservationStatus.CHECKED_IN,
        roomId: f.r201.id,
        guests: 2,
      });
      await setRoomStatus(f.r201.id, RoomStatus.OCCUPIED);
      await expect(
        f.reception.changeRoom(couple.id, { newRoomId: f.r102.id }, staff, NOON),
      ).rejects.toThrow('capacidad para 1 huésped y');
    });

    it('rechaza una habitación con otra reserva en las fechas restantes', async () => {
      await f.reserve({ roomId: f.r102.id, checkIn: '2026-12-12', checkOut: '2026-12-14' });
      await expect(
        f.reception.changeRoom(stay.id, { newRoomId: f.r102.id }, staff, NOON),
      ).rejects.toThrow('otra reserva');
    });

    it('permite una habitación cuya reserva ya terminó o empieza después de la salida', async () => {
      await f.reserve({ roomId: f.r102.id, checkIn: '2026-12-01', checkOut: '2026-12-05' });
      await f.reserve({
        roomId: f.r102.id,
        checkIn: '2026-12-13',
        checkOut: '2026-12-15',
        status: ReservationStatus.CANCELLED,
      });
      await expect(
        f.reception.changeRoom(stay.id, { newRoomId: f.r102.id }, staff, NOON),
      ).resolves.toBeDefined();
    });

    it('exige estadía EN_CURSO y habitación existente', async () => {
      const waiting = await f.reserve({ roomId: f.r102.id });
      await expect(
        f.reception.changeRoom(waiting.id, { newRoomId: f.r201.id }, staff, NOON),
      ).rejects.toThrow(ConflictException);
      await expect(
        f.reception.changeRoom(stay.id, { newRoomId: UNKNOWN_ID }, staff, NOON),
      ).rejects.toThrow(NotFoundException);
    });
  });

  it('PATCH de estado no permite saltarse el check-in ni el check-out', async () => {
    const res = await f.reserve();
    await expect(
      f.reservations.updateStatus(res.id, ReservationStatus.CHECKED_IN, staff),
    ).rejects.toThrow('check-in');
    await expect(
      f.reservations.updateStatus(res.id, ReservationStatus.COMPLETED, staff),
    ).rejects.toThrow(BadRequestException);
    expect((await f.reload(res.id))?.status).toBe(ReservationStatus.CONFIRMED);
  });
});
