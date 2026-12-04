# Changes

Each version's changes, newest first. The app reads this file after it updates itself, so the
note it shows lists what changed. Versions before 0.4.0 are described on the
[Releases page](https://github.com/rjc3rd/LibreHostYT/releases).

How the version numbers work: the last number (0.4.1, 0.4.2) goes up for fixes and small
improvements, which the app installs by itself at night. The middle number (0.5.0) goes up for
new features, which the app offers and you install when you choose.

## 1.4.0 (December 4, 2026)

- Settings is easier to find your way around. Each box shows its title and its opening sentence,
  and a click on the title or its arrow opens the rest. A new install opens with only Appearance
  open, since choosing how the app looks is usually the first thing people do. The app remembers
  which boxes you leave open.
- You can put the Settings boxes in any order: drag a box by the grabber dots on its right, or
  focus the dots and use the up and down arrow keys. "Reset the order" under the last box puts
  them back. Your order is saved on your machine, like your other settings.
- The boxes are in a new order: Appearance, Search and sites, Home, Subscriptions feed, Groups,
  Watched videos, Player, Channel pages, Show or hide, Blocked and hidden, and Data. Updates is
  now the last box, because it mostly runs on its own and the app announces a bigger update
  when you open it.
- Some boxes were combined. Search and the Rumble, Odysee and BitChute switches share the box
  "Search and sites", and Blocked channels and "Hide videos whose titles contain" share the box
  "Blocked and hidden". Data saver is now the last switch in Player.
- Fixed: when a video was loading through yt-dlp and you left the page at the wrong moment, it
  could start playing out of sight, so you heard it without seeing it.
- Fixed: the fallback player's relay now checks every redirect before following it, so it only
  ever connects to YouTube's video servers. The app's error log no longer keeps YouTube's video
  links, which include your machine's internet address.
- Wording brought up to date: the Blocked channels text now says that blocking a channel you
  follow unsubscribes you from it, the message after an import no longer mentions a Refresh
  button that is gone, and several descriptions name the new boxes.

## 1.3.0 (December 4, 2026)

- Videos whose uploader does not allow YouTube's embedded player now play anyway. The player says
  why and falls back to yt-dlp on your machine, which passes the video through to the page without
  saving it, so these videos take a few seconds longer to start. Before, they showed only a Watch
  on YouTube button. The update installs yt-dlp from its own GitHub releases and keeps it current.
- The watch page has a Block button right after Subscribe, and Save moved next to the
  YouTube button. It keeps the channel's videos out of Home,
  Up Next and search, the video keeps playing, and a second click unblocks the channel.
- Blocking a channel you follow unsubscribes you from it too, after asking first ("Unsubscribe and
  block?"). Its groups are not kept, so following it again later starts it under Unassigned. Undo,
  right after, puts back both the subscription and its groups.
- Every button that leads to YouTube, Rumble, Odysee or BitChute now opens in a new tab, so the app
  stays open in its own tab.
- The Copy link button is gone from the watch page. To copy a video's link, right-click the site
  button beside Save. The ⋮ menu no longer has "Open in another tab", because "Open on YouTube"
  already opens a new tab.
- While the "Members-only videos" switch is off, channel pages and playlists hide members-only
  videos too, as Subscriptions, Home and search already did.
- Words in "Hide videos whose titles contain" now hide videos on channel pages and in playlists
  as well, as the setting already promised.

## 1.2.0 (December 1, 2026)

- The History page looks like the Channels page: site buttons after the title and the same search
  bar with a group menu. Remove these N removes just the videos a search, a group or a site shows,
  after asking first, and the button that empties everything says Clear all history.

## 1.1.0 (December 1, 2026)

- The quick playlist: tick the box on any video's thumbnail, on any page, and a Quick playlist
  button at the top counts them. It plays them in the order you ticked, even with autoplay off.
  YouTube videos move on by themselves; for Rumble, Odysee and BitChute, a Next button under the
  player moves on. The list shows where you are, keeps played videos dimmed, and a ✕ beside the
  button clears it.

## 1.0.0 (December 1, 2026)

- Rumble, Odysee and BitChute join YouTube. Their channels' newest videos appear in Subscriptions
  with your YouTube ones, play on the app's watch page in each site's own player, and open their
  own channel pages inside the app. Home can show each site's popular videos of the week. Each
  site has a switch in Settings → Sites; YouTube is always on.
- Home, Explore, Subscriptions and Channels have site buttons right after the title, in the same
  spot on every page, and each page remembers which sites it shows.
- Search looks on YouTube only. A Rumble, Odysee or BitChute link pasted into the search bar opens
  that channel or video in the app, where Subscribe adds the channel.
- The Channels page has one search bar on the title row, with a group menu inside it. Changing the
  group or check level of more than one channel now asks first.
- New installs start with 20 channels from all four sites in four groups.
- Smaller improvements: the whole title of a long video title on hover, channel names in search
  results again, Settings changes reaching other open tabs at once, and a YouTube label on cards
  while another site is on.

## 0.9.1 (November 30, 2026)

- Before each update, the app now saves a copy of your data: subscriptions, groups, history and
  settings. If the new version does not start, the app goes back to the version that worked and
  puts the copy back, so everything is exactly as it was before the update. The two most recent
  copies are kept in /var/backups/librehost-yt-updates.

## 0.9.0 (November 30, 2026)

- Clicking All on the Subscriptions page now ticks every group's box, so you can untick the groups
  you don't want to see, and only those groups are hidden. A group you make later shows up by
  itself. Clicking a group's name still shows only that group, and ticking every box again brings
  back All. When no box is ticked, the page says so and offers a Show all button. A channel that
  is in a hidden group and also in a group that is still ticked keeps showing.

## 0.8.0 (November 29, 2026)

- A video preview that you leave playing now grows. When you rest the mouse on a thumbnail, the
  video plays there as before, and if you let it keep playing for 30 seconds, it grows from its
  spot to theater size in front of the page, which is blurred and darkened behind it. Click the
  video to pause it, press F or use the button below it for full screen, and press Esc, click
  Close or click outside the video to close it. When the video ends, it shrinks back into its
  thumbnail. A video that has grown counts as watched. Settings → Player has a switch for this
  and a choice of 15, 30 or 45 seconds or 1 minute before the preview grows.
- On the Channels page, unsubscribing no longer makes cards disappear. The card stays where it is,
  dimmed, and its button turns into Subscribe, which takes the change back. The cards go away when
  you leave or reload the page, search, or pick another group.
- Ticked channels stay ticked after you change their group or level or unsubscribe from them, so
  you can make several changes in a row. Only a change to more than 20 channels at once asks first.
  Clear selection appears as soon as one channel is ticked, and the Esc key also clears the ticks;
  clicking elsewhere on the page never does.
- The Subscribe and Unsubscribe buttons on the Channels page keep the same width whichever word
  they show.
- The note at the top of the page after an update shows each change in whole sentences instead of
  cutting long ones off, and on the Settings page it is as wide as the settings below it.

## 0.7.0 (November 28, 2026)

- The app keeps every channel video it has been given, so it never asks YouTube for the same
  videos twice. A channel's page opens from what the app already has, and More videos continues
  from where it left off, even days later. Channels you don't follow are kept for 30 days after
  you last looked at them, and unsubscribing keeps a channel's videos for 30 days too, so
  subscribing again brings everything back.
- Each channel is checked according to how busy it is: Very busy every 20 minutes, Busy every
  hour, Regular every 3 hours, Slow every 12 hours and Quiet once a day. The app works this out
  from the channel's recent uploads and keeps it up to date. The Channels page shows each
  channel's level, marked Automatic or Pinned, and you can pin a different one. Altogether the
  app now asks YouTube far less often.
- The Channels page shows each channel as a card. Ticking channels lets you change their group or
  level, or unsubscribe from them, all at once.
- A change in one tab now shows in your other open tabs of the app at once: subscribing,
  unsubscribing, groups and levels.
- Subscribing again to a channel within 30 days brings back its groups along with its videos.
- Videos per channel goes from 1 to 25, and the slider shows the number while you drag it.
- Buttons no longer move when another one appears beside them or changes its word. On a channel's
  page the sort buttons are at the far right, then Block, Subscribe and the group button, and the
  group button's place is kept until you subscribe. The watch page and History follow the same
  order.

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
