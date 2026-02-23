import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ReadsService } from './reads.service';
import { PrismaService } from '../../prisma/prisma.service';
import { OutboxProducer } from '../outbox/outbox.producer';

describe('ReadsService', () => {
  let service: ReadsService;

  const mockPrisma = {
    conversationMember: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    conversation: { findUnique: jest.fn() },
    workspaceMember: { findUnique: jest.fn() },
    message: { findUnique: jest.fn(), count: jest.fn() },
    readReceipt: { upsert: jest.fn(), findMany: jest.fn() },
  };

  const mockOutbox = {
    emit: jest.fn(),
    emitInTx: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReadsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: OutboxProducer, useValue: mockOutbox },
      ],
    }).compile();

    service = module.get<ReadsService>(ReadsService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('markReadUpTo', () => {
    it('should mark read up to a specific message', async () => {
      const now = new Date();
      mockPrisma.conversationMember.findUnique.mockResolvedValue({
        userId: 'u1',
        lastReadAt: null,
      });
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        conversationId: 'c1',
        createdAt: now,
        deletedAt: null,
      });
      mockPrisma.conversationMember.update.mockResolvedValue({});
      mockPrisma.readReceipt.upsert.mockResolvedValue({});
      mockOutbox.emit.mockResolvedValue(undefined);

      const result = await service.markReadUpTo('u1', 'c1', {
        messageId: 'm1',
      });

      expect(result).toEqual({
        conversationId: 'c1',
        newReadAt: now,
        messageId: 'm1',
      });
      expect(mockPrisma.conversationMember.update).toHaveBeenCalled();
      expect(mockPrisma.readReceipt.upsert).toHaveBeenCalled();
      expect(mockOutbox.emit).toHaveBeenCalledWith(
        'conversation.read',
        expect.objectContaining({ conversationId: 'c1', userId: 'u1' }),
      );
    });

    it('should throw BadRequestException when neither messageId nor at provided', async () => {
      await expect(service.markReadUpTo('u1', 'c1', {})).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should mark read by timestamp', async () => {
      const at = '2025-01-01T00:00:00Z';
      mockPrisma.conversationMember.findUnique.mockResolvedValue({
        userId: 'u1',
        lastReadAt: null,
      });
      mockPrisma.conversationMember.update.mockResolvedValue({});
      mockOutbox.emit.mockResolvedValue(undefined);

      const result = await service.markReadUpTo('u1', 'c1', { at });

      expect(result.newReadAt).toEqual(new Date(at));
      expect(result.messageId).toBeUndefined();
    });

    it('should not regress lastReadAt', async () => {
      const oldRead = new Date('2025-06-01');
      const olderMessage = new Date('2025-05-01');
      mockPrisma.conversationMember.findUnique.mockResolvedValue({
        userId: 'u1',
        lastReadAt: oldRead,
      });
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        conversationId: 'c1',
        createdAt: olderMessage,
        deletedAt: null,
      });
      mockPrisma.conversationMember.update.mockResolvedValue({});
      mockPrisma.readReceipt.upsert.mockResolvedValue({});
      mockOutbox.emit.mockResolvedValue(undefined);

      const result = await service.markReadUpTo('u1', 'c1', {
        messageId: 'm1',
      });

      // newReadAt should stay at oldRead since it's later
      expect(result.newReadAt).toEqual(oldRead);
    });

    it('should throw NotFoundException when message not in conversation', async () => {
      mockPrisma.conversationMember.findUnique.mockResolvedValue({
        userId: 'u1',
        lastReadAt: null,
      });
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        conversationId: 'c2', // different conversation
        createdAt: new Date(),
        deletedAt: null,
      });

      await expect(
        service.markReadUpTo('u1', 'c1', { messageId: 'm1' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('unreadCount', () => {
    it('should return unread count excluding own messages', async () => {
      mockPrisma.conversationMember.findUnique.mockResolvedValue({
        userId: 'u1',
        lastReadAt: new Date('2025-01-01'),
      });
      mockPrisma.message.count.mockResolvedValue(5);

      const result = await service.unreadCount('u1', 'c1');

      expect(result).toEqual({
        conversationId: 'c1',
        count: 5,
        lastReadAt: expect.any(Date),
      });
    });

    it('should count all messages when no lastReadAt', async () => {
      mockPrisma.conversationMember.findUnique.mockResolvedValue({
        userId: 'u1',
        lastReadAt: null,
      });
      mockPrisma.message.count.mockResolvedValue(10);

      const result = await service.unreadCount('u1', 'c1');

      expect(result.count).toBe(10);
      expect(result.lastReadAt).toBeNull();
    });
  });

  describe('readers', () => {
    it('should return readers for a message', async () => {
      const msgDate = new Date('2025-01-01');
      mockPrisma.message.findUnique.mockResolvedValue({
        id: 'm1',
        conversationId: 'c1',
        createdAt: msgDate,
        senderId: 'u1',
        deletedAt: null,
      });
      mockPrisma.conversationMember.findMany.mockResolvedValue([
        { userId: 'u1', lastReadAt: msgDate },
        { userId: 'u2', lastReadAt: new Date('2025-01-02') },
        { userId: 'u3', lastReadAt: new Date('2024-12-01') },
      ]);
      mockPrisma.readReceipt.findMany.mockResolvedValue([
        { userId: 'u2', readAt: new Date('2025-01-02') },
      ]);

      const result = await service.readers('m1');

      expect(result.messageId).toBe('m1');
      // u1 is sender → excluded; u2 has explicit receipt; u3 lastReadAt before msg → no read
      expect(result.readers).toHaveLength(1);
      expect(result.readers[0].userId).toBe('u2');
    });

    it('should throw NotFoundException for non-existent message', async () => {
      mockPrisma.message.findUnique.mockResolvedValue(null);

      await expect(service.readers('m1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('unreadSummary', () => {
    it('should return summary across all conversations', async () => {
      mockPrisma.conversationMember.findMany.mockResolvedValue([
        { conversationId: 'c1', lastReadAt: new Date() },
        { conversationId: 'c2', lastReadAt: null },
      ]);
      mockPrisma.message.count
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(7);

      const result = await service.unreadSummary('u1');

      expect(result).toHaveLength(2);
      expect(result[0].count).toBe(3);
      expect(result[1].count).toBe(7);
    });
  });
});
