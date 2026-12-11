import type { Request, Response } from 'express';

import { currentUser } from '../../middleware/auth';
import { created, noContent, ok } from '../../lib/response';
import { getProfile } from '../users/user.service';

import * as authService from './auth.service';
import type {
  LoginInput,
  RefreshInput,
  RegisterInput,
  ResendInput,
  VerifyInput,
} from './auth.schemas';

function contextFrom(req: Request): authService.SessionContext {
  return { userAgent: req.header('user-agent'), ip: req.ip };
}

export async function registerHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.register(req.body as RegisterInput, contextFrom(req));
  // 200 with a challenge: nothing has been created yet, only a code sent.
  if ('verification' in result) ok(res, result);
  else created(res, result);
}

export async function verifyHandler(req: Request, res: Response): Promise<void> {
  ok(res, await authService.verify(req.body as VerifyInput, contextFrom(req)));
}

export async function resendHandler(req: Request, res: Response): Promise<void> {
  const { challengeId } = req.body as ResendInput;
  ok(res, await authService.resend(challengeId));
}

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.login(req.body as LoginInput, contextFrom(req));
  ok(res, result);
}

export async function refreshHandler(req: Request, res: Response): Promise<void> {
  const { refreshToken } = req.body as RefreshInput;
  const result = await authService.refresh(refreshToken, contextFrom(req));
  ok(res, result);
}

export async function logoutHandler(req: Request, res: Response): Promise<void> {
  const { refreshToken } = req.body as RefreshInput;
  // Always 200. Telling a caller that their token was already dead is a free
  // oracle, and there is nothing they could do differently either way.
  await authService.logout(refreshToken);
  noContent(res);
}

export async function meHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  ok(res, { user: await getProfile(user.id) });
}
