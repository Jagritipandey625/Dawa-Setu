/**
 * One-time message from S2 (photo) to S3 (confirm): "couldn't read the photo" or "N lines unreadable".
 * Memory only, read once: it is not part of the persisted session.
 */
export type OcrNotice = { kind: 'failed' } | { kind: 'unreadable'; n: number }

let pending: OcrNotice | null = null

export function setOcrNotice(notice: OcrNotice | null): void {
  pending = notice
}

/** Returns the pending notice and clears it. */
export function takeOcrNotice(): OcrNotice | null {
  const n = pending
  pending = null
  return n
}
