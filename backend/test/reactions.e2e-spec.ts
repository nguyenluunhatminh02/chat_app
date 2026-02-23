import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { ReactionsController } from '../src/modules/reactions/reactions.controller';
import { ReactionsService } from '../src/modules/reactions/reactions.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { MessagingGateway } from '../src/websockets/messaging.gateway';
import { BlocksService } from '../src/modules/blocks/blocks.service';

const makePrismaStub = () => {
  const messages: any[] = [];
  const reactions: any[] = [];
  const members: any[] = [];

  return {
    message: {
      findUnique: jest.fn(({ where }) =>
        Promise.resolve(messages.find((m) => m.id === where.id) || null),
      ),
      create: jest.fn(({ data }) => {
        const row = {
          id: `m-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          ...data,
        };
        messages.push(row);
        return Promise.resolve(row);
      }),
      deleteMany: jest.fn(() => {
        messages.length = 0;
        return Promise.resolve({ count: 0 });
      }),
    },
    reaction: {
      findUnique: jest.fn(({ where }) => {
        if (where?.messageId_userId_emoji) {
          const { messageId, userId, emoji } = where.messageId_userId_emoji;
          return Promise.resolve(
            reactions.find(
              (r) =>
                r.messageId === messageId &&
                r.userId === userId &&
                r.emoji === emoji,
            ) || null,
          );
        }
        return Promise.resolve(null);
      }),
      create: jest.fn(({ data }) => {
        const row = {
          id: `r-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          createdAt: new Date(),
          ...data,
        };
        reactions.push(row);
        return Promise.resolve(row);
      }),
      delete: jest.fn(({ where }) => {
        if (where?.messageId_userId_emoji) {
          const { messageId, userId, emoji } = where.messageId_userId_emoji;
          const idx = reactions.findIndex(
            (r) =>
              r.messageId === messageId &&
              r.userId === userId &&
              r.emoji === emoji,
          );
          if (idx >= 0) {
            const [removed] = reactions.splice(idx, 1);
            return Promise.resolve(removed);
          }
        }
        return Promise.resolve(null);
      }),
      findMany: jest.fn(({ where } = {}) => {
        let result = [...reactions];
        if (where?.messageId) {
          result = result.filter((r) => r.messageId === where.messageId);
        }
        return Promise.resolve(result);
      }),
      deleteMany: jest.fn(() => {
        reactions.length = 0;
        return Promise.resolve({ count: 0 });
      }),
    },
    conversationMember: {
      findUnique: jest.fn(({ where }) => {
        if (where?.conversationId_userId) {
          const { conversationId, userId } = where.conversationId_userId;
          return Promise.resolve(
            members.find(
              (m) => m.conversationId === conversationId && m.userId === userId,
            ) || null,
          );
        }
        return Promise.resolve(null);
      }),
      create: jest.fn(({ data }) => {
        const row = { id: `cm-${Date.now()}`, ...data };
        members.push(row);
        return Promise.resolve(row);
      }),
      deleteMany: jest.fn(() => {
        members.length = 0;
        return Promise.resolve({ count: 0 });
      }),
    },
    block: {
      findUnique: jest.fn(() => Promise.resolve(null)),
    },
    $connect: jest.fn(),
    $disconnect: jest.fn(),
  } as any;
};

describe('ReactionsController (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof makePrismaStub>;

  beforeAll(async () => {
    prisma = makePrismaStub();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [ReactionsController],
      providers: [
        ReactionsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: MessagingGateway,
          useValue: { emitToConversation: jest.fn() },
        },
        {
          provide: BlocksService,
          useValue: { isBlockedEither: jest.fn().mockResolvedValue(false) },
        },
      ],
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
    prisma.message.deleteMany();
    prisma.reaction.deleteMany();
    prisma.conversationMember.deleteMany();
  });

  describe('POST /reactions/toggle', () => {
    it('should add a reaction to a message', async () => {
      // Set up a message and membership
      const msg = await prisma.message.create({
        data: {
          conversationId: 'conv-1',
          content: 'hello',
          senderId: 'user-1',
        },
      });
      await prisma.conversationMember.create({
        data: { conversationId: 'conv-1', userId: 'user-1' },
      });

      const res = await request(app.getHttpServer() as never)
        .post('/reactions/toggle')
        .set('x-user-id', 'user-1')
        .send({ messageId: msg.id, emoji: '👍' })
        .expect(201);

      expect(res.body).toHaveProperty('added');
    });

    it('should reject reaction without messageId', async () => {
      await request(app.getHttpServer() as never)
        .post('/reactions/toggle')
        .set('x-user-id', 'user-1')
        .send({ emoji: '👍' })
        .expect(400);
    });

    it('should reject reaction without emoji', async () => {
      await request(app.getHttpServer() as never)
        .post('/reactions/toggle')
        .set('x-user-id', 'user-1')
        .send({ messageId: 'm1' })
        .expect(400);
    });
  });

  describe('GET /reactions/:messageId', () => {
    it('should return empty array for no reactions', async () => {
      const res = await request(app.getHttpServer() as never)
        .get('/reactions/msg-none')
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(0);
    });
  });
});
