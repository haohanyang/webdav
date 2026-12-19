import { UserManager } from "oidc-client-ts";

export interface AppConfig {
  authEnabled: boolean;
  issuer?: string;
  clientId?: string;
  audience?: string;
  davPrefix: string;
}

export const POPUP_CALLBACK_PATH = "/auth/popup-callback";

export async function loadConfig(): Promise<AppConfig> {
  const res = await fetch("/config.json");
  if (!res.ok) throw new Error(`Failed to load config: ${res.status}`);
  return res.json();
}

// Authorization Code + PKCE as a public client (no client secret). The
// sign-in runs in a popup; the popup lands on POPUP_CALLBACK_PATH, which hands
// the result back to this window. User state lives in sessionStorage
// (oidc-client-ts default), so it survives reloads but not closing the tab.
export function createUserManager(cfg: AppConfig): UserManager {
  const callback = window.location.origin + POPUP_CALLBACK_PATH;
  return new UserManager({
    authority: cfg.issuer!,
    client_id: cfg.clientId!,
    redirect_uri: callback,
    popup_redirect_uri: callback,
    response_type: "code",
    scope: "openid profile email",
    // Auth0 only issues a JWT access token when an API audience is requested.
    extraQueryParams: { audience: cfg.audience! },
    automaticSilentRenew: false,
    popupWindowFeatures: { width: 480, height: 680 },
  });
}
