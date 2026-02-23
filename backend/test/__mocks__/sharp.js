const sharp = jest.fn(() => ({
  resize: jest.fn().mockReturnThis(),
  webp: jest.fn().mockReturnThis(),
  toBuffer: jest.fn().mockResolvedValue(Buffer.from('mock')),
  metadata: jest.fn().mockResolvedValue({ width: 100, height: 100 }),
}));
module.exports = sharp;
