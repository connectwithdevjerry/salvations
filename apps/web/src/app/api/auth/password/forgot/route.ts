/**
 * "I forgot my password: send me a code."
 *
 * The answer is the same whether or not an account has that address, so
 * the form cannot be used to learn who has signed up. When one does, a
 * six-digit code goes to it, as for verifying an address, at most one a
 * minute; it is typed back with the new password.
 */
import { z } from 'zod';
import { UserRepository } from '@salvations/db';
import { db } from '@/lib/db';
import { errorResponse, jsonBody, ok } from '@/lib/http';
import { mailConfigured, sendMail } from '@/lib/mail';
import { CODE_TTL_MS, RESEND_AFTER_MS, codeHash, newCode, passwordResetMail } from '@/lib/verification';

export const runtime = 'nodejs';

const schema = z.object({ email: z.string().trim().email().max(320) });

/** What everyone is told, account or not. */
const SENT = { sent: true, message: 'If an account uses that address, a six-digit code is on its way to it. It works for ten minutes.' };

export async function POST(request: Request): Promise<Response> {
  try {
    const input = await jsonBody(request, schema);
    if (!mailConfigured()) {
      return errorResponse(501, 'unsupported', 'This site cannot send email yet, so passwords cannot be reset here. Ask whoever runs it, or sign in with Google.');
    }

    const handle = await db();
    const users = new UserRepository(handle.db);
    const user = await users.findByEmail(input.email);
    if (user === null || user.disabledAt != null) return ok(SENT);

    // A code sent a moment ago is still good; another would only replace it.
    const open = await users.openChallenge(user._id, 'password_reset');
    if (open !== null && Date.now() - open.createdAt.getTime() < RESEND_AFTER_MS) return ok(SENT);

    const code = newCode();
    await users.issueChallenge({ userId: user._id, kind: 'password_reset', tokenHash: codeHash(user._id, code), ttlMs: CODE_TTL_MS });
    await sendMail({ to: user.emailDisplay, ...passwordResetMail(code) });
    return ok(SENT);
  } catch (error) {
    return errorResponse.fromUnknown(error);
  }
}
