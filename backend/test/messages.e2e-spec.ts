import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { MessagesController } from '../src/modules/messages/messages.controller';
import { MessagesService } from '../src/modules/messages/messages.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { MessagingGateway } from '../src/websockets/messaging.gateway';
import { OutboxProducer } from '../src/modules/outbox/outbox.producer';
import { BlocksService } from '../src/modules/blocks/blocks.service';
import { ModerationService } from '../src/modules/moderation/moderation.service';
import { MentionsService } from '../src/modules/mentions/mentions.service';
import { LinkPreviewService } from '../src/modules/link-preview/link-preview.service';
import { FilesService } from '../src/modules/files/files.service';
import { CacheService } from '../src/common/cache/cache.service';

// We'll construct a TestingModule with controller + service and provide all
// dependencies of MessagesService as simple stubs so tests run without the
// heavy FilesModule / native libs or a real DB.

const makePrismaStub = () => {
  const messages: any[] = [];
  const conversations: any[] = [];
  const members: any[] = [];

  const stub = {
    message: {
      create: jest.fn(({ data }) => {
        const id = (data.id as string) || `m-${Date.now()}-${Math.random()}`;
        const row = { id, createdAt: new Date(), ...data };
        messages.push(row);
        return Promise.resolve(row);
      }),
      findMany: jest.fn(({ where, take }) => {
        const filtered = messages.filter((m) => {
          if (!where) return true;
          if (where.conversationId && m.conversationId !== where.conversationId)
            return false;
          if (where.deletedAt === null && m.deletedAt) return false;
          return true;
        });
        return Promise.resolve(filtered.slice(0, take || 30));
      }),
      findUnique: jest.fn(({ where }) =>
        Promise.resolve(messages.find((m) => m.id === where.id) || null),
      ),
      update: jest.fn(({ where, data }) => {
        const idx = messages.findIndex((m) => m.id === where.id);
        if (idx === -1) throw new Error('not found');
        messages[idx] = { ...messages[idx], ...data };
        return Promise.resolve(messages[idx]);
      }),
      delete: jest.fn(({ where }) => {
        const idx = messages.findIndex((m) => m.id === where.id);
        if (idx === -1) return Promise.resolve(null);
        const [d] = messages.splice(idx, 1);
        return Promise.resolve(d);
      }),
      deleteMany: jest.fn(() => {
        messages.length = 0;
        return Promise.resolve({ count: 0 });
      }),
    },
    conversation: {
      create: jest.fn(({ data }) => {
        const id = data.id || `c-${Date.now()}-${Math.random()}`;
        const row = { id, type: 'GROUP', workspaceId: 'ws-1', ...data };
        conversations.push(row);
        return Promise.resolve(row);
      }),
      findUnique: jest.fn(({ where }) =>
        Promise.resolve(conversations.find((c) => c.id === where.id) || null),
      ),
      update: jest.fn(({ where, data }) => {
        const idx = conversations.findIndex((c) => c.id === where.id);
        if (idx >= 0) conversations[idx] = { ...conversations[idx], ...data };
        return Promise.resolve(conversations[idx] || {});
      }),
      deleteMany: jest.fn(() => {
        conversations.length = 0;
        return Promise.resolve({ count: 0 });
      }),
    },
    conversationMember: {
      create: jest.fn(({ data }) => {
        const row = { id: `cm-${Date.now()}-${Math.random()}`, ...data };
        members.push(row);
        return Promise.resolve(row);
      }),
      findMany: jest.fn(({ where } = {}) => {
        let result = [...members];
        if (where?.conversationId) {
          result = result.filter(
            (m) => m.conversationId === where.conversationId,
          );
        }
        return Promise.resolve(result);
      }),
      deleteMany: jest.fn(() => {
        members.length = 0;
        return Promise.resolve({ count: 0 });
      }),
      findUnique: jest.fn(({ where }) => {
        const conv =
          where.conversationId_userId?.conversationId ?? where.conversationId;
        const user = where.conversationId_userId?.userId ?? where.userId;
        return Promise.resolve(
          members.find((m) => m.conversationId === conv && m.userId === user) ||
            null,
        );
      }),
    },
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $transaction: jest.fn(async (args: any) => {
      if (Array.isArray(args)) {
        return Promise.all(args);
      }
      return args(stub);
    }),
  } as any;

  return stub;
};

