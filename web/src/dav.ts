export interface Entry {
  name: string;
  isDir: boolean;
  size: number;
  modified?: Date;
  mime: string;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const DAV = "DAV:";

const PROPFIND_BODY = `<?xml version="1.0" encoding="utf-8"?>
<propfind xmlns="DAV:"><prop>
  <resourcetype/><getcontentlength/><getlastmodified/><getcontenttype/>
</prop></propfind>`;

/** Minimal WebDAV client; every request carries the bearer token. */
export class DavClient {
  constructor(
    private prefix: string,
    private getToken: () => string | undefined,
  ) {}

  /** URL for a path given as decoded segments. Directories end with "/". */
  url(segments: string[], dir = false): string {
    const path = segments.map(encodeURIComponent).join("/");
    return this.prefix + "/" + path + (dir && segments.length ? "/" : "");
  }

  private async request(method: string, url: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    const token = this.getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const res = await fetch(url, { ...init, method, headers });
    if (!res.ok) throw new HttpError(res.status, `${res.status} ${res.statusText}`);
    return res;
  }

  async list(segments: string[]): Promise<Entry[]> {
    const url = this.url(segments, true);
    const res = await this.request("PROPFIND", url, {
      headers: { Depth: "1", "Content-Type": "application/xml" },
      body: PROPFIND_BODY,
    });
    const doc = new DOMParser().parseFromString(await res.text(), "application/xml");
    const self = decodePath(url);

    const entries: Entry[] = [];
    for (const r of Array.from(doc.getElementsByTagNameNS(DAV, "response"))) {
      const href = r.getElementsByTagNameNS(DAV, "href")[0]?.textContent ?? "";
      const hrefPath = decodePath(new URL(href, window.location.origin).pathname);
      if (hrefPath === self) continue;
      const text = (tag: string) => r.getElementsByTagNameNS(DAV, tag)[0]?.textContent ?? "";
      const modified = text("getlastmodified");
      entries.push({
        name: hrefPath.split("/").pop() ?? "",
        isDir: r.getElementsByTagNameNS(DAV, "collection").length > 0,
        size: Number(text("getcontentlength")) || 0,
        modified: modified ? new Date(modified) : undefined,
        mime: text("getcontenttype"),
      });
    }
    return entries.sort(
      (a, b) =>
        Number(b.isDir) - Number(a.isDir) ||
        a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
    );
  }

  async upload(dir: string[], file: File) {
    await this.request("PUT", this.url([...dir, file.name]), { body: file });
  }

  async remove(segments: string[], isDir: boolean) {
    await this.request("DELETE", this.url(segments, isDir));
  }

  async rename(dir: string[], oldName: string, newName: string, isDir: boolean) {
    const destination = window.location.origin + this.url([...dir, newName], isDir);
    await this.request("MOVE", this.url([...dir, oldName], isDir), {
      headers: { Destination: destination, Overwrite: "F" },
    });
  }

  /**
   * A URL usable in <img>/<video>/<a>, which can't send the bearer token. With
   * SSO the server mints a signed, expiring, read-only link; without auth the
   * plain URL works.
   */
  async link(segments: string[]): Promise<string> {
    const url = this.url(segments);
    if (!this.getToken()) return url;
    const res = await this.request("GET", "/auth/link?path=" + encodeURIComponent(url));
    return (await res.json()).url;
  }
}

/** Decode per segment (servers encode differently than encodeURIComponent) and drop trailing slashes. */
function decodePath(p: string) {
  return p.replace(/\/+$/, "").split("/").map(decodeURIComponent).join("/");
}
