---
title: Velic
seo_title: "Velic: a free video and music player for Mac, Windows and Linux"
dek: "A free, open-source video and music player with a library, subtitles, an equalizer and casting. Written in Rust, with an interface designed by JUXTOPPOSED."
kind: app                    # listed on /apps, not among the projects
order: 2
code: APP·02
pill: Free download
live: true
runs_on: macOS, Windows, Linux
built_with: [Rust, egui, ffmpeg]
links:
  - { label: "Download", href: "#install" }
  - { label: "Code on GitHub", href: "https://github.com/harshrastogii/velic" }
cover: { src: "/assets/projects/velic.webp", alt: "Velic's video library: six videos with their covers and lengths, and a sidebar for music, network, playlists and recent files", caption: "Velic 0.1.0 with made-up sample videos, December 2026. Interface design by JUXTOPPOSED." }
# Facts: the app's README, THIRD_PARTY.md and source at v0.1.0 (22 December
# 2026). The download links use the releases' version-free file names, so they
# always fetch the newest version. The screenshots were taken with the app's
# own --screenshot mode; the videos in them are drawn landscapes, not films.
# The design is CC BY 4.0: keep the credit, the licence link and the note that
# it was changed on this page, and the credit on the card.
---

## Where it came from

JUXTOPPOSED published [VLC Redesign](https://www.figma.com/community/file/1691465999134370980/vlc-redesign), a design for what VLC could look like today. It was a set of pictures in Figma, not something you could run.

I built it into a working player. The code is new, written in Rust. I also drew the screens the design didn't have, and gave the app its own name and logo.

## What it does

- **Plays almost anything.** Video and music files, discs, network streams, cameras, microphones and your own screen.
- **Keeps a library.** Point it at your folders and it sorts them into videos, artists, albums and genres, with covers, favourites, playlists and a list of what you haven't finished.
- **Gives you control while you watch.** Subtitles in the common formats, audio and subtitle sync, bookmarks, a loop between two points, speeds from 0.25× to 2×, frame by frame, and playing in reverse.
- **Adjusts sound and picture.** An equalizer, a compressor, spatial sound and visualizers. Colour, crop, rotate, sharpen and deinterlace.
- **Sends video elsewhere.** Convert a file, stream it over your network, cast it to a DLNA TV, or control Velic from your phone's browser.
- **Fits how you use it.** Move the buttons on the player bar, change any shortcut, and pick a light or dark theme and an accent colour.

<img src="/assets/projects/velic-player.webp" alt="Velic's player: a list of videos on the left, a video open on the right, and the timeline, volume and buttons along the bottom" width="1920" height="1140" loading="lazy" decoding="async">

It comes in nine languages: English, German, Spanish, French, Italian, Japanese, Portuguese, Russian and Chinese.

<h2 id="install">Install</h2>

| Your computer | Download |
|---|---|
| Mac with Apple silicon (M1 or later) | [Velic for Apple silicon (.dmg)](https://github.com/harshrastogii/velic/releases/latest/download/Velic_mac_aarch64.dmg) |
| Mac with an Intel processor | [Velic for Intel Macs (.dmg)](https://github.com/harshrastogii/velic/releases/latest/download/Velic_mac_x64.dmg) |
| Windows 10 or 11 | [Velic for Windows (.exe)](https://github.com/harshrastogii/velic/releases/latest/download/Velic_windows_x64-setup.exe) |
| Linux | [AppImage](https://github.com/harshrastogii/velic/releases/latest/download/Velic_linux_x64.AppImage), [.deb](https://github.com/harshrastogii/velic/releases/latest/download/Velic_linux_x64.deb) or [.rpm](https://github.com/harshrastogii/velic/releases/latest/download/Velic_linux_x64.rpm) (ARM versions are [on GitHub](https://github.com/harshrastogii/velic/releases/latest)) |

Macs need macOS 11 or newer. Linux needs a 2022 or later system, such as Ubuntu 22.04 or Fedora 36.

**You may see a warning the first time you open it.** Apple and Microsoft haven't verified Velic yet, so your computer may say it can't check the app. You only have to allow it once:

- **Mac:** close the warning, open System Settings, then Privacy & Security, scroll down and click Open Anyway.
- **Windows:** click More info, then Run anyway.

On a Mac with Homebrew, you can install it with one command:

```bash
brew install --cask harshrastogii/tap/velic
```

After that, Velic checks for new versions itself and offers to install them. That check is the only request it makes on its own when it opens, and you can turn it off in Settings.

## How it's built

Velic is a Rust program, with its interface drawn in egui. It brings its own copy of ffmpeg to read and convert files, which is why the download is 60 to 95 MB and why there is nothing else to install.

Every update is checked against a signing key built into the app before it is installed.

## What doesn't work yet

This is the first release, and some things are missing:

- Copy-protected discs don't open, and disc menus don't show. Discs play title by title.
- Casting reaches DLNA TVs and speakers, not Chromecast or AirPlay.
- The keyboard's media keys don't control it yet.
- Screen readers can't read the window yet.
- Some extras are on the Mac only: the menu-bar icon, "now playing" notifications, and playing a video as the desktop background.

## Credits

The interface is based on [VLC Redesign by JUXTOPPOSED](https://www.figma.com/community/file/1691465999134370980/vlc-redesign), including its icons, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) with changes. JUXTOPPOSED hasn't endorsed Velic.

Velic isn't made or endorsed by VideoLAN, the makers of VLC, and contains none of VLC's code. Its own code is on GitHub under the GNU GPL 3.0.
