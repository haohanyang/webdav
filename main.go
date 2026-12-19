package main

import (
	"context"
	"embed"
	"encoding/json"
	"io/fs"
	"log"
	"net/http"
	"path"
	"strings"

	"golang.org/x/net/webdav"
)

// The React app, built by `npm run build` in ./web.
//
//go:embed all:web/dist
var distFS embed.FS

// spaHandler serves the built web app and falls back to index.html so that
// client-side routes (/browse/..., /auth/popup-callback) survive a reload.
func spaHandler() http.Handler {
	dist, err := fs.Sub(distFS, "web/dist")
	if err != nil {
		log.Fatal(err)
	}
	files := http.FileServerFS(dist)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if name != "" {
			if info, err := fs.Stat(dist, name); err == nil && !info.IsDir() {
				if strings.HasPrefix(name, "assets/") { // content-hashed by Vite
					w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
				}
				files.ServeHTTP(w, r)
				return
			}
		}
		w.Header().Set("Cache-Control", "no-cache")
		http.ServeFileFS(w, r, dist, "index.html")
	})
}

// clientConfig is served at /config.json so one build works for any deployment.
type clientConfig struct {
	AuthEnabled bool   `json:"authEnabled"`
	Issuer      string `json:"issuer,omitempty"`
	ClientID    string `json:"clientId,omitempty"`
	Audience    string `json:"audience,omitempty"`
	DavPrefix   string `json:"davPrefix"`
}

func main() {
	envCfg, err := loadConfig()
	if err != nil {
		log.Fatal(err)
	}

	hasOIDC := envCfg.oidcIssuer != "" || envCfg.oidcClientID != "" || envCfg.oidcAudience != ""
	if envCfg.noAuth == hasOIDC {
		log.Fatalf("set either %s=true, or %s, %s and %s",
			envNoAuth, envOIDCIssuer, envOIDCClientID, envOIDCAudience)
	}

	client := clientConfig{AuthEnabled: hasOIDC, DavPrefix: envCfg.prefixPath}
	var protect func(http.Handler) http.Handler = func(h http.Handler) http.Handler { return h }
	var linkHandler http.Handler // signed-link endpoint, SSO mode only

	if hasOIDC {
		if envCfg.oidcIssuer == "" || envCfg.oidcClientID == "" || envCfg.oidcAudience == "" {
			log.Fatalf("%s, %s and %s are all required for SSO", envOIDCIssuer, envOIDCClientID, envOIDCAudience)
		}
		// Auth0 issuers end with a slash and must match the token's "iss" exactly.
		client.Issuer = strings.TrimRight(envCfg.oidcIssuer, "/")
		client.ClientID = envCfg.oidcClientID
		client.Audience = envCfg.oidcAudience

		auth, err := newAuthenticator(context.Background(), client.Issuer+"/", envCfg.oidcAudience)
		if err != nil {
			log.Fatalf("Failed to initialize OIDC provider: %v", err)
		}
		protect = auth.middleware
		linkHandler = auth.linkHandler(envCfg.prefixPath)
	}

	webdavHandler := &webdav.Handler{
		Prefix:     envCfg.prefixPath,
		FileSystem: webdav.Dir(envCfg.dir),
		LockSystem: webdav.NewMemLS(),
		Logger: func(r *http.Request, err error) {
			if err != nil {
				log.Printf("ERROR: %s %s: %v", r.Method, r.URL.Path, err)
			}
		},
	}

	mux := http.NewServeMux()
	dav := protect(webdavHandler)
	mux.Handle(envCfg.prefixPath, dav)
	mux.Handle(envCfg.prefixPath+"/", dav)
	if linkHandler != nil {
		mux.Handle("/auth/link", linkHandler)
	}
	mux.HandleFunc("/config.json", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-cache")
		json.NewEncoder(w).Encode(client)
	})
	mux.Handle("/", spaHandler())

	port := envCfg.port
	if port == "" {
		port = "8080"
	}
	addr := ":" + port
	log.Printf("Serving %s on %s at %s (sso: %t)", envCfg.dir, addr, envCfg.prefixPath, client.AuthEnabled)
	if err := http.ListenAndServe(addr, mux); err != nil {
		log.Fatal(err)
	}
}
