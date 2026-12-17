// Minimal types for the Google Identity Services script
// (https://accounts.google.com/gsi/client), only what GoogleSignInButton uses.

interface GoogleCredentialResponse {
  /** The Google ID token (JWT) sent to `POST /auth/google`. */
  credential: string;
}

interface GoogleIdConfiguration {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
}

interface GoogleButtonOptions {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  locale?: string;
}

interface GoogleAccountsId {
  initialize: (config: GoogleIdConfiguration) => void;
  renderButton: (parent: HTMLElement, options: GoogleButtonOptions) => void;
}

interface Window {
  google?: { accounts: { id: GoogleAccountsId } };
}
