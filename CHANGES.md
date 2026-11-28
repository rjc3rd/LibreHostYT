# Changes

Each version's changes, newest first. The app reads this file after it updates itself, so the
note it shows lists what changed. Versions before 0.4.0 are described on the
[Releases page](https://github.com/rjc3rd/LibreHostYT/releases).

How the version numbers work: the last number (0.4.1, 0.4.2) goes up for fixes and small
improvements, which the app installs by itself at night. The middle number (0.5.0) goes up for
new features, which the app offers and you install when you choose.

## 0.6.0 (November 28, 2026)

- The Subscriptions page has one button for new videos, to the left of Latest, Popular and
  Oldest. It counts the new videos your VM has found ("12 videos waiting"), and clicking it adds
  them at the top. With Auto-refresh Subscriptions page on, the app waits about 3 minutes for
  you, then adds them itself after a short countdown. The button never changes size, so nothing
  beside it moves.
- The page in your browser now only shows what your VM has found and never sends it to YouTube.
  Your VM always checks your channels in the background, and the switch to turn that off was
  removed. Settings → Subscriptions feed has Check all channels now instead, which checks every
  channel one at a time, shows how long that takes, and can be used once a day.
- Opening a subscribed channel's page now also puts its newest videos into Subscriptions.
- Refresh on Home and Explore asks YouTube at most once every 5 minutes. A click in between shows
  what the app already has.
- Settings starts with Updates, Subscriptions feed and Data saver, followed by the look and feel.
- The installer now refuses a machine with a desktop or a login screen, because it installs all
  system updates and restarts the machine at night. LibreHost YT needs a VM or a Raspberry Pi of
  its own.

## 0.5.1 (November 28, 2026)

- Times in the app now follow your VM's own clock and show the name of its time zone, for example
  "updated itself to 0.5.1 at 3:05 AM CST". Settings → Updates says which time zone the clock uses
  and how to change it. The app never reads your browser's time zone.
- On a first install, the installer asks which time zone the machine's clock should use, because
  the nightly updates and restarts follow that clock. Pressing Enter keeps the current one, and
  `--timezone` sets it without asking.
- The note after an update gives the exact time instead of "last night", which was also used for
  an update installed by hand early in the morning.
- The installer now says that a new install starts with eight channels, as it has since 0.5.0.

## 0.5.0 (November 27, 2026)

- New videos now appear on Subscriptions without reloading the page. A button next to Refresh
  shows how many are waiting, and when you pause, Refresh counts down from 3 and they slide in at
  the top. To add them only when you click, turn off Auto-refresh Subscriptions page in Settings.
- The Subscriptions feed settings are simpler. Each channel is checked about once an hour, busy
  channels more often and quiet ones less often, and the setting for how often to check is gone.
- When groups are on, a channel's page shows its group button right after Subscribed, so you can
  subscribe to a channel and choose its group without leaving the page.
- The Settings page has clearer wording throughout, and every setting explains in a full sentence
  what it does.
- A new install starts with eight channels instead of six: NetworkChuck and Wolfgang's Channel.
  Existing installs keep their own subscriptions.

## 0.4.2 (November 27, 2026)

- Channel addresses with a name, such as youtube.com/@name, and the older youtube.com/c/name and
  youtube.com/user/name addresses now open the channel in the app. This works for links in video
  descriptions and comments, for links pasted into the search box, and for links that the
  LibreHost YT Links browser extension sends to the app.

## 0.4.1 (November 27, 2026)

- When a newer version is available, the note at the top of the page now has an Install now
  button, so you can install it from any page without opening Settings first. It asks once
  more before it starts.

## 0.4.0 (November 27, 2026)

- The app can now keep itself up to date. Every night it checks GitHub for a newer version and
  installs small updates by itself, then tells you what changed the next time you open it.
  Bigger updates with new features are offered in Settings → Updates, where you install them
  with one button. You can turn automatic updates off there. If an update does not start, the
  app goes back to the version that worked.
- The channel counts in Settings → Groups now sit in a column of fixed width, so the delete
  buttons line up.
