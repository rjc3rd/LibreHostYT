#!/usr/bin/env bash
# LibreHost YT installer, for a fresh Debian 13 (trixie) machine inside your own
# network: its own VM or a Raspberry Pi, never a computer with a desktop. On a first install it
# asks one question: which time zone the machine's clock should use.
#
#   sudo bash install.sh                  install, or update (keeps your data)
#   sudo bash install.sh --allow-lan      let every device on your home network in
#   sudo bash install.sh --host-only      only the computer running this VM
#   sudo bash install.sh --name tv.lan    add a name to the HTTPS certificate (.lan, .home.arpa, .local)
#   sudo bash install.sh --timezone America/Chicago   set the clock's time zone without asking
#   sudo bash install.sh --uninstall      remove the app (your data is kept)
#   sudo bash install.sh --debug          show every command (for troubleshooting)
#
# (--auto-update is used by the app's own updater: it skips the system upgrade and packages.)
#
# Choices are remembered: a rerun without flags keeps them.
# Everything it prints is also saved to /var/log/librehost-yt-install.log.
set -Eeuo pipefail

APP=librehost-yt
LOG=/var/log/librehost-yt-install.log
ETC=/etc/librehost-yt
CONF=$ETC/install.conf
OPT=/opt/librehost-yt
DATA=/var/lib/librehost-yt
PORT=8080
SRC=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)

say()  { printf '%s\n' "$*"; }
bold() { printf '\033[1m%s\033[0m\n' "$*"; }
die()  {
  printf '\n\033[1;31mStopped:\033[0m %s\n' "$*" >&2
  if [[ ${STEP:-0} -le 1 ]]; then printf 'Nothing was changed.\n' >&2
  else printf 'Steps 1 to %s are done; running the installer again is safe.\n' "$((STEP - 1))" >&2; fi
  printf 'Full log: sudo less %s\n' "$LOG" >&2
  exit 1
}

usage() { sed -n '2,/^set -E/{/^#/p}' "$0" | sed 's/^# \{0,1\}//'; exit 0; }

# ---------------- options ----------------
ACCESS_FLAG=""; NAMES_FLAG=(); UNINSTALL=""; DEBUG=""; AUTO=""; TZ_FLAG=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --allow-lan) ACCESS_FLAG=lan ;;
    --host-only) ACCESS_FLAG=host ;;
    --name) [[ $# -ge 2 ]] || die "--name needs a name after it, e.g. --name tv.lan"; NAMES_FLAG+=("$(tr 'A-Z' 'a-z' <<<"$2")"); shift ;;
    --name=*) NAMES_FLAG+=("$(tr 'A-Z' 'a-z' <<<"${1#--name=}")") ;;
    --timezone) [[ $# -ge 2 ]] || die "--timezone needs a time zone name after it, e.g. --timezone America/Chicago"; TZ_FLAG=$2; shift ;;
    --timezone=*) TZ_FLAG=${1#--timezone=} ;;
    --uninstall) UNINSTALL=1 ;;
    --debug) DEBUG=1 ;;
    --auto-update) AUTO=1 ;;
    -h|--help) usage ;;
    *) die "Unknown option: $1 (see: bash install.sh --help)" ;;
  esac
  shift
done

# ---------------- root ----------------
if [[ $EUID -ne 0 ]]; then
  say "LibreHost YT needs to install system packages, so it must run as root."
  say "Run it again with sudo (you will be asked for your own password):"
  say ""
  say "    sudo bash $0 $*"
  say ""
  say "Already logged in as root? Then leave out \"sudo\"."
  exit 1
fi

# Everything from here on also goes to the log file.
touch "$LOG" && chmod 0600 "$LOG"
exec > >(tee -a "$LOG") 2>&1
printf '\n===== %s  install.sh %s =====\n' "$(date -u +%FT%TZ)" "$*" >>"$LOG"
[[ -n $DEBUG ]] && set -x

# A wrong --timezone stops here, before anything is changed (step 5 sets it).
if [[ -n $TZ_FLAG && $TZ_FLAG != UTC && $TZ_FLAG != Etc/UTC ]] && ! { [[ $TZ_FLAG =~ ^[A-Za-z][A-Za-z0-9_+/-]*$ && -f /usr/share/zoneinfo/$TZ_FLAG ]] \
  && timedatectl list-timezones 2>/dev/null | grep -qxF "$TZ_FLAG"; }; then
  die "--timezone $TZ_FLAG: that is not a time zone name this machine knows. Use a name such as America/Chicago or Europe/Berlin (list them all with: timedatectl list-timezones)."
