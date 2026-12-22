import { test as base, expect, type Page } from '@playwright/test';

/** What the fake Google verifier of apps/api reads from a `fake.` token. */
export interface FakeGoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

/**
 * Same format as `fakeGoogleIdToken` in apps/api
 * (src/providers/google-identity/fake-google-id-token-verifier.ts): `fake.`
 * followed by the base64url JSON of the identity.
 */
export const fakeGoogleIdToken = (identity: FakeGoogleIdentity): string =>
  `fake.${Buffer.from(JSON.stringify(identity)).toString('base64url')}`;

/** A new Google identity per call, so tests never share a user. */
export const newGoogleIdentity = (
  overrides: Partial<FakeGoogleIdentity> = {},
): FakeGoogleIdentity => {
  const id = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return {
    sub: id,
    email: `${id}@example.com`,
    emailVerified: true,
    name: 'E2E Tester',
    picture: null,
    ...overrides,
  };
};

const GSI_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

/** Accessible name of the button the fake GIS script renders. */
export const FAKE_GOOGLE_BUTTON_NAME = 'Fake Google sign-in';

// Stands in for the Google Identity Services script: `initialize` keeps the
// callback, `renderButton` draws a plain button that hands the callback the
// token stored by `signInWithGoogle`.
const FAKE_GSI_SCRIPT = `
(() => {
  let callback = null;
  window.google = {
    accounts: {
      id: {
        initialize: (config) => { callback = config.callback; },
        renderButton: (parent) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = ${JSON.stringify(FAKE_GOOGLE_BUTTON_NAME)};
          button.addEventListener('click', () => {
            if (callback && window.__e2eGoogleIdToken) {
              callback({ credential: window.__e2eGoogleIdToken });
            }
          });
          parent.replaceChildren(button);
        },
      },
    },
  };
})();
`;

/**
 * The style URL the map requests with the tilemap key of the e2e web build
 * (`NEXT_PUBLIC_VIETMAP_TILEMAP_KEY` in playwright.config.ts): the raster
 * style of VietMap.
 */
export const VIETMAP_STYLE_URL =
  'https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=e2e-tilemap-key';

/** A valid style with nothing to draw, so the map asks for no tile or font. */
export const EMPTY_MAP_STYLE = { version: 8, sources: {}, layers: [] };

const isLocal = (url: string): boolean => {
  const { hostname, protocol } = new URL(url);
  return (
    protocol === 'data:' ||
    protocol === 'blob:' ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1'
  );
};

/**
 * Playwright `test` for browser e2e: no request leaves the machine. Two
 * outside URLs are answered here in place of their hosts: the GIS script (by
 * the fake above, so Google is never called) and the one VietMap style URL (by
 * an empty style, so VietMap is never called). Every other request outside
 * localhost is aborted, also to those two hosts. Import `test` and `expect`
 * from here, not from '@playwright/test'.
 */
export const test = base.extend({
  // `provide` is Playwright's `use`, renamed so the React hooks rule skips it.
  context: async ({ context }, provide) => {
    await context.route('**/*', async (route) => {
      const url = route.request().url();
      if (url.startsWith(GSI_SCRIPT_URL)) {
        await route.fulfill({
          contentType: 'text/javascript',
          body: FAKE_GSI_SCRIPT,
        });
        return;
      }
      if (url === VIETMAP_STYLE_URL) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(EMPTY_MAP_STYLE),
        });
        return;
      }
      if (isLocal(url)) {
        await route.continue();
        return;
      }
      await route.abort('blockedbyclient');
    });
    await provide(context);
  },
});

export { expect };

/** Signs in through the fake Google button as `identity`. */
export const signInWithGoogle = async (
  page: Page,
  identity: FakeGoogleIdentity,
): Promise<void> => {
  const token = fakeGoogleIdToken(identity);
  await page.evaluate((idToken) => {
    (window as unknown as { __e2eGoogleIdToken: string }).__e2eGoogleIdToken =
      idToken;
  }, token);
  await page.getByRole('button', { name: FAKE_GOOGLE_BUTTON_NAME }).click();
};