// Stub for other dependencies used by MessagesService
const makeDepsStubs = () => ({
  gateway: { emit: jest.fn(), emitToConversation: jest.fn() },
  outbox: { push: jest.fn(), emit: jest.fn() },
  blocks: {
    isBlocked: jest.fn(() => false),
    isBlockedEither: jest.fn(() => false),
  },
  moderation: {
    check: jest.fn(() => ({ safe: true })),
    isBanned: jest.fn(() => Promise.resolve(false)),
  },
  mentions: {
    process: jest.fn(),
    extractAndSave: jest.fn(),
    createForMessage: jest.fn(),
  },
  linkPreview: {
    generate: jest.fn(() => null),
    extractAndSave: jest.fn(),
    extractUrls: jest.fn(() => []),
    attachToMessage: jest.fn(),
  },
  files: { presignPut: jest.fn(), createFileFromBuffer: jest.fn() },
  cache: { del: jest.fn(), get: jest.fn(), set: jest.fn() },
});

describe('MessagesController (e2e - isolated)', () => {
  let app: INestApplication;
  let prismaStub: any;
  let deps: any;

  beforeAll(async () => {
    prismaStub = makePrismaStub();
    deps = makeDepsStubs();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [MessagesController],
      providers: [
        MessagesService,
        { provide: PrismaService, useValue: prismaStub },
        { provide: MessagingGateway, useValue: deps.gateway },
        { provide: OutboxProducer, useValue: deps.outbox },
        { provide: BlocksService, useValue: deps.blocks },
        { provide: ModerationService, useValue: deps.moderation },
        { provide: MentionsService, useValue: deps.mentions },
        { provide: LinkPreviewService, useValue: deps.linkPreview },
        { provide: FilesService, useValue: deps.files },
        { provide: CacheService, useValue: deps.cache },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    prismaStub.message.deleteMany();
    prismaStub.conversation.deleteMany();
    prismaStub.conversationMember.deleteMany();
  });

  it('/messages (POST) - send and GET list', async () => {
    const conv = await prismaStub.conversation.create({
      data: { id: 'conv-e2e-1' },
    });
    await prismaStub.conversationMember.create({
      data: { conversationId: conv.id, userId: 'user-e2e-1' },
    });

    const sendDto = {
      conversationId: conv.id,
      content: 'hello e2e',
      type: 'TEXT',
    };

    const postRes = await request(app.getHttpServer())
      .post('/messages')
      .set('x-user-id', 'user-e2e-1')
      .send(sendDto)
      .expect(201);

    expect(postRes.body).toHaveProperty('id');

    const listRes = await request(app.getHttpServer())
      .get(`/messages/${conv.id}?limit=10&includeDeleted=0`)
      .expect(200);

    expect(Array.isArray(listRes.body)).toBe(true);
    expect(listRes.body.length).toBeGreaterThanOrEqual(1);
  });

  it('/messages/thread and around', async () => {
    const conv = await prismaStub.conversation.create({
      data: { id: 'conv-e2e-2' },
    });
    await prismaStub.conversationMember.create({
      data: { conversationId: conv.id, userId: 'user-e2e-2' },
    });

    const parent = await prismaStub.message.create({
      data: { conversationId: conv.id, content: 'parent', type: 'TEXT' },
    });
    const child = await prismaStub.message.create({
      data: {
        conversationId: conv.id,
        content: 'child',
        type: 'TEXT',
        parentId: parent.id,
      },
    });

    const threadRes = await request(app.getHttpServer())
      .get(`/messages/thread/${parent.id}`)
      .expect(200);
    expect(Array.isArray(threadRes.body)).toBe(true);

    const aroundRes = await request(app.getHttpServer())
      .get(`/messages/around/${child.id}?before=1&after=1`)
      .set('x-user-id', 'user-e2e-2')
      .expect(200);

    expect(aroundRes.body).toHaveProperty('messages');
    expect(aroundRes.body).toHaveProperty('anchorId');
  });

  it('/messages/:id edit & delete', async () => {
    const conv = await prismaStub.conversation.create({
      data: { id: 'conv-e2e-3' },
    });
    await prismaStub.conversationMember.create({
      data: { conversationId: conv.id, userId: 'user-e2e-3' },
    });

    const msg = await prismaStub.message.create({
      data: {
        conversationId: conv.id,
        content: 'to edit',
        type: 'TEXT',
        senderId: 'user-e2e-3',
      },
    });

    const editRes = await request(app.getHttpServer())
      .patch(`/messages/${msg.id}`)
      .set('x-user-id', 'user-e2e-3')
      .send({ content: 'edited' })
      .expect(200);

    expect(editRes.body.content).toEqual('edited');

    const delRes = await request(app.getHttpServer())
      .delete(`/messages/${msg.id}`)
      .set('x-user-id', 'user-e2e-3')
      .expect(200);

    expect(delRes.body.deletedAt).not.toBeNull();
  });
});