fi

STEP=0; TOTAL=13; STEP_NAME=""
step() { STEP=$((STEP + 1)); STEP_NAME=$1; printf '\n\033[1m[%d/%d] %s\033[0m\n' "$STEP" "$TOTAL" "$1"; }
trap 'rc=$?; printf "\n\033[1;31mStopped at step %s (%s), line %s.\033[0m\n" "$STEP" "$STEP_NAME" "$LINENO" >&2; printf "Full log: sudo less %s\nRun the same command again with --debug for more detail.\n" "$LOG" >&2; exit $rc' ERR

export DEBIAN_FRONTEND=noninteractive
APT_OPTS=(-y -q -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold)

# ---------------- uninstall ----------------
if [[ -n $UNINSTALL ]]; then
  bold "Removing LibreHost YT"
  systemctl disable --now $APP.service $APP-cert.timer $APP-update.timer $APP-update.path $APP-ytdlp.timer $APP-ytdlp.path 2>/dev/null || true
  rm -f /etc/systemd/system/$APP-ytdlp.service /etc/systemd/system/$APP-ytdlp.timer /etc/systemd/system/$APP-ytdlp.path
  rm -f /etc/systemd/system/$APP.service /etc/systemd/system/$APP-cert.service /etc/systemd/system/$APP-cert.timer
  rm -f /etc/systemd/system/$APP-update.service /etc/systemd/system/$APP-update.timer /etc/systemd/system/$APP-update.path
  rm -f /usr/local/sbin/$APP-cert; rm -rf /usr/local/lib/$APP /var/cache/$APP-update /var/lib/$APP-updates "$DATA.restore"
  rm -f /etc/nginx/sites-enabled/$APP /etc/nginx/sites-available/$APP
  [[ -f /etc/nginx/sites-available/default && ! -e /etc/nginx/sites-enabled/default ]] && ln -s /etc/nginx/sites-available/default /etc/nginx/sites-enabled/default
  systemctl reload nginx 2>/dev/null || true
  rm -rf "$OPT"
  systemctl daemon-reload
  say "Done. The app is gone. Kept:"
  say "  - your data:                 $DATA"
  say "  - copies of your data from before the last updates: /var/backups/$APP-updates"
  say "  - the HTTPS certificate and the LibreHost YT Local Certificate Authority: $ETC"
  say "    (browsers you added the authority to keep a harmless entry; the box at the bottom of the app's"
  say "    Settings page showed how to remove it)"
  say "  - automatic system updates (Debian's unattended-upgrades) and installed packages"
  say "To delete your data, its copies, the certificate and the authority too:"
  say "  sudo rm -rf $DATA $DATA.after-failed-update /var/backups/$APP-updates $ETC"
  exit 0
fi

# ---------------- 1. checks ----------------
step "Checking this machine"
[[ -f $SRC/server/main.js && -d $SRC/node_modules/youtubei.js && -f $SRC/package.json ]] \
  || die "The app's files are not next to install.sh ($SRC). Unpack the whole release first (tar -xzf librehost-yt-*.tar.gz), then run install.sh from inside that folder."
APP_VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$SRC/package.json" | head -1)

# shellcheck disable=SC1091
. /etc/os-release
[[ ${VERSION_CODENAME:-} == trixie && ( ${ID:-} == debian || ${ID:-} == raspbian || ${ID_LIKE:-} == *debian* ) ]] \
  || die "This needs Debian 13 (trixie) or Raspberry Pi OS based on it. This machine runs: ${PRETTY_NAME:-unknown}."
say "  System: ${PRETTY_NAME:-Debian} on $(dpkg --print-architecture)"

