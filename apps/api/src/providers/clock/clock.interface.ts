/** Current time. Injected so tests can pin it (token expiry boundaries). */
export type Clock = () => Date;

export const CLOCK = Symbol('CLOCK');
