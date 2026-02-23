import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(() => {
    controller = new HealthController();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('get', () => {
    it('should return health status', () => {
      const result = controller.get();

      expect(result).toEqual({
        status: 'ok',
        env: expect.any(String),
        time: expect.any(String),
      });
    });

    it('should return a valid ISO date string', () => {
      const result = controller.get();

      expect(new Date(result.time).toISOString()).toBe(result.time);
    });

    it('should return current NODE_ENV', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'test';

      const result = controller.get();

      expect(result.env).toBe('test');
      process.env.NODE_ENV = originalEnv;
    });

    it('should default to development when NODE_ENV is not set', () => {
      const originalEnv = process.env.NODE_ENV;
      delete process.env.NODE_ENV;

      const result = controller.get();

      expect(result.env).toBe('development');
      process.env.NODE_ENV = originalEnv;
    });
  });
});
