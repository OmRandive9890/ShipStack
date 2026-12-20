import { PasswordService } from './password.service.js';

describe('PasswordService', () => {
  const passwordService = new PasswordService();

  it('hashes passwords with Argon2id and verifies them', async () => {
    const password = 'ShipStack-Phase2!2026';
    const passwordHash = await passwordService.hash(password);

    expect(passwordHash).toMatch(/^\$argon2id\$/);
    await expect(passwordService.verify(passwordHash, password)).resolves.toBe(
      true,
    );
    await expect(
      passwordService.verify(passwordHash, 'Different-Password!2026'),
    ).resolves.toBe(false);
  });
});
