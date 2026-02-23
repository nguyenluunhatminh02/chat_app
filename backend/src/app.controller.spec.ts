import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { getQueueToken } from '@nestjs/bullmq';

describe('AppController', () => {
  let appController: AppController;

  const mockQueue = {
    add: jest.fn(),
  };

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        { provide: getQueueToken('outbox'), useValue: mockQueue },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('enqueue', () => {
    it('should add a job to the queue', async () => {
      mockQueue.add.mockResolvedValue({});
      const result = await appController.enqueue();
      expect(result).toEqual({ ok: true });
      expect(mockQueue.add).toHaveBeenCalledWith('test.event', { foo: 1 });
    });
  });
});
