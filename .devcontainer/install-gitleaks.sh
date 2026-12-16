#!/usr/bin/env bash
# Installs gitleaks in the devcontainer so the lefthook pre-commit secret scan
# works here too. Same version as CI (.github/workflows/ci.yml); the archive is
# checked against the SHA-256 published in the release's checksums file.
set -euo pipefail

VERSION=8.30.1
case "$(uname -m)" in
  x86_64)
    ARCH=x64
    SHA256=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
    ;;
  aarch64 | arm64)
    ARCH=arm64
    SHA256=e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080
    ;;
  *)
    echo "install-gitleaks: unsupported architecture $(uname -m)" >&2
    exit 1
    ;;
esac

if command -v gitleaks >/dev/null 2>&1 && gitleaks version | grep -qx "$VERSION"; then
  exit 0
fi

ARCHIVE="gitleaks_${VERSION}_linux_${ARCH}.tar.gz"
WORKDIR="$(mktemp -d)"
cd "$WORKDIR"
curl -sSfL -o "$ARCHIVE" \
  "https://github.com/gitleaks/gitleaks/releases/download/v${VERSION}/${ARCHIVE}"
echo "${SHA256}  ${ARCHIVE}" | sha256sum -c -
tar -xzf "$ARCHIVE" gitleaks
sudo install -m 0755 gitleaks /usr/local/bin/gitleaks
gitleaks version
