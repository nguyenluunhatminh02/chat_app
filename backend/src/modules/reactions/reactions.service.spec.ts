// Mock redis to prevent PresenceService connection attempt
jest.mock('redis', () => ({
  createClient: jest.fn(() => ({
    connect: jest.fn(),
    quit: jest.fn(),
    set: jest.fn(),
    get: jest.fn(),
    exists: jest.fn(),
    sAdd: jest.fn(),
    sRem: jest.fn(),
    sMembers: jest.fn(),
    del: jest.fn(),
  })),
}));

import { ReactionsService } from './reactions.service';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('ReactionsService', () => {
  let service: ReactionsService;

  const mockGateway = {
    emitToConversation: jest.fn(),
  };

  const mockBlocks = {
    isBlockedEither: jest.fn(),
  };

  const mockPrisma = {
    message: { findUnique: jest.fn() },
    conversationMember: { findUnique: jest.fn() },
    reaction: {
      findUnique: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      findMany: jest.fn(),
    },
  };

  beforeEach(() => {
    service = new ReactionsService(
      mockPrisma as never,
      mockGateway as never,
      mockBlocks as never,
    );
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('toggle', () => {
    const userId = 'u1';
    const dto = { messageId: 'm1', emoji: '👍' };

    it('should add a reaction when it does not exist', async () => {
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        conversationId: 'c1',
        deletedAt: null,
        senderId: 'u2',
      });
      mockPrisma.conversationMember.findUnique.mockResolvedValue({ userId });
      mockBlocks.isBlockedEither.mockResolvedValue(false);
      mockPrisma.reaction.findUnique.mockResolvedValue(null);
      mockPrisma.reaction.create.mockResolvedValue({
        messageId: 'm1',
        userId,
        emoji: '👍',
        createdAt: new Date(),
      });

      const result = await service.toggle(userId, dto);

      expect(result).toEqual({ added: true });
      expect(mockGateway.emitToConversation).toHaveBeenCalledWith(
        'c1',
        'reaction.added',
        expect.objectContaining({ messageId: 'm1', emoji: '👍' }),
      );
    });

    it('should remove a reaction when it already exists', async () => {
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        conversationId: 'c1',
        deletedAt: null,
        senderId: 'u2',
      });
      mockPrisma.conversationMember.findUnique.mockResolvedValue({ userId });
      mockBlocks.isBlockedEither.mockResolvedValue(false);
      mockPrisma.reaction.findUnique.mockResolvedValue({
        messageId: 'm1',
        userId,
        emoji: '👍',
      });

      const result = await service.toggle(userId, dto);

      expect(result).toEqual({ removed: true });
      expect(mockPrisma.reaction.delete).toHaveBeenCalled();
      expect(mockGateway.emitToConversation).toHaveBeenCalledWith(
        'c1',
        'reaction.removed',
        expect.objectContaining({ messageId: 'm1', emoji: '👍' }),
      );
    });

    it('should throw NotFoundException when message not found', async () => {
      mockPrisma.message.findUnique.mockResolvedValue(null);

      await expect(service.toggle(userId, dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException for deleted message', async () => {
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        deletedAt: new Date(),
      });

      await expect(service.toggle(userId, dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException when user is not a member', async () => {
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        conversationId: 'c1',
        deletedAt: null,
        senderId: 'u2',
      });
      mockPrisma.conversationMember.findUnique.mockResolvedValue(null);

      await expect(service.toggle(userId, dto)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw ForbiddenException when blocked', async () => {
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        conversationId: 'c1',
        deletedAt: null,
        senderId: 'u2',
      });
      mockPrisma.conversationMember.findUnique.mockResolvedValue({ userId });
      mockBlocks.isBlockedEither.mockResolvedValue(true);

      await expect(service.toggle(userId, dto)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('list', () => {
    it('should return reactions for a message', async () => {
      const reactions = [
        { userId: 'u1', emoji: '👍', createdAt: new Date() },
        { userId: 'u2', emoji: '❤️', createdAt: new Date() },
      ];
      mockPrisma.reaction.findMany.mockResolvedValue(reactions);

      const result = await service.list('m1');

      expect(mockPrisma.reaction.findMany).toHaveBeenCalledWith({
        where: { messageId: 'm1' },
        orderBy: [{ emoji: 'asc' }, { createdAt: 'asc' }],
        select: { userId: true, emoji: true, createdAt: true },
      });
      expect(result).toEqual(reactions);
    });

    it('should return empty array for message with no reactions', async () => {
      mockPrisma.reaction.findMany.mockResolvedValue([]);

      const result = await service.list('m1');

      expect(result).toEqual([]);
    });
  });
});
