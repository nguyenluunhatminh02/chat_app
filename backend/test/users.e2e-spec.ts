import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { UsersController } from '../src/modules/users/users.controller';
import { UsersService } from '../src/modules/users/users.service';
import { PrismaService } from '../src/prisma/prisma.service';

const makePrismaStub = () => {
  const users: any[] = [];

  return {
    user: {
      create: jest.fn(({ data }) => {
        const id = `u-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const row = {
          id,
          createdAt: new Date(),
          updatedAt: new Date(),
          avatarUrl: null,
          ...data,
        };
        users.push(row);
        return Promise.resolve(row);
      }),
      findMany: jest.fn(() => Promise.resolve([...users])),
      findUnique: jest.fn(({ where }) =>
        Promise.resolve(
          users.find((u) => u.id === where.id || u.email === where.email) ||
            null,
        ),
      ),
      deleteMany: jest.fn(() => {
        users.length = 0;
        return Promise.resolve({ count: 0 });
      }),
    },
    $connect: jest.fn(),
    $disconnect: jest.fn(),
  } as any;
};

describe('UsersController (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof makePrismaStub>;

  beforeAll(async () => {
    prisma = makePrismaStub();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [UsersService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prisma.user.deleteMany();
  });

  describe('POST /users', () => {
    it('should create a user with valid data', async () => {
      const res = await request(app.getHttpServer() as never)
        .post('/users')
        .send({ email: 'alice@test.com', name: 'Alice' })
        .expect(201);

      expect(res.body).toHaveProperty('id');
      expect(res.body.email).toBe('alice@test.com');
      expect(res.body.name).toBe('Alice');
    });

    it('should create a user without optional name', async () => {
      const res = await request(app.getHttpServer() as never)
        .post('/users')
        .send({ email: 'bob@test.com' })
        .expect(201);

      expect(res.body.email).toBe('bob@test.com');
    });

    it('should reject invalid email', async () => {
      await request(app.getHttpServer() as never)
        .post('/users')
        .send({ email: 'not-an-email' })
        .expect(400);
    });

    it('should reject missing email', async () => {
      await request(app.getHttpServer() as never)
        .post('/users')
        .send({ name: 'No Email' })
        .expect(400);
    });
  });

  describe('GET /users', () => {
    it('should return empty array when no users', async () => {
      const res = await request(app.getHttpServer() as never)
        .get('/users')
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(0);
    });

    it('should return created users', async () => {
      await request(app.getHttpServer() as never)
        .post('/users')
        .send({ email: 'u1@test.com', name: 'User 1' });
      await request(app.getHttpServer() as never)
        .post('/users')
        .send({ email: 'u2@test.com', name: 'User 2' });

      const res = await request(app.getHttpServer() as never)
        .get('/users')
        .expect(200);

      expect(res.body.length).toBe(2);
    });
  });
});
