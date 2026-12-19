import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import LoginIcon from "@mui/icons-material/Login";

export function SignIn({ onSignIn }: { onSignIn: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function click() {
    setBusy(true);
    setError("");
    try {
      await onSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", p: 2 }}>
      <Paper variant="outlined" sx={{ p: 4, maxWidth: 380, width: "100%", textAlign: "center" }}>
        <Box component="img" src="/icon.svg" alt="" sx={{ width: 48, height: 48, mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          WebDAV File Server
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Sign in to browse your files.
        </Typography>
        {error && (
          <Alert severity="error" sx={{ mb: 2, textAlign: "left" }}>
            {error}
          </Alert>
        )}
        <Button fullWidth variant="contained" startIcon={<LoginIcon />} disabled={busy} onClick={click}>
          {busy ? "Waiting for sign-in window…" : "Sign in with SSO"}
        </Button>
      </Paper>
    </Box>
  );
}
