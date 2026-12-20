import { ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../database/database.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';

describe('AuthService', () => {
  const user = {
    id: '1',
    name: 'ShipStack User',
    email: 'user@example.test',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
  const findUnique = vi.fn();
  const create = vi.fn();
  const hash = vi.fn();
  const service = new AuthService(
    {
      user: { findUnique, create },
    } as unknown as PrismaService,
    { hash } as unknown as PasswordService,
    new JwtService({ secret: 'unit-test-secret-with-at-least-thirty-two-characters' }),
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes email and excludes password hashes from the returned user', async () => {
    findUnique.mockResolvedValue(null);
    hash.mockResolvedValue('$argon2id$encoded');
    create.mockResolvedValue(user);

    const result = await service.register({
      name: ' ShipStack User ',
      email: ' USER@Example.Test ',
      password: 'ShipStack-Phase2!2026',
    } satisfies RegisterDto);

    expect(findUnique).toHaveBeenCalledWith({
      where: { email: 'user@example.test' },
      select: { id: true },
    });
    expect(create).toHaveBeenCalledWith({
      data: {
        name: 'ShipStack User',
        email: 'user@example.test',
        passwordHash: '$argon2id$encoded',
      },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    expect(result).toEqual(user);
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('rejects duplicate email before hashing the password', async () => {
    findUnique.mockResolvedValue({ id: 'existing-user' });

    await expect(
      service.register({
        name: 'ShipStack User',
        email: 'user@example.test',
        password: 'ShipStack-Phase2!2026',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(hash).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});
