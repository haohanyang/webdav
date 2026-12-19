package main

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
)

const linkTTL = time.Hour

// authenticator validates Auth0 access tokens sent by the single-page app as
// "Authorization: Bearer <jwt>". The server holds no sessions and no client
// secret: it only verifies signatures against the issuer's JWKS. Any user with
// a valid token is allowed.
//
// <img>/<video> elements can't send headers, so an authenticated client can
// also ask for a signed, expiring, read-only link to a single path.
type authenticator struct {
	verifier *oidc.IDTokenVerifier
	key      []byte // HMAC key for signed links; regenerated on restart
}

func newAuthenticator(ctx context.Context, issuer, audience string) (*authenticator, error) {
	provider, err := oidc.NewProvider(ctx, issuer)
	if err != nil {
		return nil, err
	}
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		return nil, err
	}
	return &authenticator{
		// The access token's "aud" must contain our API identifier.
		verifier: provider.Verifier(&oidc.Config{ClientID: audience}),
		key:      key,
	}, nil
}

func (a *authenticator) sign(path string, exp int64) string {
	mac := hmac.New(sha256.New, a.key)
	mac.Write([]byte(path + "\n" + strconv.FormatInt(exp, 10)))
	return hex.EncodeToString(mac.Sum(nil))
}

// validLink reports whether r is a GET/HEAD carrying a valid, unexpired signature for its path.
func (a *authenticator) validLink(r *http.Request) bool {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		return false
	}
	q := r.URL.Query()
	exp, err := strconv.ParseInt(q.Get("exp"), 10, 64)
	if err != nil || time.Now().Unix() > exp {
		return false
	}
	return hmac.Equal([]byte(q.Get("sig")), []byte(a.sign(r.URL.Path, exp)))
}

// requireBearer admits only requests with a valid bearer token.
func (a *authenticator) requireBearer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || raw == "" {
			unauthorized(w)
			return
		}
		_, err := a.verifier.Verify(r.Context(), raw)
		if err != nil {
			unauthorized(w)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// middleware protects the WebDAV endpoint: a bearer token, or a signed read-only link.
func (a *authenticator) middleware(next http.Handler) http.Handler {
	bearer := a.requireBearer(next)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if a.validLink(r) {
			next.ServeHTTP(w, r)
			return
		}
		bearer.ServeHTTP(w, r)
	})
}

// linkHandler (bearer-protected) returns {"url": "<path>?exp=..&sig=.."} for ?path=<path under prefix>.
func (a *authenticator) linkHandler(prefix string) http.Handler {
	return a.requireBearer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// "path" is an escaped URL path as the client uses it (e.g. /dav/a%20b.mp4).
		// Work with the decoded form so signing matches r.URL.Path on the way back in.
		parsed, err := url.Parse(r.URL.Query().Get("path"))
		p := ""
		if err == nil {
			p = parsed.Path
		}
		if p != prefix && !strings.HasPrefix(p, prefix+"/") {
			http.Error(w, "Bad path", http.StatusBadRequest)
			return
		}
		exp := time.Now().Add(linkTTL).Unix()
		u := url.URL{Path: p, RawQuery: url.Values{
			"exp": {strconv.FormatInt(exp, 10)},
			"sig": {a.sign(p, exp)},
		}.Encode()}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		json.NewEncoder(w).Encode(map[string]string{"url": u.String()})
	}))
}

func unauthorized(w http.ResponseWriter) {
	w.Header().Set("WWW-Authenticate", `Bearer realm="WebDAV"`)
	http.Error(w, "Unauthorized", http.StatusUnauthorized)
}
