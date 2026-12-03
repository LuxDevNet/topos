/** Phone chrome starts at this CSS width and always on a handset user agent. */
export const PHONE_MAX_CSS_PX = 480;

export function phoneLayoutQuery(): string {
  return `(max-width: ${PHONE_MAX_CSS_PX}px)`;
}

/**
 * The desktop shell stays in place on a wide window. A handset user agent
 * uses the phone frame even when the WebView reports a physical-pixel width.
 */
export function readPhoneShell(userAgent: string, viewportWidth: number, narrowQuery: boolean): boolean {
  if (/Android|iPhone|iPad|iPod/i.test(userAgent)) return true;
  if (narrowQuery) return true;
  return viewportWidth > 0 && viewportWidth <= PHONE_MAX_CSS_PX;
}
