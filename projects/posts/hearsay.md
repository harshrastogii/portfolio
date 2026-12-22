---
title: Hearsay
seo_title: "Hearsay: one free desktop app for eight speech-to-text services"
dek: "A free, open-source desktop app that turns recordings into transcripts with any of eight speech-to-text services, using your own API key."
# Sits between the featured films and "Everything else", as it does on the
# homepage. A half step, so the numbered projects after it keep their codes.
order: 3.5
code: APP·01
topics: [app]
pill: Free download
live: true
runs_on: macOS, Windows, Linux
built_with: [Tauri 2, Rust, React, TypeScript, Tailwind CSS]
links:
  - { label: "Download", href: "#install" }
  - { label: "Code on GitHub", href: "https://github.com/harshrastogii/hearsay" }
cover: { src: "/assets/projects/hearsay.webp", alt: "Hearsay showing a transcribed call: its length, speakers and word count, a chart of who spoke when, and each speaker's share of the talking", caption: "Hearsay 0.1.1 with a sample recording, December 2026." }
# Facts: the app's README and source at v0.1.1 (22 December 2026). The
# download links use the releases' version-free file names, so they always
# fetch the newest version. The screenshots are the app's own demo mode with
# made-up data: no real recording or client appears in them.
---

## Why I built it

Every speech-to-text service has its own website, its own settings and its own output format. Finding the one that suits a recording means setting up several accounts and learning several dashboards.

Hearsay started as a small web page on my Mac that only worked with Deepgram. I rebuilt it as a desktop app that puts eight services behind one screen, so the settings, the transcript and the exports look the same whichever one does the work.

It works with Deepgram, Speechmatics, AssemblyAI, Gladia, ElevenLabs, Groq, Azure and Google Cloud.

## What it does

- **Shows who spoke, and when.** A chart of the whole recording, each speaker's share of the talking, and a transcript you can search and play back word by word. Groq is the exception: it doesn't label speakers.
- **Checks your key before you rely on it.** A five-second test clip goes to the service and comes back transcribed, so a wrong key or region shows up before a long upload does.
- **Offers only the settings each service has.** Language and custom words work everywhere. Models, regions and speaker counts appear where the service supports them, with a warning about combinations it won't accept.
- **Exports what you need.** Plain text, text with speakers, timestamped text, SRT and VTT subtitles, and JSON.
- **Doesn't charge you twice.** Every transcript is saved on your computer. The same file with the same settings opens from there instead of being sent again.
- **Handles long recordings.** Where a service limits size or length, Hearsay splits the audio, sends the parts and joins the results back together. This needs ffmpeg installed.

The app is free. The services aren't always: you use your own API key and pay the service directly for what you transcribe.

<h2 id="install">Install</h2>

| Your computer | Download |
|---|---|
| Mac with Apple silicon (M1 or later) | [Hearsay for Apple silicon (.dmg)](https://github.com/harshrastogii/hearsay/releases/latest/download/Hearsay_mac_aarch64.dmg) |
| Mac with an Intel processor | [Hearsay for Intel Macs (.dmg)](https://github.com/harshrastogii/hearsay/releases/latest/download/Hearsay_mac_x64.dmg) |
| Windows 10 or 11 | [Hearsay for Windows (.exe)](https://github.com/harshrastogii/hearsay/releases/latest/download/Hearsay_windows_x64-setup.exe) |
| Linux | [AppImage](https://github.com/harshrastogii/hearsay/releases/latest/download/Hearsay_linux_x64.AppImage), [.deb](https://github.com/harshrastogii/hearsay/releases/latest/download/Hearsay_linux_x64.deb) or [.rpm](https://github.com/harshrastogii/hearsay/releases/latest/download/Hearsay_linux_x64.rpm) (ARM versions are [on GitHub](https://github.com/harshrastogii/hearsay/releases/latest)) |

**You may see a warning the first time you open it.** Apple and Microsoft haven't verified Hearsay yet, so your computer may say it can't check the app. You only have to allow it once:

- **Mac:** open System Settings, then Privacy & Security, scroll down and click Open Anyway.
- **Windows:** click More info, then Run anyway.

On a Mac with Homebrew, this command installs it without the warning:

```bash
brew install --cask harshrastogii/tap/hearsay
```

After that, Hearsay checks for new versions itself and offers to install them.

## What happens to your recordings

There is no Hearsay account and no Hearsay server. A recording leaves your computer only when you press Transcribe, and goes only to the service you chose.

API keys are kept in the system's own key store: Keychain on a Mac, Credential Manager on Windows, the keyring on Linux. The part of the app you see never receives a saved key, only a masked hint of it. There are no analytics. The one request Hearsay makes for itself is the check for a new version.

## How it's built

Hearsay is a Tauri app: a Rust program that talks to the services, with an interface in React. The Mac download is about 4 MB.

Each service is one file, an adapter that lists its settings, sends the audio the way that service expects, and turns the answer into one shared transcript format. The charts, playback, history and exports only ever read that format, so adding a ninth service is usually one new file.

The code is on GitHub under the MIT licence.

## What's next

Getting the app verified by Apple and Microsoft, so the first-open warning goes away. After that: comparing two services on the same recording, and transcribing on the computer itself with Whisper.
