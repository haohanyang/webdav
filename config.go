package main

import (
	"fmt"
	"os"
	"path"
	"strings"
)

const (
	envDir          = "WEBDAV_DIR"
	envPort         = "WEBDAV_PORT"
	envPrefix       = "WEBDAV_PREFIX"
	envNoAuth       = "WEBDAV_NO_AUTH"
	envOIDCIssuer   = "WEBDAV_OIDC_ISSUER"
	envOIDCClientID = "WEBDAV_OIDC_CLIENT_ID"
	envOIDCAudience = "WEBDAV_OIDC_AUDIENCE"
)

// First path segments used by the web app; the WebDAV prefix must not shadow them.
var reservedPrefixes = []string{"assets", "auth", "browse", "config.json", "icon.png", "icon.svg"}

type config struct {
	dir          string
	port         string
	prefixPath   string
	noAuth       bool
	oidcIssuer   string
	oidcClientID string
	oidcAudience string
}

func loadConfig() (config, error) {
	cfg := config{
		dir:          os.Getenv(envDir),
		port:         os.Getenv(envPort),
		noAuth:       os.Getenv(envNoAuth) != "",
		oidcIssuer:   strings.TrimSpace(os.Getenv(envOIDCIssuer)),
		oidcClientID: strings.TrimSpace(os.Getenv(envOIDCClientID)),
		oidcAudience: strings.TrimSpace(os.Getenv(envOIDCAudience)),
	}

	if cfg.dir == "" {
		return config{}, fmt.Errorf("%s environment variable is required", envDir)
	}

	prefix := strings.TrimSpace(os.Getenv(envPrefix))
	if prefix == "" {
		prefix = "dav"
	}
	cfg.prefixPath = path.Clean("/" + strings.Trim(prefix, "/"))
	if cfg.prefixPath == "/" || cfg.prefixPath == "." {
		return config{}, fmt.Errorf("%s must be a non-empty path (default: dav)", envPrefix)
	}
	first, _, _ := strings.Cut(strings.TrimPrefix(cfg.prefixPath, "/"), "/")
	for _, r := range reservedPrefixes {
		if first == r {
			return config{}, fmt.Errorf("%s must not start with %q (used by the web app)", envPrefix, r)
		}
	}

	return cfg, nil
}
