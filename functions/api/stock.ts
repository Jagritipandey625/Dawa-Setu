// GET /api/stock — outlet stock sheets (issue #37, docs/PLAN.md §7.5). Logic and tests in ./_lib/sheets.ts.
import medIds from './_data/med_ids.json'
import { handleStock, type SheetsEnv } from './_lib/sheets'

const ids = (medIds as { ids: Record<string, string> }).ids

export const onRequest = (ctx: { request: Request; env: SheetsEnv }): Promise<Response> => handleStock(ctx.request, ctx.env, { ids })
