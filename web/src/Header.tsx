import { useState } from "react";
import type { UserProfile } from "oidc-client-ts";
import AppBar from "@mui/material/AppBar";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import LogoutIcon from "@mui/icons-material/Logout";

export function Header({ profile, onSignOut }: { profile: UserProfile; onSignOut: () => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const initial = (profile.email || profile.name || "?").charAt(0).toUpperCase();

  return (
    <AppBar position="sticky" color="default" elevation={1}>
      <Toolbar variant="dense" sx={{ justifyContent: "flex-end" }}>
        <Button color="inherit" onClick={(e) => setAnchor(e.currentTarget)} sx={{ textTransform: "none", gap: 1 }}>
          <Avatar src={profile.picture} sx={{ width: 28, height: 28, fontSize: 14 }}>
            {initial}
          </Avatar>
          {profile.name}
        </Button>
        <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
          <Box sx={{ px: 2, py: 1, maxWidth: 280 }}>
            {profile.name && <Typography noWrap>{profile.name}</Typography>}
            {profile.email && (
              <Typography variant="body2" color="text.secondary" noWrap>
                {profile.email}
              </Typography>
            )}
          </Box>
          <MenuItem
            onClick={() => {
              setAnchor(null);
              onSignOut();
            }}
          >
            <ListItemIcon>
              <LogoutIcon fontSize="small" />
            </ListItemIcon>
            Sign out
          </MenuItem>
        </Menu>
      </Toolbar>
    </AppBar>
  );
}
