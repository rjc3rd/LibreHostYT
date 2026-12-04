# LibreHost YT

**The world's greatest privacy-first video streaming front end.**

LibreHost YT tracks nothing. It has no telemetry and never phones home: there is no account and
no sign-in, and your subscriptions, history and settings stay on your own machine. On its own, it
contacts only the sites of the channels you follow, to check them for new videos, and GitHub once a
night, to see whether a newer version of the app or of yt-dlp exists (you can turn off the app's own
check in Settings). Ad
blocking and sponsor skipping are left to your browser, with extensions such as uBlock Origin and
SponsorBlock.

A personal YouTube front end that you run on your own machine at home: a small
virtual machine (VM) on your computer, or a Raspberry Pi. You subscribe to
channels inside the app, with no Google account, and watch in any browser on
your network. If you also follow channels on Rumble, Odysee or BitChute, the app
can bring them in beside your YouTube ones.

If you are looking for an alternative to FreeTube or Invidious, LibreHost YT will feel familiar:
its layout is inspired by FreeTube, and some ideas come from Invidious. It works differently from
both, because videos play in YouTube's own embedded player instead of being fetched by the app,
so playback keeps working when YouTube changes its streams. No code was copied from either
project. LibreHost YT is unofficial and not affiliated with YouTube or Google.

- **Subscriptions that are already up to date when you open them.** While the
  machine runs, the app checks your channels in the background, one at a time
  with a pause in between. Each channel is checked according to how often it
  posts: a very busy channel every 20 minutes, a quiet one once a day. The
  Channels page shows each channel's level, and you can pin a different one. On an open Subscriptions page, a
  button counts new videos as they arrive and adds them when you click it, or
  automatically a few minutes later.
- **No Google account, no sign-in.** Your subscriptions, watch history and
  settings stay on your machine.
