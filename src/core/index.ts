// Pure TypeScript logic: no React, no fetch, inject `now`. Owner: Manoj. See docs/PLAN.md §6.
export { normalize, buildNameIndex, matchLine, search, weightedLevenshtein, MATCH_THRESHOLD } from './nameMatcher'
export type { NameIndex, MatchCandidate } from './nameMatcher'
