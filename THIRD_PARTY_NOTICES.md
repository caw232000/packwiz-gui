# Third-party notices

PackWiz GUI is released under the MIT License (see [`LICENSE`](LICENSE)). It
includes or redistributes the third-party software listed below.

## packwiz

Windows builds bundle the packwiz command-line tool as `packwiz.exe`, and macOS
builds as `packwiz`.

- Project: https://github.com/packwiz/packwiz
- License: MIT

PackWiz GUI is an independent project. It is not affiliated with, or endorsed
by, the packwiz project.

packwiz is a Go program, compiled into a single executable that includes the Go
modules it depends on. Their licenses ship beside it as `packwiz-licenses.txt`,
generated from the executable itself by `scripts/fetch-packwiz.mjs`. Release
builds compile packwiz from its pinned commit in CI, where that list is complete.

The packwiz license, reproduced exactly as published:

```text
MIT License

Copyright (c) 2019

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Electron and Chromium

Every build ships Electron's license and the licenses of Chromium and its
components as `LICENSE.electron.txt` and `LICENSES.chromium.html`, next to the
application executable.

## JavaScript packages

The JavaScript libraries bundled into the app are listed, with their full
license texts, in `THIRD_PARTY_LICENSES.txt`. That file is generated from the
real module graph during `npm run build` and ships in the app's `resources`
folder.
