import { useCallback, useEffect, useRef, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Snackbar from "@mui/material/Snackbar";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import DeleteIcon from "@mui/icons-material/Delete";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import EditIcon from "@mui/icons-material/Edit";
import FolderIcon from "@mui/icons-material/Folder";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import UploadIcon from "@mui/icons-material/Upload";
import { type DavClient, type Entry, HttpError } from "./dav";

const BASE = "/browse";

function pathToSegments(pathname: string): string[] {
  const rest = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : "";
  return rest.split("/").filter(Boolean).map(decodeURIComponent);
}

function segmentsToPath(segments: string[]): string {
  return BASE + "/" + segments.map(encodeURIComponent).join("/") + (segments.length ? "/" : "");
}

function humanSize(n: number): string {
  if (n >= 1 << 30) return (n / (1 << 30)).toFixed(1) + " GB";
  if (n >= 1 << 20) return (n / (1 << 20)).toFixed(1) + " MB";
  if (n >= 1 << 10) return (n / (1 << 10)).toFixed(1) + " KB";
  return n + " B";
}

function formatDate(d?: Date): string {
  return d ? d.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "";
}

interface Props {
  dav: DavClient;
  onError: (err: unknown) => void;
  onSignOut?: () => void;
}

export function FileBrowser({ dav, onError, onSignOut }: Props) {
  const [segments, setSegments] = useState(() => pathToSegments(window.location.pathname));
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [menu, setMenu] = useState<{ entry: Entry; anchor: HTMLElement } | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  // Canonicalise "/" to "/browse/" and follow back/forward.
  useEffect(() => {
    if (!window.location.pathname.startsWith(BASE)) {
      window.history.replaceState(null, "", segmentsToPath([]));
    }
    const onPop = () => setSegments(pathToSegments(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    document.title = "Index of /" + segments.join("/");
  }, [segments]);

  const load = useCallback(async () => {
    setError(null);
    try {
      setEntries(await dav.list(segments));
    } catch (err) {
      setEntries(null);
      onError(err);
      setError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [dav, segments, onError]);

  useEffect(() => {
    load();
  }, [load]);

  function navigate(next: string[]) {
    window.history.pushState(null, "", segmentsToPath(next));
    setSegments(next);
    setEntries(null);
  }

  async function run(action: () => Promise<void>, what: string) {
    try {
      await action();
    } catch (err) {
      alert(`${what} failed: ${err instanceof Error ? err.message : err}`);
      onError(err);
    }
  }

  async function upload(files: File[]) {
    if (!files.length) return;
    let done = 0;
    const progress = () => setUploading(`Uploading ${done}/${files.length}…`);
    progress();
    await run(async () => {
      await Promise.all(
        files.map((f) =>
          dav.upload(segments, f).then(() => {
            done++;
            progress();
          }),
        ),
      );
    }, "Upload");
    setUploading(null);
    if (fileInput.current) fileInput.current.value = "";
    load();
  }

  async function rename(e: Entry) {
    setMenu(null);
    const newName = prompt(`Rename "${e.name}" to:`, e.name);
    if (!newName || newName === e.name) return;
    await run(() => dav.rename(segments, e.name, newName, e.isDir), "Rename");
    load();
  }

  // Copies a short-lived signed link (valid for one hour) that works without signing in.
  async function copyUrl(e: Entry) {
    setMenu(null);
    try {
      const url = new URL(await dav.link([...segments, e.name]), window.location.origin);
      await navigator.clipboard.writeText(url.href);
      setNotice("URL copied to clipboard");
    } catch (err) {
      alert(`Copy failed: ${err instanceof Error ? err.message : err}`);
      onError(err);
    }
  }

  async function remove(e: Entry) {
    setMenu(null);
    if (!confirm(`Delete "${e.name}"?`)) return;
    await run(() => dav.remove([...segments, e.name], e.isDir), "Delete");
    load();
  }

  // Open the tab synchronously (inside the click) so popup blockers allow it,
  // then point it at a short-lived signed link. The browser shows images,
  // video, PDFs etc. inline and downloads anything it can't display.
  async function openFile(e: Entry) {
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const url = await dav.link([...segments, e.name]);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (err) {
      tab?.close();
      alert(`Open failed: ${err instanceof Error ? err.message : err}`);
      onError(err);
    }
  }

  const link = (target: string[]) => ({
    href: segmentsToPath(target),
    onClick: (ev: React.MouseEvent) => {
      ev.preventDefault();
      navigate(target);
    },
  });

  const forbidden = error instanceof HttpError && error.status === 403;

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 2, mb: 3 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="overline" color="text.secondary">
            File Browser
          </Typography>
          <Typography variant="h5" sx={{ fontFamily: "monospace", wordBreak: "break-all" }}>
            /{segments.join("/")}
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<UploadIcon />}
          disabled={uploading !== null || !entries}
          onClick={() => fileInput.current?.click()}
          sx={{ flexShrink: 0 }}
        >
          {uploading ?? "Upload"}
        </Button>
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          onChange={(e) => upload(Array.from(e.target.files ?? []))}
        />
      </Box>

      {error ? (
        <Alert
          severity="error"
          action={
            forbidden && onSignOut ? (
              <Button color="inherit" size="small" onClick={onSignOut}>
                Sign out
              </Button>
            ) : undefined
          }
        >
          {forbidden ? "Your account is not authorized to access this server." : `Failed to load: ${error.message}`}
        </Alert>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>MIME Type</TableCell>
                <TableCell>Modified</TableCell>
                <TableCell align="right">Size</TableCell>
                <TableCell padding="checkbox" />
              </TableRow>
            </TableHead>
            <TableBody>
              {segments.length > 0 && (
                <TableRow hover>
                  <TableCell colSpan={5}>
                    <Link {...link(segments.slice(0, -1))} underline="hover" sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
                      <ArrowBackIcon fontSize="small" /> ..
                    </Link>
                  </TableCell>
                </TableRow>
              )}
              {entries === null && (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ color: "text.secondary" }}>
                    Loading…
                  </TableCell>
                </TableRow>
              )}
              {entries?.map((e) => (
                <TableRow key={e.name} hover>
                  <TableCell>
                    {e.isDir ? (
                      <Link {...link([...segments, e.name])} underline="hover" sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
                        <FolderIcon sx={{ color: "warning.light" }} /> {e.name}
                      </Link>
                    ) : (
                      <Link
                        component="button"
                        underline="hover"
                        color="inherit"
                        onClick={() => openFile(e)}
                        sx={{ display: "inline-flex", alignItems: "center", gap: 1, textAlign: "left" }}
                      >
                        <DescriptionOutlinedIcon color="action" /> {e.name}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell sx={{ color: "text.secondary", fontFamily: "monospace" }}>{e.isDir ? "" : e.mime}</TableCell>
                  <TableCell sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>{formatDate(e.modified)}</TableCell>
                  <TableCell align="right" sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>
                    {e.isDir ? "—" : humanSize(e.size)}
                  </TableCell>
                  <TableCell padding="checkbox">
                    <IconButton aria-label="Actions" size="small" onClick={(ev) => setMenu({ entry: e, anchor: ev.currentTarget })}>
                      <MoreVertIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
        {menu && !menu.entry.isDir && (
          <MenuItem onClick={() => copyUrl(menu.entry)}>
            <ListItemIcon>
              <ContentCopyIcon fontSize="small" />
            </ListItemIcon>
            Copy URL
          </MenuItem>
        )}
        <MenuItem onClick={() => rename(menu!.entry)}>
          <ListItemIcon>
            <EditIcon fontSize="small" />
          </ListItemIcon>
          Rename
        </MenuItem>
        <MenuItem onClick={() => remove(menu!.entry)} sx={{ color: "error.main" }}>
          <ListItemIcon sx={{ color: "inherit" }}>
            <DeleteIcon fontSize="small" />
          </ListItemIcon>
          Delete
        </MenuItem>
      </Menu>

      <Snackbar open={!!notice} autoHideDuration={2500} onClose={() => setNotice("")} message={notice} />

      <Typography variant="caption" color="text.secondary" component="div" align="right" sx={{ mt: 2 }}>
        WebDAV File Server ·{" "}
        <Link href="https://github.com/haohanyang/webdav" target="_blank" rel="noopener" color="inherit">
          GitHub
        </Link>
      </Typography>
    </Container>
  );
}
