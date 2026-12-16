/** Only same-site paths are honoured, so ?next= can't bounce users to another site. */
export function safeNext(next: string | null): string | null {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}
