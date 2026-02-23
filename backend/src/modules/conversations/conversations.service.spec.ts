import { BadRequestException } from '@nestjs/common';
import { ConversationsService } from './conversations.service';

describe('ConversationsService', () => {
  let service: ConversationsService;

  const mockPrisma = {
    conversation: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    conversationMember: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    message: { findMany: jest.fn() },
    user: { findMany: jest.fn() },
    workspaceMember: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };

  const mockOutbox = { emit: jest.fn() };
  const mockFiles = {
    presignGet: jest.fn(),
    presignPut: jest.fn(),
    complete: jest.fn(),
    createThumbnail: jest.fn(),
  };
  const mockCache = { del: jest.fn(), wrap: jest.fn() };

  beforeEach(() => {
    service = new ConversationsService(
      mockPrisma as never,
      mockOutbox as never,
      mockFiles as never,
      mockCache as never,
    );
    jest.clearAllMocks();
    mockOutbox.emit.mockResolvedValue(undefined);
    mockCache.del.mockResolvedValue(undefined);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a GROUP conversation', async () => {
      const dto = {
        type: 'GROUP',
        title: 'Test Group',
        members: ['u2', 'u3'],
      };
      const conv = {
        id: 'c1',
        type: 'GROUP',
        title: 'Test Group',
        createdById: 'u1',
        workspaceId: 'ws1',
        members: [
          { userId: 'u1', role: 'OWNER' },
          { userId: 'u2', role: 'MEMBER' },
          { userId: 'u3', role: 'MEMBER' },
        ],
      };
      mockPrisma.conversation.create.mockResolvedValue(conv);

      const result = await service.create('u1', dto as never, 'ws1');

      expect(result).toEqual(conv);
      expect(mockOutbox.emit).toHaveBeenCalledWith(
        'conversation.created',
        expect.any(Object),
      );
    });

    it('should create a DIRECT conversation with exactly 1 member', async () => {
      const dto = { type: 'DIRECT', members: ['u2'] };
      const conv = {
        id: 'c1',
        type: 'DIRECT',
        members: [
          { userId: 'u1', role: 'OWNER' },
          { userId: 'u2', role: 'MEMBER' },
        ],
      };
      mockPrisma.conversation.create.mockResolvedValue(conv);

      const result = await service.create('u1', dto as never, 'ws1');

      expect(result).toEqual(conv);
    });

    it('should throw for DIRECT with wrong member count', async () => {
      const dto = { type: 'DIRECT', members: ['u2', 'u3'] };

      await expect(service.create('u1', dto as never, 'ws1')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('listForUser', () => {
    it('should call cache.wrap and return conversations', async () => {
      const conversations = [
        { id: 'c1', type: 'GROUP', members: [], title: 'Test' },
      ];
      mockCache.wrap.mockImplementation(
        async (_key: string, _ttl: number, fn: () => Promise<unknown>) => fn(),
      );
      mockPrisma.conversation.findMany.mockResolvedValue(conversations);
      mockPrisma.message.findMany.mockResolvedValue([]);

      await service.listForUser('u1', 'ws1');

      expect(mockCache.wrap).toHaveBeenCalledWith(
        'conversations:list:ws1:u1',
        5,
        expect.any(Function),
      );
    });

    it('should return empty array when no conversations', async () => {
      mockCache.wrap.mockImplementation(
        async (_key: string, _ttl: number, fn: () => Promise<unknown>) => fn(),
      );
      mockPrisma.conversation.findMany.mockResolvedValue([]);

      const result = await service.listForUser('u1', 'ws1');

      expect(result).toEqual([]);
    });
  });

  describe('removeMember', () => {
    it('should remove a member from a group', async () => {
      const conv = {
        id: 'c1',
        type: 'GROUP',
        members: [
          { userId: 'u1', role: 'OWNER' },
          { userId: 'u2', role: 'MEMBER' },
          { userId: 'u3', role: 'MEMBER' },
        ],
      };

      mockPrisma.$transaction.mockImplementation(
        async (fn: (tx: unknown) => Promise<unknown>) => {
          return fn({
            conversation: {
              findUnique: jest.fn().mockResolvedValue(conv),
            },
            conversationMember: {
              deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
            },
          });
        },
      );

      const result = await service.removeMember('c1', 'u1', 'u2');

      expect(result).toEqual({
        success: true,
        message: 'Member removed successfully',
      });
    });
  });
});
