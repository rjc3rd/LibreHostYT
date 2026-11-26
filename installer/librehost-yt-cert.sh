#!/usr/bin/env bash
# LibreHost YT: the install's HTTPS certificate and its local certificate authority.
# Installed as /usr/local/sbin/librehost-yt-cert and run by the installer and by
# librehost-yt-cert.timer (at boot and every 10 minutes).
#
# One certificate, two ways to use it (owner, Nov 26, 2026):
#   - Most people click through the browser's one-time warning. To a browser that
#     doesn't know the authority, the certificate behaves like a self-signed one.
#   - Anyone who wants "Not secure" gone adds the "LibreHost YT Local Certificate
#     Authority" to their browser once (optional; the app shows how).
# The order doesn't matter: adding the authority after clicking through just works.
#
# The authority is made once, unique to this install, and lasts 20 years. About 90 days
# before it runs out it is replaced by a new one (and a new certificate); the app then
# tells people who added the old one to a browser to add the new one. It may only vouch for private
# addresses and names under .lan, .home.arpa and .local (X.509 name constraints), so
# even a stolen key couldn't fake a real website. Its key never leaves
# /etc/librehost-yt/private (0600 root).
# The site certificate covers this machine's private IPv4 addresses, yt.librehost.lan,
# <hostname>.local and any extra names from install.conf. It is reissued from the same
# authority when the names change or 30 days before it expires (825 days: the longest
# Apple devices accept), so browsers that trust the authority are never asked again.
set -euo pipefail
umask 022

DIR=${LIBREHOST_YT_ETC:-/etc/librehost-yt}   # overridable only for testing
own=(); [[ $EUID == 0 ]] && own=(-o root -g root)
PRIV=$DIR/private
CONF=$DIR/install.conf
CA_KEY=$PRIV/ca.key
CA_CRT=$DIR/ca.crt
SITE_KEY=$PRIV/site.key
SITE_CRT=$DIR/site.crt
NAMES_FILE=$DIR/cert-names.txt
CA_RENEWED=$DIR/ca-renewed.txt
FORCE=${1:-}
CA_DAYS=${LIBREHOST_YT_CA_DAYS:-7300}   # 20 years; overridable only for testing

install -d -m 0755 "$DIR"
install -d -m 0700 "$PRIV"

EXTRA_NAMES=""
# shellcheck disable=SC1090
[[ -f $CONF ]] && source "$CONF"

is_private_v4() {
  local a b
  IFS=. read -r a b _ _ <<<"$1"
  [[ $a == 10 ]] || [[ $a == 192 && $b == 168 ]] || [[ $a == 172 && $b -ge 16 && $b -le 31 ]]
}

# Names the authority may cover (must match the name constraints below).
allowed_name() { [[ $1 =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.(lan|home\.arpa|local)$ ]]; }

# ---- the names this certificate should cover ----
want=()
while read -r ip; do is_private_v4 "$ip" && want+=("$ip"); done < <(ip -4 -o addr show scope global 2>/dev/null | awk '{split($4, a, "/"); print a[1]}' | sort -u)
want+=("yt.librehost.lan")
host=$(hostname -s 2>/dev/null | tr 'A-Z' 'a-z' || true)
[[ -n $host ]] && allowed_name "$host.local" && want+=("$host.local")
for n in $EXTRA_NAMES; do allowed_name "$n" && want+=("$n"); done
mapfile -t want < <(printf '%s\n' "${want[@]}" | awk '!seen[$0]++')

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT

# ---- an authority that's about to run out is replaced ----
if [[ -s $CA_CRT ]] && ! openssl x509 -in "$CA_CRT" -noout -checkend $((90 * 86400)) >/dev/null; then
  mv -f "$CA_CRT" "$DIR/ca-old.crt"
  rm -f "$CA_KEY"
  date -u +%Y-%m-%d >"$CA_RENEWED"; chmod 0644 "$CA_RENEWED"
  echo "librehost-yt-cert: the local certificate authority was about to run out; making a new one"
fi

# ---- the local certificate authority, made once ----
if [[ ! -s $CA_KEY || ! -s $CA_CRT ]]; then
  cat >"$tmp/ca.cnf" <<'EOF'
