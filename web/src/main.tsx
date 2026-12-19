import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import CssBaseline from "@mui/material/CssBaseline";
import Typography from "@mui/material/Typography";
import { App } from "./App";
import { POPUP_CALLBACK_PATH, createUserManager, loadConfig } from "./auth";

const root = createRoot(document.getElementById("root")!);

function Message({ children }: { children: string }) {
  return (
    <>
      <CssBaseline />
      <Typography color="text.secondary" align="center" sx={{ p: 10 }}>
        {children}
      </Typography>
    </>
  );
}

async function start() {
  const cfg = await loadConfig();

  // This same bundle runs inside the sign-in popup. On the callback route it
  // passes the authorization response to the opener window, then closes itself.
  if (window.location.pathname === POPUP_CALLBACK_PATH) {
    root.render(<Message>Signing in…</Message>);
    if (cfg.authEnabled) await createUserManager(cfg).signinPopupCallback();
    return;
  }

  root.render(
    <StrictMode>
      <CssBaseline />
      <App cfg={cfg} />
    </StrictMode>,
  );
}

start().catch((err) => root.render(<Message>{`Failed to start: ${err}`}</Message>));