# A dedicated machine only (owner, Nov 28, 2026): the installer takes over the whole machine
# (web ports, all system updates, a restart at 04:00 when one is needed), which must never
# happen to a computer someone works on. A login screen or a desktop means it is one. Debian
# starts "graphical.target" even without a desktop, so that alone proves nothing. No override.
# Updates by the app itself skip this (the machine passed it when the app was installed).
if [[ -z $AUTO ]]; then
  DESKTOP=""
  [[ -e /etc/systemd/system/display-manager.service ]] && DESKTOP="a login screen ($(basename "$(readlink -f /etc/systemd/system/display-manager.service)" .service))"
  if [[ -z $DESKTOP ]]; then
    DESKTOP=$(dpkg-query -W -f='${Package} ${db:Status-Abbrev}\n' task-desktop xserver-xorg-core xwayland gnome-shell plasma-workspace \
      xfce4-session cinnamon mate-session-manager lxqt-session lxsession wayfire labwc 2>/dev/null | awk '$2 == "ii" {print $1; exit}' || true)
    # (dpkg-query fails when none of them is installed: the normal case on a server)
    [[ -n $DESKTOP ]] && DESKTOP="a desktop ($DESKTOP)"
  fi
  [[ -z $DESKTOP ]] || die "This machine has $DESKTOP, so it looks like a computer people use every day. LibreHost YT takes over the machine it is installed on: it uses the web ports, installs all system updates automatically, and restarts the machine at night when an update needs it. Install it on its own VM, or on a Raspberry Pi with Raspberry Pi OS Lite, instead (see the install guide)."
  say "  Dedicated machine: no desktop found"
fi

free_mb=$(df -Pm / | awk 'NR==2 {print $4}')
[[ $free_mb -ge 1024 ]] || die "Not enough free disk space: ${free_mb} MB free, about 1 GB needed."
say "  Free disk space: ${free_mb} MB"

is_private_v4() { local a b; IFS=. read -r a b _ _ <<<"$1"; [[ $a == 10 ]] || [[ $a == 192 && $b == 168 ]] || [[ $a == 172 && $b -ge 16 && $b -le 31 ]]; }
not_internet_v4() { local a b; IFS=. read -r a b _ _ <<<"$1"; is_private_v4 "$1" || [[ $a == 127 || $a == 0 || $a -ge 224 ]] || [[ $a == 169 && $b == 254 ]] || [[ $a == 100 && $b -ge 64 && $b -le 127 ]]; }

mapfile -t ADDRS < <(ip -4 -o addr show scope global | awk '{split($4, a, "/"); print a[1]}' | sort -u)
for a in "${ADDRS[@]}"; do
  not_internet_v4 "$a" || die "This machine has a public internet address ($a). LibreHost YT has no login, so it only installs inside your own network (behind your home router), never on a server on the internet. There's no way around this."
done
IP=$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -1)
GATEWAY=$(ip -4 route show default 2>/dev/null | awk '{print $3; exit}')
[[ -n $IP ]] || IP=${ADDRS[0]:-}
[[ -n $IP ]] || die "This machine has no network address. Check that its network is connected."
is_private_v4 "$IP" || die "This machine's address ($IP) is not a home-network address."
say "  Address: $IP (router/host: ${GATEWAY:-none})"

if [[ -z $AUTO ]]; then
getent hosts deb.debian.org >/dev/null || die "Cannot look up deb.debian.org. This machine needs internet access (for updates and YouTube)."
timeout 10 bash -c 'exec 3<>/dev/tcp/deb.debian.org/80' 2>/dev/null || die "Cannot reach deb.debian.org. This machine needs internet access (for updates and YouTube)."
say "  Internet: OK"
fi

# Earlier choices, then this run's flags.
ACCESS=""; EXTRA_NAMES=""
# shellcheck disable=SC1090
[[ -f $CONF ]] && . "$CONF"
UPDATE=""; [[ -d $OPT/current ]] && UPDATE=1
if [[ -z $ACCESS_FLAG && -z $ACCESS ]]; then
  # A NAT VM's gateway is the computer running it; anything else is a home router.
  case "${GATEWAY:-}" in
    192.168.122.*|192.168.64.*|192.168.56.*) ACCESS=host; ACCESS_WHY="looks like a VM on your computer" ;;
    *) ACCESS=lan; ACCESS_WHY="looks like a machine on your home network" ;;
  esac
elif [[ -n $ACCESS_FLAG ]]; then
  ACCESS=$ACCESS_FLAG; ACCESS_WHY="your choice"
else
  ACCESS_WHY="kept from the last install"
fi
[[ $ACCESS == host && -z ${GATEWAY:-} ]] && { ACCESS=lan; ACCESS_WHY="no host computer found"; }
for n in "${NAMES_FLAG[@]}"; do
  [[ $n =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.(lan|home\.arpa|local)$ ]] \
    || die "--name $n: use a private name ending in .lan, .home.arpa or .local (a real domain name would hide the real website, and the certificate cannot cover it)."
  [[ " $EXTRA_NAMES " == *" $n "* ]] || EXTRA_NAMES="${EXTRA_NAMES:+$EXTRA_NAMES }$n"
