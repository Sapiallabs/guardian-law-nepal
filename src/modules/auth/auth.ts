import "server-only";
import { createAuthConfiguration } from "./auth.config";

export const auth = createAuthConfiguration({
  allowRegistration: false,
  includeNextCookies: true,
});

// This instance is never mounted as a route. It lets a verified Super Admin
// provision password credentials without creating a browser session for the
// newly created account.
export const provisioningAuth = createAuthConfiguration({
  allowRegistration: true,
  includeNextCookies: false,
});
