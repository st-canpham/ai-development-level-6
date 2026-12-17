// Stub helper (L6 commit order): every use is replaced by the implementation
// commit, and this file is deleted with the last one.
export const notImplemented = (...args: unknown[]): never => {
  throw new Error('not implemented', { cause: args });
};
