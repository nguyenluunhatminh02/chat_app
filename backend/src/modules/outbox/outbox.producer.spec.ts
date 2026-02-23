import { Test, TestingModule } from '@nestjs/testing';
import { OutboxProducer } from './outbox.producer';
import { PrismaService } from '../../prisma/prisma.service';

describe('OutboxProducer', () => {
  let service: OutboxProducer;

  const mockPrisma = {
    outbox: {
      create: jest.fn(),
      createMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutboxProducer,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<OutboxProducer>(OutboxProducer);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('emit', () => {
    it('should use createMany with eventKey when provided', async () => {
      mockPrisma.outbox.createMany.mockResolvedValue({ count: 1 });

      await service.emit('msg.sent', { hello: 1 }, 'key1');

      expect(mockPrisma.outbox.createMany).toHaveBeenCalledWith({
        data: [{ topic: 'msg.sent', eventKey: 'key1', payload: { hello: 1 } }],
        skipDuplicates: true,
      });
    });

    it('should use create without eventKey', async () => {
      mockPrisma.outbox.create.mockResolvedValue({ id: '1' });

      await service.emit('msg.sent', { hello: 1 });

      expect(mockPrisma.outbox.create).toHaveBeenCalledWith({
        data: { topic: 'msg.sent', eventKey: null, payload: { hello: 1 } },
      });
    });
  });

  describe('emitInTx', () => {
    it('should use transaction client with eventKey', async () => {
      const mockTx = {
        outbox: {
          createMany: jest.fn().mockResolvedValue({ count: 1 }),
          create: jest.fn(),
        },
      };

      await service.emitInTx(mockTx as any, 'pin.added', 'key1', { data: 1 });

      expect(mockTx.outbox.createMany).toHaveBeenCalledWith({
        data: [{ topic: 'pin.added', eventKey: 'key1', payload: { data: 1 } }],
        skipDuplicates: true,
      });
    });

    it('should use transaction client without eventKey', async () => {
      const mockTx = {
        outbox: {
          createMany: jest.fn(),
          create: jest.fn().mockResolvedValue({ id: '1' }),
        },
      };

      await service.emitInTx(mockTx as any, 'msg.sent', null, { data: 1 });

      expect(mockTx.outbox.create).toHaveBeenCalledWith({
        data: { topic: 'msg.sent', eventKey: null, payload: { data: 1 } },
      });
    });
  });
});
