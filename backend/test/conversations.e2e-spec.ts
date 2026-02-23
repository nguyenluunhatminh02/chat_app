import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { ConversationsController } from '../src/modules/conversations/conversations.controller';
import { ConversationsService } from '../src/modules/conversations/conversations.service';
import { WorkspacesService } from '../src/modules/workspaces/workspaces.service';

/**
 * ConversationsController e2e test.
 * Stubs the entire ConversationsService to avoid complex Prisma/Cache interactions.
 * Focuses on testing the HTTP layer: validation, guards, status codes.
 */
describe('ConversationsController (e2e)', () => {
  let app: INestApplication;

  const mockConversationsService = {
    create: jest.fn().mockResolvedValue({
      id: 'conv-1',
      type: 'GROUP',
      title: 'Test Group',
      workspaceId: 'ws-1',
      createdById: 'user-1',
      members: [
        { userId: 'user-1', role: 'OWNER' },
        { userId: 'user-2', role: 'MEMBER' },
      ],
    }),
    listForUser: jest
      .fn()
      .mockResolvedValue([
        { id: 'conv-1', type: 'GROUP', title: 'Test Group', members: [] },
      ]),
    uploadAvatar: jest
      .fn()
      .mockResolvedValue({ avatarUrl: 'https://example.com/avatar.jpg' }),
    getAvatarUrl: jest.fn().mockResolvedValue({ url: null }),
    clearAvatar: jest.fn().mockResolvedValue({ id: 'conv-1' }),
    removeMember: jest.fn().mockResolvedValue({ success: true }),
    addMember: jest.fn().mockResolvedValue({ success: true }),
  };

  const mockWorkspacesService = {
    assertMember: jest.fn().mockResolvedValue(true),
    getWorkspaceIdByConversationId: jest.fn().mockResolvedValue('ws-1'),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [ConversationsController],
      providers: [
        { provide: ConversationsService, useValue: mockConversationsService },
        { provide: WorkspacesService, useValue: mockWorkspacesService },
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
    jest.clearAllMocks();
  });

  describe('POST /conversations', () => {
    it('should create a group conversation', async () => {
      const res = await request(app.getHttpServer() as never)
        .post('/conversations')
        .set('x-user-id', 'user-1')
        .set('x-workspace-id', 'ws-1')
        .send({
          type: 'GROUP',
          title: 'Test Group',
          members: ['user-2', 'user-3'],
        })
        .expect(201);

      expect(res.body).toHaveProperty('id');
      expect(mockConversationsService.create).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ type: 'GROUP', title: 'Test Group' }),
        'ws-1',
      );
    });

    it('should create a direct conversation', async () => {
      const res = await request(app.getHttpServer() as never)
        .post('/conversations')
        .set('x-user-id', 'user-1')
        .set('x-workspace-id', 'ws-1')
        .send({
          type: 'DIRECT',
          members: ['user-2'],
        })
        .expect(201);

      expect(res.body).toHaveProperty('id');
    });

    it('should reject missing members', async () => {
      await request(app.getHttpServer() as never)
        .post('/conversations')
        .set('x-user-id', 'user-1')
        .set('x-workspace-id', 'ws-1')
        .send({ type: 'GROUP', title: 'Empty' })
        .expect(400);
    });

    it('should reject invalid type', async () => {
      await request(app.getHttpServer() as never)
        .post('/conversations')
        .set('x-user-id', 'user-1')
        .set('x-workspace-id', 'ws-1')
        .send({ type: 'INVALID', members: ['user-2'] })
        .expect(400);
    });
  });

  describe('GET /conversations', () => {
    it('should return conversations list', async () => {
      const res = await request(app.getHttpServer() as never)
        .get('/conversations')
        .set('x-user-id', 'user-1')
        .set('x-workspace-id', 'ws-1')
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(mockConversationsService.listForUser).toHaveBeenCalledWith(
        'user-1',
        'ws-1',
      );
    });
  });

  describe('POST /conversations/:id/members', () => {
    it('should add a member', async () => {
      await request(app.getHttpServer() as never)
        .post('/conversations/conv-1/members')
        .set('x-user-id', 'user-1')
        .set('x-workspace-id', 'ws-1')
        .send({ userId: 'user-3' })
        .expect(201);

      expect(mockConversationsService.addMember).toHaveBeenCalled();
    });
  });

  describe('DELETE /conversations/:id/members/:memberId', () => {
    it('should remove a member', async () => {
      await request(app.getHttpServer() as never)
        .delete('/conversations/conv-1/members/user-2')
        .set('x-user-id', 'user-1')
        .expect(200);

      expect(mockConversationsService.removeMember).toHaveBeenCalled();
    });
  });
});
