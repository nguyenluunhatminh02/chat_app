import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('UsersController', () => {
  let controller: UsersController;

  const mockService = {
    create: jest.fn(),
    list: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: mockService }],
    }).compile();

    controller = module.get<UsersController>(UsersController);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('POST /users', () => {
    it('should create and return a new user', async () => {
      const dto = { email: 'new@test.com', name: 'New User' };
      const expected = { id: 'u1', ...dto };
      mockService.create.mockResolvedValue(expected);

      const result = await controller.create(dto);

      expect(mockService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual(expected);
    });
  });

  describe('GET /users', () => {
    it('should return list of users', async () => {
      const users = [
        { id: 'u1', email: 'a@test.com', name: 'A' },
        { id: 'u2', email: 'b@test.com', name: 'B' },
      ];
      mockService.list.mockResolvedValue(users);

      const result = await controller.list();

      expect(mockService.list).toHaveBeenCalled();
      expect(result).toEqual(users);
    });
  });
});