[req]
distinguished_name = dn
prompt = no
[dn]
[v3_ca]
basicConstraints = critical, CA:TRUE, pathlen:0
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
nameConstraints = critical, permitted;IP:10.0.0.0/255.0.0.0, permitted;IP:172.16.0.0/255.240.0.0, permitted;IP:192.168.0.0/255.255.0.0, permitted;IP:fd00:0:0:0:0:0:0:0/ff00:0:0:0:0:0:0:0, permitted;DNS:lan, permitted;DNS:home.arpa, permitted;DNS:local
EOF
  openssl ecparam -name prime256v1 -genkey -noout -out "$tmp/ca.key"
  # The name people see in their browser's dialogs and certificate list; the machine's
  # name tells two installs (a VM and a Pi, say) apart.
  # The year tells an old and a new authority apart in a browser's list.
  openssl req -x509 -new -key "$tmp/ca.key" -sha256 -days "$CA_DAYS" \
    -subj "/O=LibreHost YT/CN=LibreHost YT Local Certificate Authority (${host:-this machine}, $(date -u +%Y))" \
    -config "$tmp/ca.cnf" -extensions v3_ca -out "$tmp/ca.crt"
  install -m 0600 "${own[@]}" "$tmp/ca.key" "$CA_KEY"
  install -m 0644 "${own[@]}" "$tmp/ca.crt" "$CA_CRT"
  rm -f "$SITE_CRT"   # a new authority always means a new site certificate
  echo "librehost-yt-cert: made this install's LibreHost YT Local Certificate Authority"
fi

# ---- does the site certificate need (re)issuing? ----
need=""
[[ -n $FORCE ]] && need="asked"
[[ -s $SITE_CRT && -s $SITE_KEY ]] || need="missing"
if [[ -z $need ]]; then
  have=$(openssl x509 -in "$SITE_CRT" -noout -ext subjectAltName 2>/dev/null | tail -n +2 | tr ',' '\n' | sed 's/^ *//; s/^DNS://; s/^IP Address://' | { grep -v '^$' || true; } | sort | tr '\n' ' ')
  wanted=$(printf '%s\n' "${want[@]}" | sort | tr '\n' ' ')
  [[ $have == "$wanted" ]] || need="names changed"
  openssl x509 -in "$SITE_CRT" -noout -checkend $((30 * 86400)) >/dev/null || need="expires soon"
  # Also replaces a self-signed certificate from an earlier test build.
  openssl verify -CAfile "$CA_CRT" "$SITE_CRT" >/dev/null 2>&1 || need="not signed by this install's authority"
fi

# One certificate from the authority, for these names.
issue() { # issue <key file> <certificate file>
  local san="" n
  for n in "${want[@]}"; do
    if [[ $n =~ ^[0-9.]+$ ]]; then san+="IP:$n,"; else san+="DNS:$n,"; fi
  done
  printf '%s\n' '[v3_site]' 'basicConstraints = critical, CA:FALSE' 'keyUsage = critical, digitalSignature' \
    'extendedKeyUsage = serverAuth' 'subjectKeyIdentifier = hash' 'authorityKeyIdentifier = keyid' "subjectAltName = ${san%,}" >"$tmp/site.cnf"
  openssl ecparam -name prime256v1 -genkey -noout -out "$tmp/new.key"
  openssl req -new -key "$tmp/new.key" -subj "/O=LibreHost YT/CN=${want[0]}" -out "$tmp/new.csr"
  openssl x509 -req -in "$tmp/new.csr" -CA "$CA_CRT" -CAkey "$CA_KEY" -sha256 -days 825 \
    -set_serial "0x$(openssl rand -hex 16)" -extfile "$tmp/site.cnf" -extensions v3_site -out "$tmp/new.crt" 2>/dev/null
  openssl verify -CAfile "$CA_CRT" "$tmp/new.crt" >/dev/null
  install -m 0600 "${own[@]}" "$tmp/new.key" "$1"
  install -m 0644 "${own[@]}" "$tmp/new.crt" "$2"
}

# The check port (8443) gets a second certificate of its own, from the same authority.
# A browser that clicked through the warning trusts only the main certificate, so the
# check port fails there; a browser that added the authority trusts both. That's how
# the app tells "authority added" from "clicked through" (Settings, the HTTP bar).
CHECK_KEY=$PRIV/check.key
CHECK_CRT=$DIR/check.crt
reload=""
if [[ -n $need ]]; then
  issue "$SITE_KEY" "$SITE_CRT"
  issue "$CHECK_KEY" "$CHECK_CRT"
  printf '%s\n' "${want[@]}" >"$NAMES_FILE.tmp" && chmod 0644 "$NAMES_FILE.tmp" && mv -f "$NAMES_FILE.tmp" "$NAMES_FILE"
  echo "librehost-yt-cert: certificate issued ($need): ${want[*]}"
  reload=1
else
  [[ -s $NAMES_FILE ]] || { printf '%s\n' "${want[@]}" >"$NAMES_FILE"; chmod 0644 "$NAMES_FILE"; }
  if [[ ! -s $CHECK_CRT || ! -s $CHECK_KEY ]] || ! openssl verify -CAfile "$CA_CRT" "$CHECK_CRT" >/dev/null 2>&1 \
     || ! openssl x509 -in "$CHECK_CRT" -noout -checkend $((30 * 86400)) >/dev/null; then
    issue "$CHECK_KEY" "$CHECK_CRT"
    echo "librehost-yt-cert: check-port certificate issued"
    reload=1
  fi
fi
if [[ -n $reload ]] && systemctl is-active --quiet nginx 2>/dev/null; then systemctl reload nginx; fi
