# Ideas

A wall in [Tisty](https://www.tisty.app/) for loose ideas, each on a short note.

- Write, sort and remove notes.
- Read as a wall any document with `view: notes` in its front matter.
- Turn an idea into a task, or file it in a document or on a day of your diary.
- Leave an idea from anywhere with the **Idea** mode of the quick capture.

It is one of Tisty's official plugins, and comes with it, turned on.

## Your ideas

- Tisty keeps them in a document, as Markdown. If you turn the plugin off, they stay
  there.
- It never reads your diary, and reads a task only when an idea points to it.
- It never connects to the internet and includes no libraries.

## Develop

Requires [Node.js](https://nodejs.org) 22.18 or later, and Edge or Chrome for the
tests.

```sh
npm ci
npm run build    # builds the plugin in package/
npm run check    # runs the tests and every check of the directory
npm run update   # brings the latest sdk/
```

Tisty reserves the id of this plugin, so **Install it from its folder** does not
accept it. To see it in the app,
[build Tisty with it](https://github.com/rgment-dev/Tisty/blob/main/CONTRIBUTING.md#the-official-plugins).

## The code

| Where | What it has |
| :-- | :-- |
| `manifest.json` | What the plugin adds and each permission, with its reason |
| `src/sheet.ts` | The wall |
| `src/index.ts`, `src/handlers/` | What arrives from the quick capture, and the number beside Ideas |
| `src/api/unsaved.ts` | Keeps each change until it is written |
| `src/ui/` | What is drawn. It never calls Tisty. |
| `src/api/` | The calls to Tisty |
| `src/core/` | The plugin's own rules, with no screen and no Tisty |
| `src/words/`, `locales/` | The texts, in each language |
| `sdk/` | Comes from Tisty. Do not edit it. |

`tests/sheet.md` and `tests/sheet.json` are also in `fixtures/ideas/` of Tisty, so that
both read a sheet alike. If you change one, change the other.

Before changing anything, read [AGENTS.md](AGENTS.md). To make your own plugin,
start with [Create your first plugin](https://plugins.tisty.app/first-plugin).

## Publish a version

It goes through the same review as any other plugin.

1. [Propose it](https://plugins.tisty.app/propose) the first time, or publish a
   [new version](https://plugins.tisty.app/versions). Its folder is
   `community-plugins/rgment-dev/ideas/`.
2. Approve its signature in
   [tisty-plugins](https://github.com/rgment-dev/tisty-plugins/actions).
3. [Fix the version](https://github.com/rgment-dev/Tisty/blob/main/CONTRIBUTING.md#the-official-plugins)
   that the next Tisty includes.

## License

[MIT with the AI Reciprocity Terms 1.0](LICENSE). `sdk/` is the template's, and
stays under MIT alone.

Some of its styles and pieces began in Tisty's own window, which is
AGPL-3.0-only; its author gives these copies under this license. The icons are
Lucide's, under the ISC License: [icons-notice.txt](icons-notice.txt).

The French words began in the translation of Tisty by
[sebasconvert-tech](https://github.com/sebasconvert-tech).

AI reciprocity (training, research, and study): see [ART.md](ART.md).
