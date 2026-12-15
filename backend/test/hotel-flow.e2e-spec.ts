import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { Role } from '../src/auth/role.enum';
import { hotelToday } from '../src/common/hotel-date';
import { RoomStatus } from '../src/inventory/rooms/room-status.enum';
import { SupplyCategory } from '../src/supplies/supply-category.enum';
import { UsersService } from '../src/users/users.service';

// Levantar la app con migraciones puede tardar más que el timeout por defecto de Jest.
jest.setTimeout(60000);

/** Suma `days` a una fecha YYYY-MM-DD (aritmética en UTC, sin zonas horarias). */
function addDays(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

interface TokenPair {
  admin: string;
  receptionist: string;
  guest: string;
}

/**
 * Pruebas e2e de punta a punta del sistema hotelero: recorren el flujo completo
 * (observabilidad → autenticación → catálogo → inventario → disponibilidad →
 * reservas → recepción → suministros → panel admin) contra la API real y una
 * base PostgreSQL con migraciones (DATABASE_URL).
 */
describe('HotelBahía flujo completo (e2e)', () => {
  let app: INestApplication<App>;
  let tokens: TokenPair;
  let simpleTypeId: string;
  let simpleRoomIds: string[];
  let adminCreatedTypeId: string;
  let adminCreatedRoomId: string;
  let receptionReservationId: string;
  let receptionRoomId: string;
  let changeRoomReservationId: string;
  let supplyItemId: string;

  const today = hotelToday();
  const checkIn = today;
  const checkOut = addDays(today, 3);
  const futureIn = addDays(today, 30);
  const futureOut = addDays(today, 32);
  const suffix = Date.now().toString(36);

  async function login(email: string, password: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    return res.body.accessToken as string;
  }

  const auth = (token?: string) => {
    const call = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string) => {
      let req = request(app.getHttpServer())[method](path);
      if (token) req = req.set('Authorization', `Bearer ${token}`);
      return req;
    };
    return {
      get: (path: string) => call('get', path),
      post: (path: string) => call('post', path),
      patch: (path: string) => call('patch', path),
      put: (path: string) => call('put', path),
      delete: (path: string) => call('delete', path),
    };
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    const users = app.get(UsersService);
    const password = 'ClaveSegura123!';
    const accounts: Array<[string, Role]> = [
      [`e2e-admin-${suffix}@hotel.local`, Role.ADMIN],
      [`e2e-recep-${suffix}@hotel.local`, Role.RECEPTIONIST],
      [`e2e-guest-${suffix}@hotel.local`, Role.GUEST],
    ];
    for (const [email, role] of accounts) {
      if (!(await users.findByEmail(email))) {
        await users.create({ email, password, fullName: `E2E ${role}`, role });
      }
    }

    tokens = {
      admin: await login(accounts[0][0], password),
      receptionist: await login(accounts[1][0], password),
      guest: await login(accounts[2][0], password),
    };

    // Tipo y habitaciones propios de la suite: así las pruebas son repetibles
    // sin depender del estado que dejen otras suites o ejecuciones previas.
    const type = await auth(tokens.admin)
      .post('/room-types')
      .send({
        name: `E2E-FLOW-${suffix}`,
        description: 'Tipo exclusivo de la suite e2e de flujo completo',
        capacity: 2,
        basePrice: 150000,
        amenities: ['WiFi'],
      })
      .expect(201);
    simpleTypeId = type.body.id;

    simpleRoomIds = [];
    for (let i = 1; i <= 5; i++) {
      const room = await auth(tokens.admin)
        .post('/rooms')
        .send({ number: `EF${suffix}-${i}`, floor: 9, typeId: simpleTypeId })
        .expect(201);
      simpleRoomIds.push(room.body.id);
    }
    expect(simpleRoomIds.length).toBeGreaterThanOrEqual(5);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('observabilidad y rutas públicas', () => {
    it('GET /health responde estado del servicio', async () => {
      const res = await auth().get('/health').expect(200);
      expect(res.body).toBeDefined();
    });

    it('GET /version responde versión y commit', async () => {
      const res = await auth().get('/version').expect(200);
      expect(res.body).toHaveProperty('version');
    });

    it('GET /metrics expone métricas en formato prometheus', async () => {
      const res = await auth().get('/metrics').expect(200);
      expect(res.text).toContain('#');
    });

    it('GET / es público y responde Hello World', async () => {
      await auth().get('/').expect(200).expect('Hello World!');
    });
  });

  describe('autenticación', () => {
    it('POST /auth/register crea un usuario invitado', async () => {
      const res = await auth()
        .post('/auth/register')
        .send({
          email: `e2e-registro-${suffix}@hotel.local`,
          password: 'ClaveSegura123!',
          fullName: 'Registro E2E',
        })
        .expect(201);
      expect(res.body.email).toBe(`e2e-registro-${suffix}@hotel.local`);
      expect(res.body.role).toBe(Role.GUEST);
    });

    it('POST /auth/login con contraseña incorrecta responde 401', async () => {
      await auth()
        .post('/auth/login')
        .send({ email: `e2e-guest-${suffix}@hotel.local`, password: 'mala-clave' })
        .expect(401);
    });

    it('GET /auth/me devuelve el usuario del token', async () => {
      const res = await auth(tokens.admin).get('/auth/me').expect(200);
      expect(res.body.email).toBe(`e2e-admin-${suffix}@hotel.local`);
      expect(res.body.role).toBe(Role.ADMIN);
    });
  });

  describe('catálogo público', () => {
    it('GET /catalog lista habitaciones con tipo y precio', async () => {
      const res = await auth().get('/catalog').expect(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThan(0);
      expect(res.body[0]).toHaveProperty('typeName');
    });

    it('GET /catalog/:id devuelve una habitación', async () => {
      const list = await auth().get('/catalog').expect(200);
      const res = await auth().get(`/catalog/${list.body[0].id}`).expect(200);
      expect(res.body.id).toBe(list.body[0].id);
    });

    it('GET /catalog/:id con id inválido responde 400', async () => {
      await auth().get('/catalog/no-es-uuid').expect(400);
    });

    it('GET /catalog filtra por fechas y huéspedes', async () => {
      const res = await auth()
        .get('/catalog')
        .query({ checkIn: futureIn, checkOut: futureOut, guests: 1 })
        .expect(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('inventario (administración)', () => {
    it('POST /room-types crea un tipo de habitación', async () => {
      const res = await auth(tokens.admin)
        .post('/room-types')
        .send({
          name: `E2E-${suffix}`,
          description: 'Tipo creado por la suite e2e',
          capacity: 2,
          basePrice: 99000,
          amenities: ['WiFi'],
        })
        .expect(201);
      adminCreatedTypeId = res.body.id;
      expect(res.body.name).toBe(`E2E-${suffix}`);
    });

    it('recepción no puede crear tipos de habitación (403)', async () => {
      await auth(tokens.receptionist)
        .post('/room-types')
        .send({ name: 'Prohibido', capacity: 1, basePrice: 1 })
        .expect(403);
    });

    it('GET /room-types y GET /room-types/:id listan y consultan', async () => {
      const list = await auth(tokens.receptionist).get('/room-types').expect(200);
      expect(list.body.some((t: { id: string }) => t.id === adminCreatedTypeId)).toBe(true);
      const one = await auth(tokens.receptionist)
        .get(`/room-types/${adminCreatedTypeId}`)
        .expect(200);
      expect(one.body.capacity).toBe(2);
    });

    it('PATCH /room-types/:id actualiza el tipo', async () => {
      const res = await auth(tokens.admin)
        .patch(`/room-types/${adminCreatedTypeId}`)
        .send({ basePrice: 105000 })
        .expect(200);
      expect(res.body.basePrice).toBe(105000);
    });

    it('POST /rooms crea una habitación del tipo', async () => {
      const res = await auth(tokens.admin)
        .post('/rooms')
        .send({
          number: `9${suffix.slice(-3)}`,
          floor: 9,
          typeId: adminCreatedTypeId,
        })
        .expect(201);
      adminCreatedRoomId = res.body.id;
      expect(res.body.number).toBe(`9${suffix.slice(-3)}`);
    });

    it('PATCH /rooms/:id/status cambia el estado y GET /rooms/:id lo refleja', async () => {
      await auth(tokens.receptionist)
        .patch(`/rooms/${adminCreatedRoomId}/status`)
        .send({ status: RoomStatus.CLEANING })
        .expect(200);
      const room = await auth(tokens.receptionist)
        .get(`/rooms/${adminCreatedRoomId}`)
        .expect(200);
      expect(room.body.status).toBe(RoomStatus.CLEANING);
      await auth(tokens.receptionist)
        .patch(`/rooms/${adminCreatedRoomId}/status`)
        .send({ status: RoomStatus.AVAILABLE })
        .expect(200);
    });

    it('DELETE /rooms/:id elimina la habitación y DELETE /room-types/:id el tipo', async () => {
      await auth(tokens.admin).delete(`/rooms/${adminCreatedRoomId}`).expect(204);
      await auth(tokens.admin).delete(`/room-types/${adminCreatedTypeId}`).expect(204);
      await auth(tokens.admin).get(`/room-types/${adminCreatedTypeId}`).expect(404);
    });
  });

  describe('disponibilidad', () => {
    it('GET /availability/rooms es público y lista habitaciones libres', async () => {
      const res = await auth()
        .get('/availability/rooms')
        .query({ checkIn: futureIn, checkOut: futureOut, guests: 1 })
        .expect(200);
      expect(res.body).toHaveProperty('rooms');
      expect(Array.isArray(res.body.rooms)).toBe(true);
    });

    it('GET /availability/calendar exige sesión de recepción o admin', async () => {
      const query = { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };
      await auth().get('/availability/calendar').query(query).expect(401);
      const res = await auth(tokens.receptionist)
        .get('/availability/calendar')
        .query(query)
        .expect(200);
      expect(res.body).toBeDefined();
    });
  });

  describe('reservas', () => {
    it('GET /reservations/quote cotiza noches y total', async () => {
      const res = await auth()
        .get('/reservations/quote')
        .query({ roomId: simpleRoomIds[0], checkIn: futureIn, checkOut: futureOut })
        .expect(200);
      expect(res.body.nights).toBe(2);
      expect(res.body.totalAmount).toBeGreaterThan(0);
    });

    it('POST /reservations crea una reserva CONFIRMADA para recepción', async () => {
      const res = await auth(tokens.receptionist)
        .post('/reservations')
        .send({
          roomId: simpleRoomIds[0],
          checkIn,
          checkOut,
          guests: 1,
          guestName: 'Huésped Recepción',
        })
        .expect(201);
      receptionReservationId = res.body.id;
      receptionRoomId = res.body.roomId;
      expect(res.body.status).toBe('CONFIRMADA');
      expect(res.body.code).toMatch(/^BAH-/);
    });

    it('POST /reservations con solapamiento en la misma habitación responde 409', async () => {
      await auth(tokens.receptionist)
        .post('/reservations')
        .send({
          roomId: simpleRoomIds[0],
          checkIn: addDays(today, 1),
          checkOut: addDays(today, 4),
          guests: 1,
        })
        .expect(409);
    });

    it('POST /reservations con checkIn en el pasado responde 400', async () => {
      await auth(tokens.receptionist)
        .post('/reservations')
        .send({
          roomId: simpleRoomIds[1],
          checkIn: addDays(today, -5),
          checkOut: addDays(today, -3),
          guests: 1,
        })
        .expect(400);
    });

    it('POST /reservations como huésped crea reserva PENDIENTE', async () => {
      const res = await auth(tokens.guest)
        .post('/reservations')
        .send({
          roomId: simpleRoomIds[1],
          checkIn: futureIn,
          checkOut: futureOut,
          guests: 1,
          guestName: 'Huésped E2E',
        })
        .expect(201);
      expect(res.body.status).toBe('PENDIENTE');
    });

    it('GET /reservations lista y filtra por estado', async () => {
      const all = await auth(tokens.receptionist).get('/reservations').expect(200);
      expect(all.body.some((r: { id: string }) => r.id === receptionReservationId)).toBe(true);
      const filtered = await auth(tokens.receptionist)
        .get('/reservations')
        .query({ status: 'CONFIRMADA' })
        .expect(200);
      expect(filtered.body.every((r: { status: string }) => r.status === 'CONFIRMADA')).toBe(true);
    });

    it('GET /reservations/:id devuelve la reserva', async () => {
      const res = await auth(tokens.receptionist)
        .get(`/reservations/${receptionReservationId}`)
        .expect(200);
      expect(res.body.id).toBe(receptionReservationId);
    });

    it('un huésped no puede consultar la reserva de otro usuario (403)', async () => {
      await auth(tokens.guest)
        .get(`/reservations/${receptionReservationId}`)
        .expect(403);
    });

    it('PATCH /reservations/:id/status rechaza una transición inválida', async () => {
      await auth(tokens.receptionist)
        .patch(`/reservations/${receptionReservationId}/status`)
        .send({ status: 'FINALIZADA' })
        .expect(400);
    });

    it('PATCH /reservations/:id/status con CANCELADA cancela la reserva', async () => {
      const res = await auth(tokens.receptionist)
        .patch(`/reservations/${receptionReservationId}/status`)
        .send({ status: 'CANCELADA' })
        .expect(200);
      expect(res.body.status).toBe('CANCELADA');
    });
  });

  describe('recepción y cuenta de hospedaje', () => {
    beforeAll(async () => {
      // Reserva CONFIRMADA que empieza hoy para poder hacer check-in.
      const res = await auth(tokens.receptionist)
        .post('/reservations')
        .send({
          roomId: simpleRoomIds[2],
          checkIn,
          checkOut,
          guests: 1,
          guestName: 'Huésped Recepción',
        })
        .expect(201);
      receptionReservationId = res.body.id;
      receptionRoomId = res.body.roomId;

      const second = await auth(tokens.receptionist)
        .post('/reservations')
        .send({
          roomId: simpleRoomIds[3],
          checkIn,
          checkOut,
          guests: 1,
          guestName: 'Huésped Cambio',
        })
        .expect(201);
      changeRoomReservationId = second.body.id;
    });

    it('POST /reservations/:id/check-in marca EN_CURSO y ocupa la habitación', async () => {
      const res = await auth(tokens.receptionist)
        .post(`/reservations/${receptionReservationId}/check-in`)
        .expect(200);
      expect(res.body.status).toBe('EN_CURSO');
      const room = await auth(tokens.receptionist)
        .get(`/rooms/${receptionRoomId}`)
        .expect(200);
      expect(room.body.status).toBe(RoomStatus.OCCUPIED);
    });

    it('GET /reservations/:id/account devuelve la cuenta en JSON', async () => {
      const res = await auth(tokens.receptionist)
        .get(`/reservations/${receptionReservationId}/account`)
        .expect(200);
      expect(res.body.reservationCode).toBeDefined();
    });

    it('GET /reservations/:id/account/pdf devuelve un PDF', async () => {
      const res = await auth(tokens.receptionist)
        .get(`/reservations/${receptionReservationId}/account/pdf`)
        .expect(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.body.length).toBeGreaterThan(100);
    });

    it('inventario de la habitación: fijar stock, consumir y consultar cargos', async () => {
      // Las habitaciones nuevas no tienen filas de stock: se fija una primero.
      const items = await auth(tokens.receptionist).get('/supply-items').expect(200);
      const itemId = items.body[0].id as string;
      await auth(tokens.admin)
        .put(`/rooms/${receptionRoomId}/supplies/${itemId}`)
        .send({ quantity: 5, minQuantity: 1 })
        .expect(200);

      const stock = await auth(tokens.receptionist)
        .get(`/rooms/${receptionRoomId}/supplies`)
        .expect(200);
      expect(stock.body.length).toBeGreaterThan(0);

      await auth(tokens.receptionist)
        .post(`/rooms/${receptionRoomId}/supplies/${itemId}/consume`)
        .send({ quantity: 1 })
        .expect(200);

      const charges = await auth(tokens.receptionist)
        .get(`/reservations/${receptionReservationId}/charges`)
        .expect(200);
      expect(charges.body).toBeDefined();
    });

    it('GET /supplies/low-stock lista alertas de inventario', async () => {
      const res = await auth(tokens.receptionist).get('/supplies/low-stock').expect(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('POST /reservations/:id/check-out finaliza la reserva y libera la habitación', async () => {
      const res = await auth(tokens.receptionist)
        .post(`/reservations/${receptionReservationId}/check-out`)
        .expect(200);
      expect(res.body.reservation.status).toBe('FINALIZADA');
    });

    it('POST /reservations/:id/change-room mueve una estancia en curso', async () => {
      await auth(tokens.receptionist)
        .post(`/reservations/${changeRoomReservationId}/check-in`)
        .expect(200);
      const rooms = await auth(tokens.receptionist)
        .get('/rooms')
        .query({ status: RoomStatus.AVAILABLE, typeId: simpleTypeId })
        .expect(200);
      const target = rooms.body.find((r: { id: string }) => r.id !== receptionRoomId);
      expect(target).toBeDefined();
      const res = await auth(tokens.receptionist)
        .post(`/reservations/${changeRoomReservationId}/change-room`)
        .send({ newRoomId: target.id, reason: 'Solicitud del huésped' })
        .expect(200);
      expect(res.body).toBeDefined();
      await auth(tokens.receptionist)
        .post(`/reservations/${changeRoomReservationId}/check-out`)
        .expect(200);
    });
  });

  describe('suministros (inventario)', () => {
    it('POST /supply-items crea un artículo (admin)', async () => {
      const res = await auth(tokens.admin)
        .post('/supply-items')
        .send({
          name: `Articulo-E2E-${suffix}`,
          category: SupplyCategory.MINIBAR,
          unitPrice: 5000,
        })
        .expect(201);
      supplyItemId = res.body.id;
      expect(res.body.name).toBe(`Articulo-E2E-${suffix}`);
    });

    it('recepción no puede crear artículos de suministro (403)', async () => {
      await auth(tokens.receptionist)
        .post('/supply-items')
        .send({ name: 'Prohibido', category: SupplyCategory.KITS })
        .expect(403);
    });

    it('GET /supply-items lista artículos para recepción', async () => {
      const res = await auth(tokens.receptionist).get('/supply-items').expect(200);
      expect(res.body.some((i: { id: string }) => i.id === supplyItemId)).toBe(true);
    });

    it('PATCH /supply-items/:id actualiza precio', async () => {
      const res = await auth(tokens.admin)
        .patch(`/supply-items/${supplyItemId}`)
        .send({ unitPrice: 7500 })
        .expect(200);
      expect(res.body.unitPrice).toBe(7500);
    });

    it('PUT /rooms/:roomId/supplies/:itemId fija el stock (admin)', async () => {
      await auth(tokens.admin)
        .put(`/rooms/${simpleRoomIds[4]}/supplies/${supplyItemId}`)
        .send({ quantity: 10, minQuantity: 3 })
        .expect(200);
    });

    it('POST /rooms/:roomId/supplies/:itemId/restock repone existencias', async () => {
      const res = await auth(tokens.receptionist)
        .post(`/rooms/${simpleRoomIds[4]}/supplies/${supplyItemId}/restock`)
        .send({ quantity: 5 })
        .expect(200);
      expect(res.body.quantity).toBe(15);
    });
  });

  describe('panel de administración y usuarios', () => {
    it('GET /admin/daily-occupancy devuelve ocupación del mes', async () => {
      const res = await auth(tokens.admin)
        .get('/admin/daily-occupancy')
        .query({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) })
        .expect(200);
      expect(res.body).toBeDefined();
    });

    it('GET /admin/monthly-income devuelve ingresos del año', async () => {
      const res = await auth(tokens.admin)
        .get('/admin/monthly-income')
        .query({ year: Number(today.slice(0, 4)) })
        .expect(200);
      expect(res.body).toBeDefined();
    });

    it('GET /admin/reservations-by-status cuenta reservas por estado', async () => {
      const res = await auth(tokens.admin)
        .get('/admin/reservations-by-status')
        .expect(200);
      expect(res.body).toBeDefined();
    });

    it('recepción no accede al panel admin (403)', async () => {
      await auth(tokens.receptionist)
        .get('/admin/daily-occupancy')
        .query({ year: 2026, month: 1 })
        .expect(403);
    });

    it('POST /users y GET /users solo para administración', async () => {
      const created = await auth(tokens.admin)
        .post('/users')
        .send({
          email: `e2e-admin-user-${suffix}@hotel.local`,
          password: 'ClaveSegura123!',
          fullName: 'Admin Extra',
          role: Role.RECEPTIONIST,
        })
        .expect(201);
      expect(created.body.role).toBe(Role.RECEPTIONIST);

      const list = await auth(tokens.admin).get('/users').expect(200);
      expect(list.body.length).toBeGreaterThan(0);

      await auth(tokens.receptionist).get('/users').expect(403);
      await auth(tokens.guest).get('/users').expect(403);
    });
  });
});
