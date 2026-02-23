import { MessagesService } from './messages.service';
import {
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

describe('MessagesService', () => {
  let service: MessagesService;

  const mockPrisma = {
    message: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    conversation: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    conversationMember: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    attachment: { create: jest.fn() },
    $transaction: jest.fn(),
  };

  const mockGateway = { emitToConversation: jest.fn() };
  const mockOutbox = { emit: jest.fn() };
  const mockBlocks = { isBlockedEither: jest.fn() };
  const mockModeration = { isBanned: jest.fn() };
  const mockMentions = { createForMessage: jest.fn() };
  const mockLinkPreview = {
    extractUrls: jest.fn(),
    attachToMessage: jest.fn(),
  };
  const mockFiles = { createFileFromBuffer: jest.fn() };
  const mockCache = { del: jest.fn() };

  beforeEach(() => {
    service = new MessagesService(
      mockPrisma as never,
      mockGateway as never,
      mockOutbox as never,
      mockBlocks as never,
      mockModeration as never,
      mockMentions as never,
      mockLinkPreview as never,
      mockFiles as never,
      mockCache as never,
    );
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('list', () => {
    it('should return messages for a conversation', async () => {
      const messages = [
        { id: 'm1', content: 'Hello', conversationId: 'c1', attachment: [] },
        { id: 'm2', content: 'World', conversationId: 'c1', attachment: [] },
      ];
      mockPrisma.message.findMany.mockResolvedValue(messages);

      const result = await service.list('c1');

      expect(mockPrisma.message.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { conversationId: 'c1' },
          orderBy: { createdAt: 'desc' },
          take: 30,
        }),
      );
      expect(result).toEqual(messages);
    });

    it('should support cursor-based pagination', async () => {
      mockPrisma.message.findMany.mockResolvedValue([]);

      await service.list('c1', 'cursor-id', 10);

      expect(mockPrisma.message.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          cursor: { id: 'cursor-id' },
          skip: 1,
          take: 10,
        }),
      );
    });

    it('should filter out deleted messages when includeDeleted is false', async () => {
      mockPrisma.message.findMany.mockResolvedValue([]);

      await service.list('c1', undefined, 30, false);

      expect(mockPrisma.message.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { conversationId: 'c1', deletedAt: null },
        }),
      );
    });
  });

  describe('send', () => {
    const userId = 'u1';
    const sendDto = {
      conversationId: 'c1',
      type: 'TEXT',
      content: 'Hello world',
    };

    beforeEach(() => {
      mockPrisma.conversationMember.findMany.mockResolvedValue([
        { userId: 'u1' },
        { userId: 'u2' },
      ]);
      mockModeration.isBanned.mockResolvedValue(false);
      mockPrisma.conversation.findUnique.mockResolvedValue({
        type: 'GROUP',
        workspaceId: 'ws1',
      });
      mockBlocks.isBlockedEither.mockResolvedValue(false);
      mockLinkPreview.extractUrls.mockReturnValue([]);
      mockOutbox.emit.mockResolvedValue(undefined);
      mockMentions.createForMessage.mockResolvedValue(undefined);
      mockCache.del.mockResolvedValue(undefined);

      const msg = {
        id: 'm1',
        conversationId: 'c1',
        senderId: 'u1',
        type: 'TEXT',
        content: 'Hello world',
        parentId: null,
        createdAt: new Date(),
      };
      mockPrisma.$transaction.mockResolvedValue([msg, {}]);
    });

    it('should send a text message', async () => {
      const result = await service.send(userId, sendDto as never);

      expect(result).toBeDefined();
      expect(result.content).toBe('Hello world');
      expect(mockOutbox.emit).toHaveBeenCalledWith(
        'messaging.message_created',
        expect.any(Object),
      );
    });

    it('should throw ForbiddenException when user is not a member', async () => {
      mockPrisma.conversationMember.findMany.mockResolvedValue([
        { userId: 'u2' },
        { userId: 'u3' },
      ]);

      await expect(service.send(userId, sendDto as never)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw ForbiddenException when user is banned', async () => {
      mockModeration.isBanned.mockResolvedValue(true);

      await expect(service.send(userId, sendDto as never)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw ForbiddenException for blocked users in DIRECT chat', async () => {
      mockPrisma.conversation.findUnique.mockResolvedValue({
        type: 'DIRECT',
        workspaceId: 'ws1',
      });
      mockBlocks.isBlockedEither.mockResolvedValue(true);

      await expect(service.send(userId, sendDto as never)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('edit', () => {
    it('should edit a message', async () => {
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        senderId: 'u1',
        conversationId: 'c1',
        deletedAt: null,
      });
      const updated = {
        id: 'm1',
        content: 'Updated',
        editedAt: new Date(),
      };
      mockPrisma.message.update.mockResolvedValue(updated);
      mockOutbox.emit.mockResolvedValue(undefined);

      const result = await service.edit('u1', 'm1', { content: 'Updated' });

      expect(result.content).toBe('Updated');
      expect(mockGateway.emitToConversation).toHaveBeenCalledWith(
        'c1',
        'message.updated',
        expect.objectContaining({ id: 'm1' }),
      );
    });

    it('should throw when not the sender', async () => {
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        senderId: 'u2',
        conversationId: 'c1',
        deletedAt: null,
      });

      await expect(
        service.edit('u1', 'm1', { content: 'test' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw when message is deleted', async () => {
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        senderId: 'u1',
        conversationId: 'c1',
        deletedAt: new Date(),
      });

      await expect(
        service.edit('u1', 'm1', { content: 'test' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw when message not found', async () => {
      mockPrisma.message.findUnique.mockResolvedValue(null);

      await expect(
        service.edit('u1', 'nonexistent', { content: 'test' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw when content is empty', async () => {
      await expect(service.edit('u1', 'm1', { content: '' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('softDelete', () => {
    it('should soft delete a message by the sender', async () => {
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        senderId: 'u1',
        conversationId: 'c1',
        deletedAt: null,
      });
      mockPrisma.conversationMember.findUnique.mockResolvedValue({
        role: 'MEMBER',
      });
      const deleted = {
        id: 'm1',
        deletedAt: new Date(),
        content: null,
      };
      mockPrisma.message.update.mockResolvedValue(deleted);
      mockOutbox.emit.mockResolvedValue(undefined);

      const result = await service.softDelete('u1', 'm1');

      expect(result.deletedAt).toBeDefined();
      expect(mockGateway.emitToConversation).toHaveBeenCalledWith(
        'c1',
        'message.deleted',
        expect.objectContaining({ id: 'm1' }),
      );
    });

    it('should allow admin to delete other user message', async () => {
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        senderId: 'u2',
        conversationId: 'c1',
        deletedAt: null,
      });
      mockPrisma.conversationMember.findUnique.mockResolvedValue({
        role: 'ADMIN',
      });
      mockPrisma.message.update.mockResolvedValue({
        id: 'm1',
        deletedAt: new Date(),
      });
      mockOutbox.emit.mockResolvedValue(undefined);

      const result = await service.softDelete('u1', 'm1');

      expect(result.deletedAt).toBeDefined();
    });

    it('should throw when non-admin tries to delete other message', async () => {
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        senderId: 'u2',
        conversationId: 'c1',
        deletedAt: null,
      });
      mockPrisma.conversationMember.findUnique.mockResolvedValue({
        role: 'MEMBER',
      });

      await expect(service.softDelete('u1', 'm1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should return already-deleted message without error', async () => {
      const msg = {
        id: 'm1',
        senderId: 'u1',
        conversationId: 'c1',
        deletedAt: new Date(),
      };
      mockPrisma.message.findUnique.mockResolvedValue(msg);

      const result = await service.softDelete('u1', 'm1');

      expect(result).toEqual(msg);
    });
  });

  describe('thread', () => {
    it('should return thread replies', async () => {
      const replies = [
        { id: 'r1', parentId: 'm1', content: 'Reply 1' },
        { id: 'r2', parentId: 'm1', content: 'Reply 2' },
      ];
      mockPrisma.message.findMany.mockResolvedValue(replies);

      const result = await service.thread('m1');

      expect(mockPrisma.message.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { parentId: 'm1', deletedAt: null },
          orderBy: { createdAt: 'asc' },
        }),
      );
      expect(result).toEqual(replies);
    });
  });
});
