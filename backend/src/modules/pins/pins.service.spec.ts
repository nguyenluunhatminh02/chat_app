import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PinsService } from './pins.service';
import { PrismaService } from '../../prisma/prisma.service';
import { OutboxProducer } from '../outbox/outbox.producer';

describe('PinsService', () => {
  let service: PinsService;

  const mockTx = {
    message: { findUnique: jest.fn() },
    conversationMember: { findUnique: jest.fn() },
    pin: {
      createMany: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
    outbox: { createMany: jest.fn(), create: jest.fn() },
  };

  const mockPrisma = {
    $transaction: jest.fn((cb) => cb(mockTx)),
    pin: { findMany: jest.fn() },
  };

  const mockOutbox = {
    emit: jest.fn(),
    emitInTx: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PinsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: OutboxProducer, useValue: mockOutbox },
      ],
    }).compile();

    service = module.get<PinsService>(PinsService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('add', () => {
    it('should pin a message', async () => {
      const msg = { id: 'm1', conversationId: 'c1', deletedAt: null };
      const member = { role: 'MEMBER' };
      const pin = {
        id: 'p1',
        conversationId: 'c1',
        messageId: 'm1',
        pinnedBy: 'u1',
      };

      mockTx.message.findUnique.mockResolvedValue(msg);
      mockTx.conversationMember.findUnique.mockResolvedValue(member);
      mockTx.pin.createMany.mockResolvedValue({ count: 1 });
      mockTx.pin.findUnique.mockResolvedValue(pin);

      const result = await service.add('u1', 'm1');

      expect(result).toEqual(pin);
      expect(mockOutbox.emitInTx).toHaveBeenCalledWith(
        mockTx,
        'pin.added',
        'conv:c1:msg:m1',
        expect.objectContaining({ conversationId: 'c1', messageId: 'm1' }),
      );
    });

    it('should throw NotFoundException for deleted message', async () => {
      mockTx.message.findUnique.mockResolvedValue({
        id: 'm1',
        conversationId: 'c1',
        deletedAt: new Date(),
      });

      await expect(service.add('u1', 'm1')).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when message does not exist', async () => {
      mockTx.message.findUnique.mockResolvedValue(null);

      await expect(service.add('u1', 'm1')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException for non-members', async () => {
      mockTx.message.findUnique.mockResolvedValue({
        id: 'm1',
        conversationId: 'c1',
        deletedAt: null,
      });
      mockTx.conversationMember.findUnique.mockResolvedValue(null);

      await expect(service.add('u1', 'm1')).rejects.toThrow(ForbiddenException);
    });

    it('should skip outbox emit when pin already existed', async () => {
      const msg = { id: 'm1', conversationId: 'c1', deletedAt: null };
      const member = { role: 'MEMBER' };
      const pin = {
        id: 'p1',
        conversationId: 'c1',
        messageId: 'm1',
        pinnedBy: 'u1',
      };

      mockTx.message.findUnique.mockResolvedValue(msg);
      mockTx.conversationMember.findUnique.mockResolvedValue(member);
      mockTx.pin.createMany.mockResolvedValue({ count: 0 }); // already existed
      mockTx.pin.findUnique.mockResolvedValue(pin);

      const result = await service.add('u1', 'm1');

      expect(result).toEqual(pin);
      expect(mockOutbox.emitInTx).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should unpin a message', async () => {
      const msg = { conversationId: 'c1', deletedAt: null };
      const member = { role: 'MEMBER' };
      const existing = { id: 'p1' };

      mockTx.message.findUnique.mockResolvedValue(msg);
      mockTx.conversationMember.findUnique.mockResolvedValue(member);
      mockTx.pin.findUnique.mockResolvedValue(existing);
      mockTx.pin.delete.mockResolvedValue({});

      const result = await service.remove('u1', 'm1');

      expect(result).toEqual({ ok: true });
      expect(mockOutbox.emitInTx).toHaveBeenCalledWith(
        mockTx,
        'pin.removed',
        'conv:c1:msg:m1',
        expect.objectContaining({ conversationId: 'c1', removedBy: 'u1' }),
      );
    });

    it('should return ok if message not found or deleted', async () => {
      mockTx.message.findUnique.mockResolvedValue(null);

      const result = await service.remove('u1', 'm1');

      expect(result).toEqual({ ok: true });
    });

    it('should return ok if pin not found', async () => {
      const msg = { conversationId: 'c1', deletedAt: null };
      const member = { role: 'MEMBER' };

      mockTx.message.findUnique.mockResolvedValue(msg);
      mockTx.conversationMember.findUnique.mockResolvedValue(member);
      mockTx.pin.findUnique.mockResolvedValue(null);

      const result = await service.remove('u1', 'm1');

      expect(result).toEqual({ ok: true });
    });

    it('should throw ForbiddenException for non-members', async () => {
      const msg = { conversationId: 'c1', deletedAt: null };
      mockTx.message.findUnique.mockResolvedValue(msg);
      mockTx.conversationMember.findUnique.mockResolvedValue(null);

      await expect(service.remove('u1', 'm1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('list', () => {
    it('should return pinned messages with cursor pagination', async () => {
      const pins = [
        {
          id: 'p1',
          createdAt: new Date(),
          pinnedBy: 'u1',
          messageId: 'm1',
          message: {
            id: 'm1',
            senderId: 'u2',
            type: 'TEXT',
            content: 'hello',
            createdAt: new Date(),
            editedAt: null,
            deletedAt: null,
          },
        },
      ];
      mockPrisma.pin.findMany.mockResolvedValue(pins);

      const result = await service.list('c1', 50);

      expect(result.items).toHaveLength(1);
      expect(result.items[0]).toHaveProperty('pinnedAt');
      expect(result.items[0]).toHaveProperty('message');
      expect(result.nextCursor).toBeNull();
    });

    it('should return nextCursor when at limit', async () => {
      const pins = Array.from({ length: 50 }, (_, i) => ({
        id: `p${i}`,
        createdAt: new Date(),
        pinnedBy: 'u1',
        messageId: `m${i}`,
        message: {
          id: `m${i}`,
          senderId: 'u2',
          type: 'TEXT',
          content: 'hi',
          createdAt: new Date(),
          editedAt: null,
          deletedAt: null,
        },
      }));
      mockPrisma.pin.findMany.mockResolvedValue(pins);

      const result = await service.list('c1', 50);

      expect(result.nextCursor).toBe('p49');
    });
  });
});
