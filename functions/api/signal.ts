// /api/signal — anonymous patient signals (issue #41, docs/PLAN.md §6.8, §7.6). Logic and tests in ./_lib/signal.ts.
import { handleSignal, type SignalEnv } from './_lib/signal'

export const onRequest = (ctx: { request: Request; env: SignalEnv }): Promise<Response> => handleSignal(ctx.request, ctx.env)
