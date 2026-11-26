import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upstream } from '../server/images.js';
const u = s => upstream(new URL(s, 'http://local'));

test('thumbnails go only to i.ytimg.com', () => {
  assert.equal(u('/img/vi/dQw4w9WgXcQ/mqdefault.jpg'), 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg');
  assert.equal(u('/img/vi/dQw4w9WgXcQ/hq720.jpg?sqp=abc&evil=1'), 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg?sqp=abc');
  assert.equal(u('/img/vi/../../etc/passwd'), null);
  assert.equal(u('/img/vi/dQw4w9WgXcQ/x.png'), null);
});

test('channel pictures only from YouTube picture hosts', () => {
  assert.equal(u('/img/a?u=' + encodeURIComponent('https://yt3.ggpht.com/abc=s176')), 'https://yt3.ggpht.com/abc=s176');
  assert.equal(u('/img/a?u=' + encodeURIComponent('https://evil.example/x.jpg')), null);
  assert.equal(u('/img/a?u=' + encodeURIComponent('http://yt3.ggpht.com/x')), null);
  assert.equal(u('/img/a?u=' + encodeURIComponent('https://yt3.ggpht.com:444/x')), null);
  assert.equal(u('/img/other'), null);
});

test('YouTube Music playlist covers only from i9.ytimg.com/s_p', () => {
  assert.equal(u('/img/s_p/RDCLAK5uy_llicVTy8JTX0jwExxTZpE2iiFxWO6exs8/maxresdefault.jpg?sqp=a&rs=b&v=1'), 'https://i9.ytimg.com/s_p/RDCLAK5uy_llicVTy8JTX0jwExxTZpE2iiFxWO6exs8/maxresdefault.jpg?sqp=a&rs=b');
  assert.equal(u('/img/s_p/../../etc/passwd'), null);
  assert.equal(u('/img/s_p/RDCLAK5uy_llicVTy8JTX0jwExxTZpE2iiFxWO6exs8/x.png'), null);
});
