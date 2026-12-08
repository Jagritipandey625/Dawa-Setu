// /api/stock/tap — demo counter mode (issue #33 / #37, docs/PLAN.md §7.6). Logic and tests in ../_lib/counterTap.ts.
import { handleCounterTap, type CounterEnv } from '../_lib/counterTap'

export const onRequest = (ctx: { request: Request; env: CounterEnv }): Promise<Response> => handleCounterTap(ctx.request, ctx.env)