done

# ---------------- 2. system updates ----------------
step "Updating the system (can take several minutes)"
if [[ -n $AUTO ]]; then
  say "  Skipped: this is the app's own update (Debian updates itself every night)."
else
apt-get update -q || die "apt-get update failed. Check the machine's internet access and /etc/apt/sources.list."
apt-get "${APT_OPTS[@]}" full-upgrade
apt-get "${APT_OPTS[@]}" autoremove --purge
fi

# ---------------- 3. packages ----------------
step "Installing what the app needs (Node.js, nginx, ...)"
if [[ -n $AUTO ]]; then
  for c in node nginx curl openssl tar; do command -v $c >/dev/null || die "$c is missing; run this installer by hand once (it installs it)."; done
  say "  Skipped: already installed."
else
apt-get "${APT_OPTS[@]}" install --no-install-recommends nodejs nginx curl openssl ca-certificates avahi-daemon unattended-upgrades iproute2
fi
NODE_V=$(node -e 'process.stdout.write(process.versions.node)')
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>20||(a===20&&b>=19)?0:1)' \
  || die "Node.js $NODE_V is too old (20.19 or newer needed)."
say "  Node.js $NODE_V, $(nginx -v 2>&1 | sed 's#.*/##; s/^/nginx /')"

# ---------------- 4. machine name ----------------
step "Machine name"
HOST=$(hostname -s)
if [[ $HOST == debian ]]; then
  hostnamectl set-hostname $APP 2>/dev/null || { echo $APP >/etc/hostname; hostname $APP; }
  if grep -qE '^127\.0\.1\.1[[:space:]]' /etc/hosts; then sed -i -E "s/^127\.0\.1\.1[[:space:]].*/127.0.1.1\t$APP/" /etc/hosts
  else printf '127.0.1.1\t%s\n' "$APP" >>/etc/hosts; fi
  HOST=$APP
  systemctl restart avahi-daemon 2>/dev/null || true
  say "  Renamed from Debian's default \"debian\" to \"$APP\" (shows at your next login)."
else
  say "  Keeping your machine name \"$HOST\"."
fi
systemctl enable --now avahi-daemon >/dev/null 2>&1 || true

# ---------------- 5. time zone ----------------
# The nightly jobs follow this machine's clock: app updates around 3 a.m., restarts at 4 a.m.
# when an update needs one, and the app shows every time in this zone. Asked once, on a first
# install (owner, Nov 28, 2026); updates and reinstalls keep what is set.
step "Time zone"
zone_now() { local z; z=$(timedatectl show -p Timezone --value 2>/dev/null || true)
  [[ -n $z ]] || z=$(readlink /etc/localtime 2>/dev/null | sed -n 's#.*zoneinfo/##p')
  case "$z" in ''|Etc/UTC|Etc/Universal|Universal|Zulu) z=UTC ;; esac; printf '%s' "$z"; }
zone_ok() { [[ $1 == UTC ]] || { [[ $1 =~ ^[A-Za-z][A-Za-z0-9_+/-]*$ && -f /usr/share/zoneinfo/$1 ]] \
  && timedatectl list-timezones 2>/dev/null | grep -qxF "$1"; }; }
zone_set() {
  timedatectl set-timezone "$1" 2>/dev/null || {
    ln -sfn "/usr/share/zoneinfo/$1" /etc/localtime && echo "$1" >/etc/timezone; }
}
zone_clock() { TZ=$1 date '+%-I:%M %p'; }
TZ_NOW=$(zone_now)
ZONES=(UTC America/New_York America/Chicago America/Denver America/Phoenix America/Los_Angeles America/Anchorage Pacific/Honolulu)
ZNAMES=("UTC" "Eastern time (New York)" "Central time (Chicago)" "Mountain time (Denver)" "Arizona (Phoenix, no daylight saving)" "Pacific time (Los Angeles)" "Alaska (Anchorage)" "Hawaii (Honolulu)")
zone_name() { local i; for i in "${!ZONES[@]}"; do [[ ${ZONES[$i]} == "$1" ]] && { printf '%s' "${ZNAMES[$i]}"; return; }; done; printf '%s' "$1"; }
TZ_NEW=""
if [[ -n $TZ_FLAG ]]; then
  [[ $TZ_FLAG == Etc/UTC ]] && TZ_FLAG=UTC
  zone_ok "$TZ_FLAG" || die "--timezone $TZ_FLAG: that is not a time zone name this machine knows. Use a name such as America/Chicago or Europe/Berlin (list them all with: timedatectl list-timezones)."
  TZ_NEW=$TZ_FLAG
