/**
 * The least width, CSS px, the app shell keeps for its content area beside
 * the side columns (client/web/lib/shell-room.ts), and so the most a list
 * screen may ask for before it gives up its two panes (MasterDetail). One
 * number for both, so opening or closing a side column at a desktop width
 * never flips a screen between one pane and two (T7).
 */
export const CONTENT_MIN = 680;
