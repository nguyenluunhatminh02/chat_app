import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BlocksService } from './blocks.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('BlocksService', () => {
  let service: BlocksService;

  const mockPrisma = {
    block: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BlocksService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<BlocksService>(BlocksService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('block', () => {
    it('should create a block record', async () => {
      const expected = { id: 'b1', blockerId: 'u1', blockedUserId: 'u2' };
      mockPrisma.block.create.mockResolvedValue(expected);

      const result = await service.block('u1', 'u2');

      expect(result).toEqual(expected);
      expect(mockPrisma.block.create).toHaveBeenCalledWith({
        data: { blockerId: 'u1', blockedUserId: 'u2' },
      });
    });

    it('should throw BadRequestException when blocking yourself', async () => {
      await expect(service.block('u1', 'u1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should return existing block on duplicate key error', async () => {
      const existing = { id: 'b1', blockerId: 'u1', blockedUserId: 'u2' };
      mockPrisma.block.create.mockRejectedValue(new Error('Unique constraint'));
      mockPrisma.block.findUnique.mockResolvedValue(existing);

      const result = await service.block('u1', 'u2');

      expect(result).toEqual(existing);
    });

    it('should support expiry date', async () => {
      const expiresAt = new Date('2025-12-31');
      const expected = {
        id: 'b1',
        blockerId: 'u1',
        blockedUserId: 'u2',
        expiresAt,
      };
      mockPrisma.block.create.mockResolvedValue(expected);

      const result = await service.block('u1', 'u2', expiresAt);

      expect(result).toEqual(expected);
      expect(mockPrisma.block.create).toHaveBeenCalledWith({
        data: { blockerId: 'u1', blockedUserId: 'u2', expiresAt },
      });
    });
  });

  describe('unblock', () => {
    it('should delete block record', async () => {
      mockPrisma.block.findUnique.mockResolvedValue({ id: 'b1' });
      mockPrisma.block.delete.mockResolvedValue({});

      const result = await service.unblock('u1', 'u2');

      expect(result).toEqual({ ok: true });
    });

    it('should throw NotFoundException when not blocked', async () => {
      mockPrisma.block.findUnique.mockResolvedValue(null);

      await expect(service.unblock('u1', 'u2')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('list', () => {
    it('should return blocks for a user ordered by createdAt desc', async () => {
      const blocks = [
        { id: 'b2', blockerId: 'u1', blockedUserId: 'u3' },
        { id: 'b1', blockerId: 'u1', blockedUserId: 'u2' },
      ];
      mockPrisma.block.findMany.mockResolvedValue(blocks);

      const result = await service.list('u1');

      expect(result).toEqual(blocks);
      expect(mockPrisma.block.findMany).toHaveBeenCalledWith({
        where: {
          blockerId: 'u1',
          OR: [{ expiresAt: null }, { expiresAt: { gt: expect.any(Date) } }],
        },
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('isBlocked', () => {
    it('should return true when block exists', async () => {
      mockPrisma.block.findFirst.mockResolvedValue({ id: 'b1' });

      const result = await service.isBlocked('u1', 'u2');

      expect(result).toBe(true);
    });

    it('should return false when no block exists', async () => {
      mockPrisma.block.findFirst.mockResolvedValue(null);

      const result = await service.isBlocked('u1', 'u2');

      expect(result).toBe(false);
    });
  });

  describe('isBlockedEither', () => {
    it('should return true when either user blocked the other', async () => {
      mockPrisma.block.findFirst.mockResolvedValue({
        blockerId: 'u2',
        blockedUserId: 'u1',
      });

      const result = await service.isBlockedEither('u1', 'u2');

      expect(result).toBe(true);
    });

    it('should return false when no block in either direction', async () => {
      mockPrisma.block.findFirst.mockResolvedValue(null);

      const result = await service.isBlockedEither('u1', 'u2');

      expect(result).toBe(false);
    });
  });
});
