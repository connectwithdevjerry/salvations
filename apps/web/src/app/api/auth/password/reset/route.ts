/**
 * The code, typed back with a new password.
 *
 * Five wrong guesses spend the code. A right one sets the password, signs
 * the account out everywhere (whoever knew the old one keeps nothing), and
 * counts as confirming the address, since the code could only be read
 * there. The person then signs in with the new password.
 */
import { z } from 'zod';
import { hashPassword } from '@salvations/auth';
import { UserRepository } from '@salvations/db';
import { db } from '@/lib/db';
import { errorResponse, jsonBody, ok } from '@/lib/http';
import { MIN_PASSWORD_LENGTH } from '@/lib/auth-routes';
import { MAX_ATTEMPTS, codeHash, isCodeShaped } from '@/lib/verification';

export const runtime = 'nodejs';

const schema = z.object({
  email: z.string().trim().email().max(320),
  code: z.string().trim().min(1).max(12),
  password: z.string().min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`).max(4_096),
});

/** One answer for every way a code can be wrong, so none of them says more. */
const WRONG = 'That code is not right, or it has expired. Ask for a new one.';

export async function POST(request: Request): Promise<Response> {
  try {
    const input = await jsonBody(request, schema);
    if (!isCodeShaped(input.code)) return errorResponse(422, 'validation_failed', 'A code is six digits.');

    const handle = await db();
    const users = new UserRepository(handle.db);
    const user = await users.findByEmail(input.email);
    if (user === null || user.disabledAt != null) return errorResponse(422, 'validation_failed', WRONG);

    const open = await users.openChallenge(user._id, 'password_reset');
    if (open === null) return errorResponse(422, 'validation_failed', WRONG);
    if (open.tokenHash !== codeHash(user._id, input.code)) {
      const attempts = await users.recordChallengeAttempt(open._id);
      if (attempts >= MAX_ATTEMPTS) await users.consumeChallenge(open._id);
      return errorResponse(422, 'validation_failed', WRONG);
    }
    if (!await users.consumeChallenge(open._id)) return errorResponse(422, 'validation_failed', WRONG);

    await users.setPassword(user._id, await hashPassword(input.password));
    await users.revokeAllSessions(user._id, 'password_reset');
    await users.markEmailVerified(user._id);
    return ok({ reset: true });
  } catch (error) {
    return errorResponse.fromUnknown(error);
  }
}