elif [[ -n $AUTO || -n $UPDATE ]]; then
  :  # updates and reinstalls keep the clock as it is
elif ! ( : </dev/tty ) 2>/dev/null; then
  say "  Nobody is here to answer, so the clock stays as it is (to choose, run the installer with"
  say "  --timezone and a name such as America/Chicago)."
else
  exec 3</dev/tty
  say "  This machine's clock is set to $(zone_name "$TZ_NOW"), where it is $(zone_clock "$TZ_NOW") now."
  say "  LibreHost YT installs its updates around 3 a.m. and restarts the machine at 4 a.m. when"
  say "  an update needs it, both by this clock, so it should match where you live."
  say ""
  say "    1) Keep $(zone_name "$TZ_NOW")"
  n=2
  for i in "${!ZONES[@]}"; do
    [[ ${ZONES[$i]} == "$TZ_NOW" ]] && continue
    printf '    %d) %s\n' "$n" "${ZNAMES[$i]}"; PICK[$n]=${ZONES[$i]}; n=$((n + 1))
  done
  printf '    %d) Another time zone (you type its name, such as Europe/Berlin)\n' "$n"; OTHER=$n
  for try in 1 2 3; do
    printf '\n  Choose a number and press Enter (just Enter keeps it): '
    ans=""; read -r ans <&3 || ans=""; ans=${ans//[[:space:]]/}
    [[ -z $ans || $ans == 1 ]] && break
    if [[ $ans =~ ^[0-9]+$ && -n ${PICK[$ans]:-} ]]; then TZ_NEW=${PICK[$ans]}; break; fi
    typed=""
    if [[ $ans == "$OTHER" ]]; then
      printf '  Type the time zone name (for example Europe/London or Asia/Tokyo): '
      ans=""; read -r ans <&3 || ans=""; ans=${ans//[[:space:]]/}; typed=1
    fi
    [[ $ans == Etc/UTC ]] && ans=UTC
    if [[ -n $ans ]] && zone_ok "$ans"; then TZ_NEW=$ans; break; fi
    if [[ -n $typed ]]; then
      say "  This machine does not know a time zone called \"$ans\". Names look like America/Chicago or"
      say "  Europe/Berlin, and capital letters matter. Please try again."
    else
      say "  \"$ans\" is not one of the numbers above. Please try again."
    fi
  done
  exec 3<&-
fi
if [[ -n $TZ_NEW && $TZ_NEW != "$TZ_NOW" ]]; then
  zone_set "$TZ_NEW"
  TZ_NOW=$(zone_now)
  say "  The clock now uses $(zone_name "$TZ_NOW"), where it is $(zone_clock "$TZ_NOW")."
else
  say "  The clock stays on $(zone_name "$TZ_NOW"), where it is $(zone_clock "$TZ_NOW")."
fi

# ---------------- 6. app files ----------------
step "Installing LibreHost YT $APP_VERSION"
getent group $APP >/dev/null || groupadd --system $APP
id -u $APP >/dev/null 2>&1 || useradd --system --gid $APP --home-dir "$DATA" --no-create-home --shell /usr/sbin/nologin $APP
install -d -m 0700 -o $APP -g $APP "$DATA"
install -d -m 0755 "$OPT" "$OPT/releases"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
REL=$OPT/releases/$APP_VERSION-$STAMP
install -d -m 0755 "$REL"
tar -C "$SRC" -cf - package.json package-lock.json server public node_modules | tar -C "$REL" -xf -
chown -R root:root "$REL"; chmod -R go-w,a+rX "$REL"
ln -sfn "$REL" "$OPT/current.new" && mv -Tf "$OPT/current.new" "$OPT/current"
# keep the newest 3 releases
ls -1dt "$OPT"/releases/* | tail -n +4 | xargs -r rm -rf
say "  Code: $REL"
say "  Data: $DATA ($( [[ -n $UPDATE ]] && echo 'kept as it was' || echo 'new, starts with 20 starter channels in four groups'))"

# ---------------- 7. certificate ----------------
step "HTTPS certificate (signed by this install's own local authority)"
install -d -m 0755 "$ETC"
cat >"$CONF" <<EOF
# LibreHost YT install choices (written by install.sh; a rerun keeps them).
# ACCESS: host = only the computer running this VM, lan = every device on your home network
ACCESS=$ACCESS
EXTRA_NAMES="$EXTRA_NAMES"
EOF
chmod 0644 "$CONF"
install -m 0755 "$SRC/installer/$APP-cert.sh" /usr/local/sbin/$APP-cert
/usr/local/sbin/$APP-cert
say "  Covers: $(tr '\n' ' ' <"$ETC/cert-names.txt")"

# ---------------- 8. web server ----------------
step "Web server (nginx)"
if [[ $ACCESS == host ]]; then ALLOW="    allow $GATEWAY;"
else ALLOW=$'    allow 10.0.0.0/8;\n    allow 172.16.0.0/12;\n    allow 192.168.0.0/16;'; fi
PROXY="        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \"\";
        proxy_read_timeout 90s;"
cat >/etc/nginx/sites-available/$APP <<EOF
# LibreHost YT (written by install.sh; a rerun rewrites it).
# Answers on every name and address, over HTTP and HTTPS, with no redirect.
# Only private networks may connect (the app checks again by itself).
# IPv4 only: a home network's global IPv6 addresses can't reach it.
server {
    listen 0.0.0.0:80 default_server;
    listen 0.0.0.0:443 ssl default_server;
    server_name _;
    server_tokens off;
    ssl_certificate $ETC/site.crt;
    ssl_certificate_key $ETC/private/site.key;
    ssl_protocols TLSv1.2 TLSv1.3;

    # Who may connect ($( [[ $ACCESS == host ]] && echo 'only the computer running this VM' || echo 'devices on private networks')).
$ALLOW
    deny all;

    access_log /var/log/nginx/$APP.access.log;
    error_log /var/log/nginx/$APP.error.log warn;
    client_max_body_size 1m;
    gzip on;
    gzip_types text/css application/javascript text/javascript application/json image/svg+xml;

    # Health check (says only "ok" and the version), open so this machine can test itself.
    location = /healthz {
        allow all;
$PROXY
    }
    # Restoring a copy or importing another app's export can be a few MB.
    location /api/restore {
        client_max_body_size 40m;
$PROXY
    }
    # Fallback player (yt-dlp): video pieces pass straight through, never into nginx's disk
    # buffer, and their addresses are not logged.
    location /stream/ {
        proxy_buffering off;
        proxy_request_buffering off;
        access_log off;
$PROXY
    }
    location / {
$PROXY
    }
}

# Check port, used only by the app to see whether this browser added the LibreHost YT
# Local Certificate Authority. It has a certificate of its own (same authority), so a
# click-through on the main address doesn't cover it; an added authority does.
server {
    listen 0.0.0.0:8443 ssl default_server;
    server_name _;
    server_tokens off;
    ssl_certificate $ETC/check.crt;
    ssl_certificate_key $ETC/private/check.key;
    ssl_protocols TLSv1.2 TLSv1.3;
$ALLOW
    deny all;
    access_log off;
    location = /healthz {
        allow all;
$PROXY
    }
    location / {
        return 404;
    }
}
EOF
ln -sfn /etc/nginx/sites-available/$APP /etc/nginx/sites-enabled/$APP
rm -f /etc/nginx/sites-enabled/default
nginx -t -q || die "nginx did not accept the new site settings (see the lines above)."
systemctl enable nginx >/dev/null 2>&1
systemctl reload-or-restart nginx

# ---------------- 9. yt-dlp ----------------
# The fallback player (owner, Dec 4, 2026): when an uploader does not allow YouTube's embedded
# player, the app plays the video through yt-dlp on this machine. The app's own copy comes
# straight from yt-dlp's GitHub releases (Debian's package falls behind YouTube's changes too
# quickly), checked against the checksum list published with it. Root keeps it current: every
# night, and soon after the app finds that it fails. Without it the app still works; such
# videos then only get a Watch on YouTube button.
step "yt-dlp for the fallback player"
YTDLP=/usr/local/lib/$APP/yt-dlp
install -d -m 0755 /usr/local/lib/$APP
command -v python3 >/dev/null || apt-get "${APT_OPTS[@]}" install --no-install-recommends python3 || true
if ! command -v python3 >/dev/null; then
  say "  Skipped: Python 3 is missing and could not be installed, so the fallback player is off."
elif [[ -x $YTDLP ]] && "$YTDLP" --version >/dev/null 2>&1; then
  say "  yt-dlp $("$YTDLP" --version) is already here (it updates itself every night)."
else
  T=$(mktemp -d)
  if curl -fsSL --retry 2 -o "$T/yt-dlp" https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
     && curl -fsSL --retry 2 -o "$T/SUMS" https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS \
     && (cd "$T" && grep ' yt-dlp$' SUMS | sha256sum -c --quiet -); then
    install -m 0755 -o root -g root "$T/yt-dlp" "$YTDLP"
    say "  Installed yt-dlp $("$YTDLP" --version) from GitHub (checksum matched)."
  else
    say "  Could not download yt-dlp from GitHub just now, so the fallback player is off."
    say "  Running this installer again later puts it in."
  fi
  rm -rf "$T"
fi
cat >/etc/systemd/system/$APP-ytdlp.service <<EOF
[Unit]
Description=LibreHost YT: update yt-dlp (the fallback player) from its GitHub releases
After=network-online.target
Wants=network-online.target
ConditionPathExists=$YTDLP

[Service]
Type=oneshot
ExecStartPre=-/bin/rm -f $DATA/ytdlp-update-request
ExecStart=$YTDLP --update
TimeoutStartSec=10min
Nice=10
EOF
cat >/etc/systemd/system/$APP-ytdlp.timer <<EOF
[Unit]
Description=LibreHost YT: nightly yt-dlp update

[Timer]
OnCalendar=*-*-* 03:45
RandomizedDelaySec=30m
Persistent=true

[Install]
WantedBy=timers.target
EOF
cat >/etc/systemd/system/$APP-ytdlp.path <<EOF
[Unit]
Description=LibreHost YT: update yt-dlp when the app finds that it fails

[Path]
PathExists=$DATA/ytdlp-update-request
Unit=$APP-ytdlp.service

[Install]
WantedBy=paths.target
EOF

# ---------------- 10. services ----------------
step "Starting the app"
install -m 0644 "$SRC/installer/$APP.service" /etc/systemd/system/$APP.service
cat >/etc/systemd/system/$APP-cert.service <<EOF
[Unit]
Description=LibreHost YT: keep the HTTPS certificate matching this machine's addresses
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/$APP-cert
EOF
cat >/etc/systemd/system/$APP-cert.timer <<EOF
[Unit]
Description=LibreHost YT: check the HTTPS certificate at boot and every 10 minutes

[Timer]
OnBootSec=1min
OnUnitActiveSec=10min

[Install]
WantedBy=timers.target
EOF
# The app's own updater (Settings → Updates). Root runs it; the app can only ask it to check,
# or to install what GitHub lists as newer, through a file in the app's data folder.
install -d -m 0755 /usr/local/lib/$APP /var/lib/$APP-updates
install -m 0644 "$SRC/installer/$APP-update.mjs" /usr/local/lib/$APP/update.mjs
cat >/etc/systemd/system/$APP-update.service <<EOF
[Unit]
Description=LibreHost YT: check for a newer version and install small updates (Settings → Updates)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/bin/node /usr/local/lib/$APP/update.mjs
TimeoutStartSec=30min
Nice=10
EOF
cat >/etc/systemd/system/$APP-update.timer <<EOF
[Unit]
Description=LibreHost YT: nightly update check (between 02:30 and 03:15, before Debian's updates)

[Timer]
OnCalendar=*-*-* 02:30
RandomizedDelaySec=45m
Persistent=true

[Install]
WantedBy=timers.target
EOF
cat >/etc/systemd/system/$APP-update.path <<EOF
[Unit]
Description=LibreHost YT: run the updater when the app asks (Check now, Install)

[Path]
PathExists=$DATA/update-request
Unit=$APP-update.service

[Install]
WantedBy=paths.target
EOF
systemctl daemon-reload
systemctl enable $APP.service $APP-cert.timer $APP-update.timer $APP-update.path $APP-ytdlp.timer $APP-ytdlp.path >/dev/null 2>&1
systemctl start $APP-cert.timer $APP-update.timer $APP-update.path $APP-ytdlp.timer $APP-ytdlp.path
systemctl restart $APP.service

# ---------------- 11. automatic updates ----------------
step "Automatic updates and restarts"
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
cat >/etc/apt/apt.conf.d/52librehost-yt-upgrades <<'EOF'
// LibreHost YT (written by install.sh): install every Debian update, not only
// security ones, and restart at 04:00 when an update needs it.
// To turn off: sudo rm /etc/apt/apt.conf.d/52librehost-yt-upgrades /etc/apt/apt.conf.d/20auto-upgrades
Unattended-Upgrade::Origins-Pattern {
        "origin=Debian,codename=${distro_codename},label=Debian";
        "origin=Debian,codename=${distro_codename}-updates";
        "origin=Debian,codename=${distro_codename}-security,label=Debian-Security";
        "origin=Raspbian,codename=${distro_codename},label=Raspbian";
        "origin=Raspberry Pi Foundation,codename=${distro_codename},label=Raspberry Pi Foundation";
};
Unattended-Upgrade::Remove-Unused-Dependencies "true";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
EOF
# Updates run at 03:30 (± 15 min), so a needed restart happens the same night at 04:00.
install -d /etc/systemd/system/apt-daily-upgrade.timer.d
cat >/etc/systemd/system/apt-daily-upgrade.timer.d/librehost-yt.conf <<'EOF'
[Timer]
OnCalendar=
OnCalendar=*-*-* 03:30
RandomizedDelaySec=15m
EOF
systemctl daemon-reload
systemctl enable --now apt-daily.timer apt-daily-upgrade.timer >/dev/null 2>&1 || true
say "  Debian updates install by themselves every night; the machine restarts at 04:00 when one needs it."

# ---------------- 12. check ----------------
step "Checking that it works"
ok=""
for _ in $(seq 1 30); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/healthz" 2>/dev/null; then ok=1; break; fi
  sleep 1
done
[[ -n $ok ]] || { journalctl -u $APP -n 30 --no-pager || true; die "The app did not start (its last messages are above)."; }
curl -fsS "http://$IP/healthz" >/dev/null || die "nginx does not answer on http://$IP/."
curl -fsS --cacert "$ETC/ca.crt" "https://$IP/healthz" >/dev/null || die "HTTPS on https://$IP/ does not work with this install's certificate."
curl -fsS --cacert "$ETC/ca.crt" "https://$IP:8443/healthz" >/dev/null || die "The HTTPS check port (8443) does not answer."
say "  App, HTTP and HTTPS all answer."

# ---------------- 13. done ----------------
step "Done"
say ""
bold "LibreHost YT is running. Open:  http://$IP/"
say ""
say "  Also works: http://$HOST.local/ (most computers and iPhones; follows the machine if its address changes)"
if [[ $ACCESS == host ]]; then
  say "  Who can use it: only the computer running this VM ($GATEWAY) [$ACCESS_WHY]."
  say "    To let phones and other devices on your home network in:  sudo bash $0 --allow-lan"
else
  say "  Who can use it: devices on your home network (private addresses only) [$ACCESS_WHY]."
  say "    To allow only the computer running this VM:  sudo bash $0 --host-only"
fi
say "  HTTPS: ready at https://$IP/ (the app's red bar has a Switch to HTTPS button)."
say "    The first time, your browser warns you about the certificate. That's expected: it's"
say "    signed by the LibreHost YT Local Certificate Authority, made on this machine for your"
say "    home network only (big providers like Let's Encrypt only cover public websites)."
say "    The connection is still encrypted. Choose Advanced, then continue."
say "    Optional: add the authority to your browser to get rid of the warning and \"Not secure\""
say "    for good (the app shows how, under \"Why the warning?\"). Its fingerprint (SHA-256):"
say "    $(openssl x509 -in "$ETC/ca.crt" -noout -fingerprint -sha256 | cut -d= -f2)"
say "  Updates: Debian updates and restarts are automatic (restarts at 04:00). The app installs its"
say "    own small updates at night, and Settings → Updates offers bigger ones (you can turn this off"
say "    there). Both follow this machine's clock: $(zone_name "$TZ_NOW")."
say "  Backup: Settings → Data → Download a copy."
say "  Log of this install: $LOG"
if [[ -f /var/run/reboot-required ]]; then
  say ""
  bold "One more thing: the system updates need a restart to finish:  sudo reboot"
  say "  (The app starts by itself afterwards. Or leave it: it restarts by itself at 04:00.)"
fi
