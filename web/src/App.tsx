import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "oidc-client-ts";
import { type AppConfig, createUserManager } from "./auth";
import { DavClient, HttpError } from "./dav";
import { FileBrowser } from "./FileBrowser";
import { Header } from "./Header";
import { SignIn } from "./SignIn";

export function App({ cfg }: { cfg: AppConfig }) {
  const manager = useMemo(() => (cfg.authEnabled ? createUserManager(cfg) : null), [cfg]);
  // undefined = still reading the stored session
  const [user, setUser] = useState<User | null | undefined>(manager ? undefined : null);

  useEffect(() => {
    if (!manager) return;
    const set = (u: User | null) => setUser(u && !u.expired ? u : null);
    manager.getUser().then(set);
    const clear = () => setUser(null);
    manager.events.addUserLoaded(set);
    manager.events.addUserUnloaded(clear);
    manager.events.addAccessTokenExpired(clear);
    return () => {
      manager.events.removeUserLoaded(set);
      manager.events.removeUserUnloaded(clear);
      manager.events.removeAccessTokenExpired(clear);
    };
  }, [manager]);

  const signIn = useCallback(async () => {
    setUser(await manager!.signinPopup());
  }, [manager]);

  const signOut = useCallback(() => manager?.removeUser(), [manager]);

  const dav = useMemo(
    () => new DavClient(cfg.davPrefix, () => user?.access_token),
    [cfg.davPrefix, user],
  );

  // A 401 means the token is expired or invalid: drop the session.
  const onError = useCallback(
    (err: unknown) => {
      if (err instanceof HttpError && err.status === 401) signOut();
    },
    [signOut],
  );

  if (user === undefined) return null;
  if (manager && !user) return <SignIn onSignIn={signIn} />;

  return (
    <>
      {manager && user && <Header profile={user.profile} onSignOut={signOut} />}
      <FileBrowser dav={dav} onError={onError} onSignOut={manager ? signOut : undefined} />
    </>
  );
}
