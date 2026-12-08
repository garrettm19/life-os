/** What a press says about the click behind it. A browser sets these; the phone does not. */
export type Click = {
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
};

/**
 * A modified or middle click opens the link in a new browser tab or window and belongs to the
 * browser: a link's press handler leaves this tab's screens alone.
 */
export function isModifiedClick(event: Click): boolean {
  return !!(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button);
}
