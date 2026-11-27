// The LibreWolf/Firefox extension in companion/librehost-yt-redirect: which YouTube addresses
// it sends to the app, and which it leaves alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
await import('../companion/librehost-yt-redirect/redirect.js');
const { appPath, cleanBase, seconds } = globalThis.LibreHostRedirect;

test('videos, Shorts, live links and short links open the same video', () => {
  assert.equal(appPath('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), '/watch?v=dQw4w9WgXcQ');
  assert.equal(appPath('https://youtube.com/watch?v=dQw4w9WgXcQ&feature=share&si=abc'), '/watch?v=dQw4w9WgXcQ');
  assert.equal(appPath('https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s'), '/watch?v=dQw4w9WgXcQ&t=90');
  assert.equal(appPath('https://youtu.be/dQw4w9WgXcQ?t=42'), '/watch?v=dQw4w9WgXcQ&t=42');
  assert.equal(appPath('https://youtu.be/dQw4w9WgXcQ?si=xyz'), '/watch?v=dQw4w9WgXcQ');
  assert.equal(appPath('https://www.youtube.com/shorts/dQw4w9WgXcQ'), '/watch?v=dQw4w9WgXcQ');
  assert.equal(appPath('https://www.youtube.com/live/dQw4w9WgXcQ?si=1'), '/watch?v=dQw4w9WgXcQ');
  assert.equal(appPath('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabcdefghij12'), '/watch?v=dQw4w9WgXcQ&list=PLabcdefghij12');
});

test('playlists, channels, searches and the home page', () => {
  assert.equal(appPath('https://www.youtube.com/playlist?list=PLabcdefghij12'), '/playlist?list=PLabcdefghij12');
  assert.equal(appPath('https://www.youtube.com/channel/UCBJycsmduvYEL83R_U4JriQ/videos'), '/channel/UCBJycsmduvYEL83R_U4JriQ');
  assert.equal(appPath('https://www.youtube.com/results?search_query=hand+well+pump'), '/search?q=hand%20well%20pump');
  assert.equal(appPath('https://www.youtube.com/'), '/');
  assert.equal(appPath('https://www.youtube.com/feed/subscriptions'), '/');
});

test('channel names: @name, /c/ and /user/ open the channel', () => {
  assert.equal(appPath('https://www.youtube.com/@NetworkChuck'), '/@NetworkChuck');
  assert.equal(appPath('https://m.youtube.com/@WolfgangsChannel/videos'), '/@WolfgangsChannel');
  assert.equal(appPath('https://www.youtube.com/@NetworkChuck?si=abc'), '/@NetworkChuck');
  assert.equal(appPath('https://www.youtube.com/c/NetworkChuck'), '/c/NetworkChuck');
  assert.equal(appPath('https://www.youtube.com/user/Vsauce/featured'), '/user/Vsauce');
  assert.equal(appPath('https://www.youtube.com/@J%C3%BCrgen'), '/@J%C3%BCrgen');
});

test('what the app cannot open stays on YouTube', () => {
  for (const u of ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'https://www.youtube.com/@name/community/x', 'https://www.youtube.com/account',
    'https://music.youtube.com/watch?v=dQw4w9WgXcQ', 'https://studio.youtube.com/', 'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/watch', 'https://www.youtube.com/results?search_query=', 'https://youtu.be/', 'https://accounts.google.com/',
    'https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'ftp://www.youtube.com/watch?v=dQw4w9WgXcQ', 'not a url']) {
    assert.equal(appPath(u), null, u);
  }
});

test('times and the app address', () => {
  assert.equal(seconds('1h2m3s'), 3723);
  assert.equal(seconds('90'), 90);
  assert.equal(seconds('x'), 0);
  assert.equal(seconds(''), 0);
  assert.equal(cleanBase('https://yt.librehost.lan/'), 'https://yt.librehost.lan');
  assert.equal(cleanBase(' http://192.168.1.50:8080/settings '), 'http://192.168.1.50:8080');
  assert.equal(cleanBase('https://www.youtube.com'), null);
  assert.equal(cleanBase('javascript:alert(1)'), null);
  assert.equal(cleanBase('https://user:pw@yt.lan'), null);
  assert.equal(cleanBase('yt.librehost.lan'), null);
});
