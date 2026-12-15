import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { In } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Role } from '../src/auth/role.enum';
import { Room } from '../src/inventory/rooms/room.entity';
import { RoomChange } from '../src/reception/room-change.entity';
import { Reservation } from '../src/reservations/reservation.entity';
import { ReservationCharge } from '../src/supplies/reservation-charge.entity';
import { UsersService } from '../src/users/users.service';

// Levantar la app con migraciones puede tardar más que el timeout por defecto de Jest.
jest.setTimeout(60000);

/**
 * RF-09: dos reservas simultáneas sobre la misma habitación y fechas.
 * Solo una puede crearse; la otra debe responder 409. Requiere una base
 * PostgreSQL real (DATABASE_URL): el bloqueo SELECT ... FOR UPDATE solo se
 * puede demostrar contra la base de datos, no con repositorios en memoria.
 */
describe('RF-09 concurrencia de reservas (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let token: string;
  let roomId: string;

  const payload = { checkIn: '2099-03-10', checkOut: '2099-03-12', guests: 1 };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    dataSource = app.get(DataSource);

    const email = 'concurrencia-e2e@hotel.local';
    const password = 'ClaveSegura123!';
    const users = app.get(UsersService);
    if (!(await users.findByEmail(email))) {
      await users.create({
        email,
        password,
        fullName: 'Recepción E2E',
        role: Role.RECEPTIONIST,
      });
    }
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    token = login.body.accessToken as string;

    const rooms = await dataSource.getRepository(Room).find({ order: { number: 'ASC' } });
    roomId = rooms[0].id;

    // Deja la habitación libre de reservas previas para que la prueba sea repetible.
    // room_changes y reservation_charges referencian la reserva: se borran primero.
    const previous = await dataSource.getRepository(Reservation).find({
      where: { roomId },
      select: { id: true },
    });
    const previousIds = previous.map((r) => r.id);
    if (previousIds.length > 0) {
      await dataSource.getRepository(RoomChange).delete({ reservationId: In(previousIds) });
      await dataSource
        .getRepository(ReservationCharge)
        .delete({ reservationId: In(previousIds) });
    }
    await dataSource.getRepository(Reservation).delete({ roomId });
  });

  afterAll(async () => {
    await app.close();
  });

  it('dos POST /reservations simultáneos: solo uno responde 201 y queda una sola reserva', async () => {
    const post = () =>
      request(app.getHttpServer())
        .post('/reservations')
        .set('Authorization', `Bearer ${token}`)
        .send({ roomId, ...payload });

    const [first, second] = await Promise.all([post(), post()]);

    const statuses = [first.status, second.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const winner = first.status === 201 ? first : second;
    expect(winner.body.status).toBe('CONFIRMADA');

    const persisted = await dataSource.getRepository(Reservation).count({
      where: { roomId, checkIn: payload.checkIn, checkOut: payload.checkOut },
    });
    expect(persisted).toBe(1);
  });
});
