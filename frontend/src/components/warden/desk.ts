/**
 * Runs one desk action at a time, reports the outcome and reloads the desk.
 * `key` names the item being updated, such as "pass-3". The action returns the success message.
 */
export type DeskAct = (key: string, action: () => Promise<string>) => Promise<void>;