- **Plays through YouTube's official embedded player**, straight from YouTube to
  your browser. The app does not download or relay video streams, the part that
  keeps breaking other front ends, so playback keeps working when YouTube changes
  its stream formats. The one exception is a video whose uploader blocks YouTube's
  player: that one plays through yt-dlp on your machine (see [How it works](#how-it-works)).
- **Fewer ads in our testing.** In our tests, videos in LibreHost YT showed far
  fewer ads than the same browser on youtube.com, even without extensions. This
  is how YouTube treats its embedded player today, not something the app
  controls, so ads can still appear. Sponsor segments are part of the video and
  still play (see [Works great with](#works-great-with)).
- **Your layout, your rules:** Home (YouTube's own picks) and Subscriptions
  pages, dark, light or match-your-browser themes in five colors, grid or list,
  hide Shorts, live streams, premieres and watched videos (or show them dimmed
  with a progress bar), resume where you stopped, block channels and title
  words, and a switch for nearly every detail on the page.
- **Previews that grow.** Rest the mouse on a thumbnail, and the video starts playing right
  there. If you leave it playing, it grows after 30 seconds to theater size in front of the page,
  which is blurred behind it, and you can pause it, make it full screen or close it with Esc.
  You can turn this off or choose a different wait in Settings.
- **Rumble, Odysee and BitChute too (optional).** Follow channels on those sites, and
  their newest videos appear in Subscriptions together with your YouTube ones, each
  card labeled with its site. They play in each site's own player on the app's watch
  page. Site buttons on Home, Explore, Subscriptions and Channels choose which sites
  each page shows. See [Other sites](#other-sites).
- **Quick playlist.** Tick the box on any video's thumbnail, on any page, and it joins your
  quick playlist; a button at the top counts them. Click it to play them in the order you
  ticked, even with autoplay off. YouTube videos move on automatically; for the other sites,
  a Next button under the player moves on. A ✕ beside the button clears the list.
- **Groups:** sort your channels into groups such as camping, garage or
  news, and pick which ones Subscriptions shows. A channel can be in several
  groups; tick boxes to see several at once, or click All and untick the groups
  you want to hide. Drag the groups into the order you
  like; those that don't fit on one line wait behind a "…" button. While a
  video plays, you can change its channel's group right below the player. A new
  install starts with four example groups; you can rename or remove them, or switch
  groups off in Settings.
- **Bring your subscriptions:** imports from FreeTube, NewPipe and Google Takeout.

> **DO NOT PUT THIS ON THE OPEN INTERNET.** LibreHost YT has no login. On a public
> server, anyone in the world could use it, and see and change your
> subscriptions, history and settings. It is for one person, one home or one
> organization, inside a local network only. The installer refuses to install on
> a machine with a public internet address, and the running app refuses visitors
> from outside private networks. There is no setting to turn this off.

## How it works

LibreHost YT has two parts, and they do different jobs.

**The app on your machine looks after everything except the video itself.** It keeps your
subscriptions, groups, watch history, saved videos and settings, and it checks your
channels for new videos. Leave the machine running around the clock (a VM on a computer
that stays on, or a Raspberry Pi) and the checking never stops: one channel at a time,
with a pause in between, busy channels more often than quiet ones. So when you open the
app in your browser, your Subscriptions page is already up to date; nothing has to be
fetched while you wait. Your browser never asks YouTube for any of this: the page only shows
what the app has already found. The app also keeps every channel video it has been given, so it
never asks YouTube for the same videos twice: a channel's page you have scrolled back through
opens from the app the next time, and a channel you follow stays current through its regular
checks. Channels you don't follow are kept for 30 days after you last looked at them. Home and Explore are lists the app reads from YouTube's pages for
you: YouTube's own suggestions, and its News, Sports, Live and Music pages.

**Your browser plays the video, straight from YouTube.** When you pick a video, the page
opens YouTube's official embedded player, the same player YouTube offers for other
websites, and your browser streams the video directly from YouTube. Apart from the fallback
described next, the app never downloads, stores or passes on the video. This is also why
playback keeps working when YouTube changes its video formats, the change that keeps
breaking other front ends.

**When an uploader blocks YouTube's player, the app falls back to yt-dlp.** Some uploaders
do not allow their videos to play in YouTube's embedded player anywhere but youtube.com.
For those videos only, the app plays them through [yt-dlp](https://github.com/yt-dlp/yt-dlp),
the well-known open-source video tool, which the installer puts on your machine straight
from yt-dlp's own releases and keeps up to date every night. Your machine then passes the
video through to your browser as it plays, without saving any of it to disk. The player
tells you when this happens, because such a video takes a few seconds longer to start. If
YouTube changes something that yt-dlp cannot handle yet, the player offers a Watch on
YouTube button instead. Videos from Rumble, Odysee and BitChute always play in their own
sites' players.

**Ads.** The app is not an ad blocker and does nothing to remove ads. In our use so far,
though, videos in the app's player have shown far fewer ads than youtube.com in the same
browser, usually none at all, even with no ad-blocking extension installed. That is how
YouTube currently treats its embedded player on a private home address rather than a
website it sells advertising on. YouTube decides this, not the app, and it can change it
at any time, so an ad can still appear.

If you want more control, your browser's extensions work inside the app's player just as
they do on youtube.com (see [Works great with](#works-great-with)).

## Screenshots

Subscriptions in the dark theme, showing two groups, Science and Tech, with videos from YouTube, Rumble
and Odysee together, and three videos ticked for the quick playlist (its button is at the top right):

![Subscriptions in the dark theme: the site buttons after the title, the row of groups below, and a site label and group tag on each video](screenshots/subscriptions-dark.webp)

The same page in the light theme:

![Subscriptions in the light theme](screenshots/subscriptions-light.webp)

Your channels from all four sites, with their groups and checkboxes for sorting several at once:

![The Channels page: a card for each channel with its group, how busy it is and how often it is checked](screenshots/channels.webp)

Explore: YouTube's News, Sports, Live and Music pages for your region:

![The Explore page showing music playlists](screenshots/explore.webp)

Settings, where each box opens with a click and can be dragged into the order you like: the
five color themes, each in dark and light, then groups and automatic updates:

![Settings as it first opens, with the Appearance box and its five color themes](screenshots/settings-colors.webp)

![Settings, the Groups box opened](screenshots/settings-groups.webp)

![Settings, the Updates box with the switch for automatic small updates](screenshots/settings-updates.webp)

## Requirements

You need SSH access to a freshly installed **Debian 13** machine **inside your own
network** (behind your home router):

- **a VM on your computer**: virt-manager on Linux, UTM on a Mac, VirtualBox on
  Windows, Mac or Linux; or
- **a Raspberry Pi** (3, 4 or 5, 64-bit) with Raspberry Pi OS Lite or Debian 13. A USB
  SSD is better than the SD card: the app writes to its data folder often.

Give it 1–2 CPUs, 2 GB of memory and 10–20 GB of disk. Give LibreHost YT its own
machine: the installer takes over the web server (nginx) on it, like Pi-hole does.
Don't use a machine that already hosts other websites or services. The installer refuses a
machine with a desktop or a login screen, such as your everyday computer, because it
installs all system updates automatically and restarts the machine at night when an update
needs it.

### Setting up Debian (recommended way)

1. Download the Debian 13 "netinst" image from <https://www.debian.org/distrib/>
   (on a Pi: write Raspberry Pi OS Lite with Raspberry Pi Imager and turn on SSH there).
2. Make the VM and start the installer. In **Software selection** tick only
   **SSH server** and **standard system utilities**. Untick every desktop.
3. **Leave the root password empty.** Debian then makes your first user an
   administrator who can use `sudo`. You only need to remember one password.
4. **Network:** virt-manager's default network and UTM's "Shared Network" work as
   they are. **VirtualBox users: pick "Bridged Adapter"**, because VirtualBox's
   default NAT cannot be reached from your computer.
5. After the first start, log in on the VM's own screen and find its address:

   ```
   hostname -I
   ```

   You will see something like `192.168.122.57`. That is `<VM's IP>` below.

## Install

In a terminal on your own computer (Windows: PowerShell; Mac and Linux: Terminal), log in
to the machine with your Debian user's name:

```
ssh you@<VM's IP>
```

Then download LibreHost YT, unpack it and run the installer, all on the machine:

```
wget https://github.com/rjc3rd/LibreHostYT/archive/refs/tags/v1.4.0.tar.gz
tar -xzf v1.4.0.tar.gz && cd LibreHostYT-1.4.0
sudo bash install.sh
```

Already logged in as root? Leave out `sudo`.

The installer is the only command that does any work. It asks one question, which time zone the
machine's clock should use, and the only other thing you type is your own password for `sudo`. It takes a few minutes and:

1. checks the machine (Debian 13, free space, internet, a home-network address);
2. **updates the whole system first** (`apt update` and a full upgrade);
3. installs Node.js, nginx and a few small tools from Debian;
4. renames the machine from Debian's default `debian` to `librehost-yt` (a name you
   chose yourself is kept);
5. asks which time zone the machine's clock should use (see [Time zone](#time-zone));
6. installs the app in `/opt/librehost-yt`, with your data in `/var/lib/librehost-yt`;
7. makes this install's own local certificate authority and HTTPS certificate (see [HTTPS](#https));
8. sets up nginx and starts the app;
9. turns on automatic Debian updates and the app's own nightly update check (see [Updates](#updates)).

It ends with:

```
LibreHost YT is running. Open:  http://<VM's IP>/
```

Open that address in your browser. Your Subscriptions page already has 20 popular
channels from all four sites to start with, sorted into four example groups: Science, Tech,
Commentary, and News & Politics. One channel starts out blocked: Roel Van de Paar, whose
millions of automated videos read out Stack Exchange questions and crowd tech searches.
Settings → Blocked and hidden unblocks it with one click. Import your own list, or
unsubscribe from the starter channels. Everything the installer
printed is also in `/var/log/librehost-yt-install.log`.

The address `http://librehost-yt.local/` works too on most computers and
iPhones, with no setup. It follows the machine even if its address changes.

### Who can use it

The installer decides by itself and says what it chose:

- **A VM on your computer** (the network is the VM tool's own): only that computer.
- **A Raspberry Pi or a bridged VM** (on your home network): every device on your
  home network, phones and tablets included.

To change it, run the installer again with an option:

```
sudo bash install.sh --allow-lan     # every device on your home network
sudo bash install.sh --host-only     # only the computer running the VM
```

### Time zone

The machine does its upkeep at night. The app checks for updates between 02:30 and 03:15, and
the machine restarts at 04:00 when an update needs a restart. Both times follow the machine's own
clock, so on a first install the installer shows which time zone the clock uses and asks whether
to keep it:

```
  This machine's clock is set to UTC, where it is 9:16 AM now.
  LibreHost YT installs its updates around 3 a.m. and restarts the machine at 4 a.m. when
  an update needs it, both by this clock, so it should match where you live.

    1) Keep UTC
    2) Eastern time (New York)
    3) Central time (Chicago)
    ...
    9) Another time zone (you type its name, such as Europe/Berlin)
```

Press Enter to keep the time zone, or choose the one you live in. If Debian's own installer asked
where you live, the clock is usually right already; ready-made images and cloud servers often
start on UTC. The app shows every time in this zone, followed by the zone's name, and it never
reads the time zone of your browser. Updates and reinstalls don't ask again. To change the time
zone later, run `sudo dpkg-reconfigure tzdata`. To set it without the question, for example from
a script, add `--timezone America/Chicago` (or another name) to the install command.

Either way, only private network addresses ever get in, never the internet.

### Options

| Option | What it does |
| --- | --- |
| `--allow-lan` | Let every device on your home network in. |
| `--host-only` | Only the computer running the VM. |
| `--name tube.lan` | Also put this name on the HTTPS certificate (names ending in `.lan`, `.home.arpa` or `.local`). |
| `--debug` | Show every command it runs, for troubleshooting. |
| `--uninstall` | Remove the app (keeps your data). |

Choices are remembered: a later run without options keeps them.

## HTTPS

Plain `http://<VM's IP>/` works right away and keeps working. While you use it,
a red bar at the top of the app offers **Switch to HTTPS**. HTTPS encrypts the
connection (which matters once phones use the app over Wi-Fi) and makes **Copy
link** work (browsers allow copying only on HTTPS pages).

The first time you open the HTTPS link, your browser warns you about the
certificate. That is expected: big providers like Let's Encrypt only issue
certificates for public websites, not for an app on your own network. So the
installer creates a **LibreHost YT Local Certificate Authority** on your machine,
for your home network only, and signs the app's certificate with it. Your browser
does not know that authority yet, so it warns you once. The connection is encrypted
either way. Choose to continue:

- Firefox, LibreWolf: Advanced… → Accept the Risk and Continue
- Chrome, Edge, Brave, Chromium: Advanced → Proceed to … (unsafe)
- Safari: Show Details → visit this website

Your browser keeps showing "Not secure" next to the address after that. That is
the same as Pi-hole's web page with its own certificate, and it is fine for a
home-network app.

**Optional: get rid of "Not secure".** Add the LibreHost YT Local Certificate
Authority to your browser once (the app's "Why the warning?" → Show me how has the
steps for each browser and phone). From then on that browser trusts your app fully.
It is not a global authority: it can only vouch for private home-network addresses
and names ending in `.lan`, `.home.arpa` or `.local`, never for websites on the
internet, and its private key never leaves your machine. Firefox and LibreWolf keep
their own list, so add it to each; Chrome-type browsers on Windows and Mac share the
computer's list. You can remove it at any time (the same page shows how). It does not
matter whether you clicked through the warning first.

If the machine's address changes, the certificate is reissued from the same
authority by itself: browsers that trust the authority are not asked again; others
warn once more.

### Using a name instead of the address (optional)

The certificate also covers `yt.librehost.lan`. To use it, add one line to your
computer's hosts file:

```
<VM's IP>  yt.librehost.lan
```

- Linux and Mac: `sudo nano /etc/hosts`
- Windows: open Notepad as administrator, then open
  `C:\Windows\System32\drivers\etc\hosts`

A hosts-file name points at one fixed address, so first make sure the machine's
address never changes (see below). Use only private names ending in `.lan` or
`.home.arpa`: a real domain name in a hosts file hides the real website.

### An address that never changes

The installer does not change the machine's network settings. A wrong network
change on a machine with no screen would lock you out. Instead:

- **Raspberry Pi or bridged VM:** in your router's settings, find the DHCP page
  (sometimes "LAN", "Address reservation" or "Static leases"), pick the
  `librehost-yt` device and reserve its current address.
- **virt-manager:** on your computer, using the VM's network card address (MAC,
  shown in the VM's NIC details) and its current IP:

  ```
  sudo virsh net-update default add ip-dhcp-host "<host mac='52:54:00:xx:xx:xx' ip='192.168.122.57'/>" --live --config
  ```

- **UTM and other NAT VMs** usually keep the same address anyway.

## Works great with

The app does no ad blocking itself. If you want it, your browser's extensions do the job,
and both of these work inside the app's player:

- **uBlock Origin** blocks the ads YouTube itself places: the commercials for cars, VPNs,
  online gambling and the like. If you use its stricter modes, allow `youtube.com`,
  `ytimg.com`, `googlevideo.com`, `ggpht.com`, `googleusercontent.com`, `gstatic.com`,
  `google.com` and `jnn-pa.googleapis.com` on the app’s address, or the player stays blank.
- **SponsorBlock** skips the sponsor segments that creators put inside their own videos
  ("this video is sponsored by…"). Those are part of the video, so no ad blocker
  touches them.

Whether to use either is your own decision. Many people block YouTube's ads but let
creators' own sponsor segments play, because that money goes straight to the creator.
YouTube's terms do not allow ad blockers.

## Good to know

- **Autoplay** may wait for a click on a pasted link or a fresh tab. Browsers block
  sound until you have clicked on the page.
- **Search suggestions** (on by default, Settings → Search and sites) send what you type from
  your machine to YouTube.
- **Video quality** is chosen by YouTube's player. Its gear menu sets one exactly.
  Data saver (Settings → Player) makes the player smaller, so YouTube tends to pick less.
- **Members-only videos** are hidden by default. Only a channel's paying members
  can play them.

## Other sites

LibreHost YT is a YouTube app first, but it can also follow channels on **Rumble**,
**Odysee** and **BitChute**. Each has its own switch in Settings → Search and sites. A new install
starts with a few popular channels from each, so you can see how it works; unsubscribe
from any of them, or switch a site off to hide its channels and videos and stop
checking them. Your subscriptions there are kept for when you switch it back on.

- **Adding a channel.** Search looks on YouTube only. To follow a channel on one of
  the other sites, copy its link from that site, paste it into the search bar at the
  top of the app, and press Enter. The channel opens inside the app, where
  **Subscribe** adds it. A pasted video link opens that video.
- **Watching.** Their videos play in each site's own embedded player, streamed by your
  browser straight from that site, so playback there does not resume where you
  stopped, as it does for YouTube videos.
- **Up Next** for those videos comes from the channels you follow on the same site.
- **Home** can show each site's popular videos of the week beside YouTube's picks.
  These lists are the same for everyone and are not based on what you watch.
- **Browser extensions.** Privacy Badger and similar extensions may ask once for each
  site's player whether to allow it.

As with YouTube, the app reads these sites' public pages without an account. If one
of them changes its pages, only that site's part stops working.

## Not a public service

Don't run LibreHost YT on a rented server or in the cloud:

- It has no login: anyone who finds it can use it and change your lists.
- YouTube blocks data-center addresses that send many requests, often within days.
  This is what keeps happening to public Invidious servers.

## YouTube's terms, honestly

Playback uses YouTube's official embedded player, except for videos whose uploader blocks
it, which play through yt-dlp. Channel lists, Home, Up Next, search and comments are read
from YouTube's public pages without YouTube's official API, the way FreeTube does. Both of
these are against YouTube's terms. YouTube can change its
pages and break those parts at any time; playback usually keeps working. Small
personal use from a home address is low-risk in practice. But if YouTube ever
blocks your address (for example "confirm you're not a bot"), that affects your
whole home, your browser included.

## Backup

Settings → Data → **Download a copy** saves everything (subscriptions, blocked
channels, history, saved videos, searches and settings) in one file. **Restore
from a copy** brings it back on this or a new install. Before any restore, import
or "remove all", the app keeps a safety copy in its data folder (newest 5).

## Import from other apps

Settings → Data → **Import from another app** reads:

| From | File |
| --- | --- |
| FreeTube | Settings → Data → Export subscriptions (FreeTube format `.db` or NewPipe `.json`), Export history (`.db`), or `settings.db` (hidden channels, hidden title words and display settings) |
| NewPipe | Subscriptions → ⋮ → Export to → File (`.json`) |
| Google Takeout | YouTube → `subscriptions.csv`, `watch-history.json` |
| Others | OPML subscription lists |

Everything is added to what you have. A ticked box removes the starter channels
(and the starter groups they leave empty), so your own list replaces them.

## Updates

- **Debian updates install automatically** every night (Debian's
  `unattended-upgrades`, all Debian updates, not only security ones). When an update
  needs a restart, the machine restarts at 04:00 and the app starts again on its own.
  To turn this off:
  `sudo rm /etc/apt/apt.conf.d/52librehost-yt-upgrades /etc/apt/apt.conf.d/20auto-upgrades`
- **App updates install automatically too,** if you leave them on. Every night between 02:30
  and 03:15 the app asks GitHub whether a newer version of LibreHost YT is out. If the machine is
  off at that time, the check runs shortly after it next starts.
  - **Small updates** (the last number goes up, for example 0.4.1 to 0.4.2) fix problems or make
    small improvements. The app installs them automatically and tells you what changed the next
    time you open it.
  - **Bigger updates** (the middle number goes up, for example 0.4 to 0.5) bring new features.
    The app never installs them on its own. It tells you about them, and you install them with
    the Install button in Settings → Updates when you choose.
  - **Your data is kept.** Updates keep your subscriptions, history and settings. Right before
    each update, the app saves a copy of them. If the new version does not start, the app goes
    back to the version that worked, puts that copy back so everything is as it was before the
    update, and says so in Settings → Updates. The two most recent copies are kept in
    `/var/backups/librehost-yt-updates`.
  - **To turn it off,** use the first switch in Settings → Updates, the last box on the page. The app then does not check
    at all, and you can still use Check now whenever you like. The check sends nothing about you
    to GitHub, although GitHub does see your internet address, as with any website you visit.
  - **By hand:** you can also download a newer version the same way you installed it (the newest
    version number is on the [Releases and tags page](https://github.com/rjc3rd/LibreHostYT/tags)),
    unpack it and run its `install.sh` again. Your subscriptions, history and settings are kept.
    The last three versions of the app stay in `/opt/librehost-yt/releases`.
  - Versions before 0.4.0 cannot update themselves. Install 0.4.0 or newer by hand once, and the
    updates after it arrive on their own.

The installer never changes your SSH settings, passwords, keys or firewall.

## Uninstall

```
sudo bash install.sh --uninstall
```

This removes the app and its web server settings. Your data
(`/var/lib/librehost-yt`) and the HTTPS certificate and local authority (`/etc/librehost-yt`) are
kept. To delete those too: `sudo rm -rf /var/lib/librehost-yt /etc/librehost-yt`.
Or delete the whole VM.

## Troubleshooting

- The installer stops with a message in plain words saying which step failed.
  Everything is in `/var/log/librehost-yt-install.log` (read it with
  `sudo less /var/log/librehost-yt-install.log`). Running it again with
  `--debug` shows each command.
- **"Unable to connect"** in the browser: that device cannot reach the machine. Check
  that the browser is not sending its traffic through Tor, a proxy or a VPN (those
  cannot reach a home address), and that this device is allowed in (see
  [Who can use it](#who-can-use-it)).
- **Your browser forces HTTPS and shows a security warning?** That is expected (see
  [HTTPS](#https)). Choose Advanced, then continue.
- **"This machine has a desktop"** (or "a login screen"): the installer only runs on a
  machine of its own, never on a computer people use every day. Make a VM, or use a
  Raspberry Pi with Raspberry Pi OS Lite, as described under [Requirements](#requirements).
- App messages: `journalctl -u librehost-yt -n 50`
- "LibreHost YT only works inside your own network": you are connecting from an
  address that is not a private home-network one (for example through a port
  forward on your router). That is on purpose.

## Development

```
npm test
LIBREHOST_YT_DATA=var/dev PORT=8091 node server/main.js    # then open http://localhost:8091/
```

## License

LibreHost YT is released under the MIT License, copyright LibreHost: you may use, copy, change
and share it freely, as long as the copyright line and the license text stay with it. The full
text is in `LICENSE`. The packages it ships with have their own licenses, listed in
`THIRD-PARTY-NOTICES.md`.
