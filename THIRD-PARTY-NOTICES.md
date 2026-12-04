# Third-party notices

LibreHost YT's own code was written from scratch. Its look is inspired by
FreeTube and some ideas come from Invidious, but no code was copied from either.
LibreHost YT is unofficial and not affiliated with YouTube or Google.

The release ships these packages unchanged in `node_modules/`. Their license
texts are in `licenses/` where the package includes one.

| Package | Version | License | Copyright |
| --- | --- | --- | --- |
| [youtubei.js](https://github.com/LuanRT/YouTube.js) | 18.3.0 | MIT | Copyright (c) 2021 LuanRT |
| [@bufbuild/protobuf](https://github.com/bufbuild/protobuf-es) | 2.17.0 | Apache-2.0 AND BSD-3-Clause | Copyright Buf Technologies, Inc. (the package ships no license file; texts: <https://www.apache.org/licenses/LICENSE-2.0> and <https://opensource.org/license/bsd-3-clause>) |
| [fflate](https://github.com/101arrowz/fflate) | 0.8.3 | MIT | Copyright (c) Arjun Barrett |
| [hls.js](https://github.com/video-dev/hls.js) | 1.7.4 | Apache-2.0 | Copyright (c) 2017 Dailymotion; parts Copyright (c) 2013-2015 Brightcove |
| [meriyah](https://github.com/meriyah/meriyah) | 7.4.3 | ISC | Copyright (c) 2019 and later, KFlash and others |

Videos play in YouTube's own embedded player, loaded from youtube.com in your
browser; it is YouTube's software under YouTube's terms, not part of this release.

When an uploader does not allow YouTube's embedded player, the fallback player uses
[yt-dlp](https://github.com/yt-dlp/yt-dlp) (The Unlicense, public domain). It is not part of
this release: the installer downloads it from yt-dlp's own GitHub releases, checks it against
the checksum list published with it, and keeps it updated.
