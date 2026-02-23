import { PresenceService } from './presence.service';

// Mock the redis module before importing
jest.mock('redis', () => ({
  createClient: jest.fn(() => mockRedis),
}));

const mockRedis = {
  connect: jest.fn(),
  quit: jest.fn(),
  set: jest.fn(),
  get: jest.fn(),
  exists: jest.fn(),
  sAdd: jest.fn(),
  sRem: jest.fn(),
  sMembers: jest.fn(),
  del: jest.fn(),
};

describe('PresenceService', () => {
  let service: PresenceService;

  beforeEach(() => {
    service = new PresenceService();
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('heartbeat', () => {
    it('should set presence key with TTL', async () => {
      mockRedis.set.mockResolvedValue('OK');

      await service.heartbeat('u1');

      expect(mockRedis.set).toHaveBeenCalledWith('presence:u1', '1', {
        EX: 60,
      });
    });
  });

  describe('setLastSeen', () => {
    it('should set last seen timestamp', async () => {
      mockRedis.set.mockResolvedValue('OK');

      await service.setLastSeen('u1');

      expect(mockRedis.set).toHaveBeenCalledWith(
        'lastseen:u1',
        expect.any(String),
      );
    });
  });

  describe('isOnline', () => {
    it('should return true when user has presence key', async () => {
      mockRedis.exists.mockResolvedValue(1);

      const result = await service.isOnline('u1');

      expect(result).toBe(true);
      expect(mockRedis.exists).toHaveBeenCalledWith('presence:u1');
    });

    it('should return false when user has no presence key', async () => {
      mockRedis.exists.mockResolvedValue(0);

      const result = await service.isOnline('u1');

      expect(result).toBe(false);
    });
  });

  describe('lastSeen', () => {
    it('should return Date when last seen exists', async () => {
      const ts = Date.now().toString();
      mockRedis.get.mockResolvedValue(ts);

      const result = await service.lastSeen('u1');

      expect(result).toBeInstanceOf(Date);
    });

    it('should return null when no last seen', async () => {
      mockRedis.get.mockResolvedValue(null);

      const result = await service.lastSeen('u1');

      expect(result).toBeNull();
    });
  });

  describe('typing', () => {
    it('should start typing for a user in a conversation', async () => {
      mockRedis.sAdd.mockResolvedValue(1);
      mockRedis.set.mockResolvedValue('OK');

      await service.typingStart('u1', 'c1');

      expect(mockRedis.sAdd).toHaveBeenCalledWith('typing:conv:c1', 'u1');
      expect(mockRedis.set).toHaveBeenCalledWith('typing:conv:c1:u1', '1', {
        EX: 6,
      });
    });

    it('should stop typing for a user in a conversation', async () => {
      mockRedis.del.mockResolvedValue(1);
      mockRedis.sRem.mockResolvedValue(1);

      await service.typingStop('u1', 'c1');

      expect(mockRedis.del).toHaveBeenCalledWith('typing:conv:c1:u1');
      expect(mockRedis.sRem).toHaveBeenCalledWith('typing:conv:c1', 'u1');
    });

    it('should return active typing users', async () => {
      mockRedis.sMembers.mockResolvedValue(['u1', 'u2', 'u3']);
      mockRedis.exists
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(1);
      mockRedis.sRem.mockResolvedValue(1);

      const result = await service.getTyping('c1');

      expect(result).toEqual(['u1', 'u3']);
      // u2 should be cleaned up
      expect(mockRedis.sRem).toHaveBeenCalledWith('typing:conv:c1', ['u2']);
    });

    it('should return empty array when no one is typing', async () => {
      mockRedis.sMembers.mockResolvedValue([]);

      const result = await service.getTyping('c1');

      expect(result).toEqual([]);
    });
  });
});
