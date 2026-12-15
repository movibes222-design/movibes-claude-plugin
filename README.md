# Mov.ibes Editor

Edit CapCut desktop projects by talking to Claude, on macOS and Windows. The plugin creates projects, places and trims clips, changes speed and volume, and adds text, SRT subtitles, transitions and filters. You open the result in CapCut, keep editing it there, and export it yourself.

Mov.ibes Editor is an independent product. It is not affiliated with or endorsed by CapCut or ByteDance.

## Requirements

- CapCut desktop, opened at least once. Versions up to 10 can be edited; version 11 and later, and encrypted projects, are not editable.
- Node.js 18 or later.
- Recommended: ffmpeg, whose `ffprobe` reads the length of video and audio files. Without it, Claude asks you for the duration.

## Install (authorized people only)

You need access to this private repository and GitHub signed in on your computer.

```
claude plugin marketplace add movibes222-design/movibes-claude-plugin
claude plugin install movibes-editor@movibes
```

## How to use it

1. Put your media in `Movies/Movibes` (macOS) or `Videos\Movibes` (Windows).
2. Close CapCut.
3. Ask Claude for the edit.
4. Open CapCut and enter the project.

Example prompts:

- "Create a 9:16 project called Beach Reel and place clips/a.mp4 and clips/b.mp4 one after the other, 3 seconds each."
- "Duplicate my project 0915 and add the subtitles from subs/song.srt at the bottom."
- "In Beach Reel, lower the music to -12 dB with a 2 second fade out, then check the project."

## What it runs, reads and writes

- **Runs** a local Node.js server over stdio. It starts `ffprobe` and `ffmpeg` if installed, plus system commands that detect CapCut: `mdfind`, `plutil` and `ps` on macOS, `tasklist` on Windows.
- **Reads** your CapCut project files, and media inside the Movibes folder or the project folder.
- **Writes** only to projects it created, duplicated, or that you explicitly asked it to adopt. It saves a backup before each change. Its records are stored in `Library/Application Support/Movibes/capcut-plugin` (macOS) or `%APPDATA%\Movibes\capcut-plugin` (Windows).
- **Sends** nothing. The server makes no network requests, has no telemetry and needs no account. Project details returned by the tools are visible to Claude in your conversation.

It does not generate images, video or audio with AI, and it does not run code supplied by the model.

## Troubleshooting

- **"CapCut is open"**: quit CapCut completely and try again.
- **"File is not inside the allowed folders"**: move it to the Movibes folder.
- **A change looks wrong**: ask Claude to undo the last change.
- **The project is not visible**: restart CapCut.

## Privacy and support

- Privacy policy: https://movibes.co/privacy
- Support: soporte@movibes.co

## En español

Edita proyectos de CapCut de escritorio hablando con Claude. Pon tus archivos en la carpeta Movibes, cierra CapCut, pide la edición y vuelve a abrirlo para ver el resultado. Todo ocurre en tu computador, con respaldo antes de cada cambio.
