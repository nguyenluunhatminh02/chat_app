import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('UsersService', () => {
  let service: UsersService;

  const mockPrisma = {
    user: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a user with email and name', async () => {
      const dto = { email: 'test@example.com', name: 'Test User' };
      const expected = {
        id: 'u1',
        ...dto,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockPrisma.user.create.mockResolvedValue(expected);

      const result = await service.create(dto);

      expect(mockPrisma.user.create).toHaveBeenCalledWith({ data: dto });
      expect(result).toEqual(expected);
    });

    it('should create a user with email only', async () => {
      const dto = { email: 'noname@example.com' };
      const expected = {
        id: 'u2',
        email: dto.email,
        name: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockPrisma.user.create.mockResolvedValue(expected);

      const result = await service.create(dto);

      expect(mockPrisma.user.create).toHaveBeenCalledWith({ data: dto });
      expect(result.email).toBe(dto.email);
    });

    it('should propagate prisma errors', async () => {
      const dto = { email: 'dup@example.com' };
      mockPrisma.user.create.mockRejectedValue(
        new Error('Unique constraint violation'),
      );

      await expect(service.create(dto)).rejects.toThrow(
        'Unique constraint violation',
      );
    });
  });

  describe('list', () => {
    it('should return all users ordered by createdAt desc', async () => {
      const users = [
        {
          id: 'u2',
          email: 'b@test.com',
          name: 'B',
          createdAt: new Date('2025-02-01'),
        },
        {
          id: 'u1',
          email: 'a@test.com',
          name: 'A',
          createdAt: new Date('2025-01-01'),
        },
      ];
      mockPrisma.user.findMany.mockResolvedValue(users);

      const result = await service.list();

      expect(mockPrisma.user.findMany).toHaveBeenCalledWith({
        orderBy: { createdAt: 'desc' },
      });
      expect(result).toEqual(users);
      expect(result).toHaveLength(2);
    });

    it('should return empty array when no users exist', async () => {
      mockPrisma.user.findMany.mockResolvedValue([]);

      const result = await service.list();

      expect(result).toEqual([]);
    });
  });
});
