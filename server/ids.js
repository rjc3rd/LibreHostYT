// Channel and video ids the app accepts. YouTube ids look like UC… (channels) and 11 characters
// (videos). The other sites' ids (owner, Nov 30, 2026) carry the site's name as a prefix, which never
// appears in a YouTube id, so they can't be mixed up:
//   Rumble:   "rumble:c:Name" / "rumble:user:Name" (rumble.com/c/… or /user/…), videos "rumble:v7j5cx8"
//   Odysee:   "odysee:@Name:<claim id>", videos "odysee:<claim id>" (40 hex characters)
//   BitChute: "bitchute:c:<channel id>", videos "bitchute:<video id>"
export const YT_CHANNEL = /^UC[\w-]{22}$/;
export const YT_VIDEO = /^[\w-]{11}$/;
export const RUMBLE_CHANNEL = /^rumble:(c|user):[A-Za-z0-9_.-]{1,80}$/;
export const RUMBLE_VIDEO = /^rumble:v[a-z0-9]{3,12}$/;
export const ODYSEE_CHANNEL = /^odysee:@[^\s=&#:$@%?;/\\"<>{}|^~[\]`]{1,100}:[0-9a-f]{40}$/;
export const ODYSEE_VIDEO = /^odysee:[0-9a-f]{40}$/;
export const BITCHUTE_CHANNEL = /^bitchute:c:[A-Za-z0-9]{6,20}$/;
export const BITCHUTE_VIDEO = /^bitchute:[A-Za-z0-9]{6,20}$/;

const CHANNELS = [YT_CHANNEL, RUMBLE_CHANNEL, ODYSEE_CHANNEL, BITCHUTE_CHANNEL];
const VIDEOS = [YT_VIDEO, RUMBLE_VIDEO, ODYSEE_VIDEO, BITCHUTE_VIDEO];
export const isChannel = id => typeof id === 'string' && CHANNELS.some(r => r.test(id));
export const isVideo = id => typeof id === 'string' && VIDEOS.some(r => r.test(id));

// The site an id belongs to: 'youtube', 'rumble', 'odysee' or 'bitchute'.
export const OTHER_SITES = ['rumble', 'odysee', 'bitchute'];
export const siteOf = id => (typeof id === 'string' && OTHER_SITES.includes(id.split(':')[0]) ? id.split(':')[0] : 'youtube');
export const isOther = id => siteOf(id) !== 'youtube';
export const isRumble = id => siteOf(id) === 'rumble';

// Pictures from the other sites' own image servers only (and always through the VM, images.js).
export const SITE_IMAGE = /^https:\/\/(([a-z0-9-]+\.)+rumble\.cloud|thumbs\.odycdn\.com|thumbnails\.odycdn\.com|thumbnails\.lbry\.com|static-\d{1,2}\.bitchute\.com)\//i;
export const SITE_IMAGE_HOST = /^(([a-z0-9-]+\.)+rumble\.cloud|thumbs\.odycdn\.com|thumbnails\.odycdn\.com|thumbnails\.lbry\.com|static-\d{1,2}\.bitchute\.com)$/i;
export const cleanSiteImage = u => (SITE_IMAGE.test(u || '') && !/\s/.test(u) ? String(u).slice(0, 800) : '');

// A video's address on its own site, as History and Saved keep it.
export const SITE_VIDEO_URL = /^https:\/\/(rumble\.com\/v[a-z0-9]{3,12}-[^?#\s]{0,300}\.html|odysee\.com\/[^?#\s]{1,300}:[0-9a-f]{40}|www\.bitchute\.com\/video\/[A-Za-z0-9]{6,20}\/)$/;
// The embedded player's own code (Rumble: "v…" from the video number; Odysee: "name:claim id";
// BitChute: the video id).
export const EMBED_CODE = /^(v[a-z0-9]{3,12}|[^\s=&#:$@%?;/\\"<>{}|^~[\]`]{1,255}:[0-9a-f]{40}|[A-Za-z0-9]{6,20})$/;
