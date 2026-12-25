# Ideas

Tisty's official plugin for Ideas: loose ideas as notes on one wall. It ships
with the installer, turned on; turn it off and the sheet stays where it is, as
Markdown.

- Write, sort and remove notes, or mark off what an assistant says is old.
- Turn an idea into a task, or file it in a document or on a day of the diary, and
  open where it went.
- Read the wall of a locked or archived sheet, and of any document whose front
  matter says `view: notes`.
- In the quick capture it adds the Idea mode.

Tisty keeps the sheet, holds an idea to 140 characters and carries it to where
it goes in one step. The plugin never reads the diary, reads a task only when the
mark on an idea points to it, and never reaches the network. It brings no
libraries.

## What is where

Read `manifest.json` first: what the plugin is, what it adds to Tisty and each
permission it asks for, with its reason.

```text
manifest.json     what it is, what it adds and what it asks for
CHANGELOG.md      what changes in each version, for whoever uses it
locales/          what Tisty says of it without opening it, by language
src/
  index.ts        behind the window: gives the quick capture to its handler
  handlers/       behind the window: one file for each thing Tisty asks
  sheet.ts        the wall: joins what is read with what is drawn and what the person can do
  sheet.css       how the wall looks, over what sdk/look.css gives
  ui/             the wall: draws what it is given, and never calls Tisty
  api/            the calls to Tisty, by name; keeper.ts keeps each change until it is written
  core/           its own rules, with no screen and no Tisty: ideas, marks and their order
  words/          what its pages say, by language
tests/            unit, integration and e2e
sdk/              how it talks to Tisty and looks like it: do not edit it
package/          what the build leaves, out of git
```

Tisty keeps the same `tests/sheet.md` and `tests/sheet.json` for its own tests, so that
both read a sheet alike: a change in one is due in the other.

## How it acts

1. You write on a note. `src/ui/sticky.ts` tells `src/sheet.ts`, which makes a
   change and gives it to `src/api/unsaved.ts`.
2. The keeper leaves the words with Tisty at once, and writes them when you
   pause. If someone else wrote first, it reads the sheet again and makes your
   change on the newest words.
3. `src/ui/wall.ts` draws what there is now. `src/ui/hanging.ts` keeps each note
   as it was and changes only what differs, so the cursor stays where you are
   writing.

The page is always in one of four states: reading, with no ideas, with ideas, or
saying why it could not. What was already read stays on the wall when reading it
again fails.

A sheet past what Tisty gives in one answer is read part by part. The wall shows
all of it and says that it can only be read there: Tisty writes a sheet over the
words it gave whole.

## Work on it

You need [Node](https://nodejs.org) 22.18 or later, and Edge or Chrome. You do not need
Tisty's code.

```sh
npm ci
npm run build    # leaves the plugin in package/, which is not kept in git
npm run check    # everything a plugin has to pass, with its tests
```

Tisty does not install this one from its folder: its id is kept for the one Tisty signs.
To see it in the app, take a clone of [Tisty](https://github.com/rgment-dev/Tisty) and zip what
`package/` holds, with `manifest.json` at the root, as
`app/src-tauri/officials-published/ideas-<version>.zip` there. Write that version and the sha256 of
the file for `ideas` in `app/src-tauri/officials.json`, and build it. Commit neither of the two.

What comes from Tisty is `sdk/`, and nobody edits it here. `npm run update` brings the
last one Tisty published, with its types, its rules and the languages it speaks: run
`npm run check` after it, which says what this plugin still lacks.

The rules for whoever changes it, people and coding agents alike, are in
[AGENTS.md](AGENTS.md).

## Make a new version

A version is published once: to change anything, make another.

1. **Raise the number,** in a branch, with what changes. The first line writes it in
   `package.json` and its lock; write the same one in `version`, in `manifest.json`, and
   say what changes in `CHANGELOG.md`, under `## 1.2.3`: each new permission, each new
   site it talks to and all that it does in another way.

   ```sh
   npm version 1.2.3 --no-git-tag-version
   npm run check
   ```

2. **Bring it to `main`** with a pull request, and wait for *Check* to end well on `main`
   itself. It runs the tests, and nobody runs them again after it.
3. **Tag that same commit,** once every check it has is green:

   ```sh
   git switch main
   git pull
   git tag v1.2.3
   git push origin v1.2.3
   ```

4. **Propose it in Tisty,** with a pull request that changes two files of
   `community-plugins/rgment-dev/ideas/`: `manifest.json`, byte for byte the one of
   that tag, and `source.json`, with the commit, the number of this repository and the
   number of its account. These say the three, in that order:

   ```sh
   git rev-parse "v1.2.3^{commit}"
   gh api repos/rgment-dev/tisty-plugin-ideas --jq '.id, .owner.id'
   ```

   [Its guide](https://github.com/rgment-dev/Tisty/blob/main/community-plugins/README.md)
   says how to write that pull request, with images or a video of the plugin. Nothing is
   skipped for being Tisty's own: a first version waits for the label `plugin: run`, and
   every one passes the same checks.
5. **Approve the signature** in
   [tisty-plugins](https://github.com/rgment-dev/tisty-plugins/actions), once it has
   built and checked it. It makes the only `.zip` there is.
6. **Take it into the installer** of the next Tisty: `app/src-tauri/officials.json` names
   the version it carries, with the SHA-256 of that `.zip`.

## License

[MIT with the AI Reciprocity Terms 1.0](LICENSE). `sdk/` is the template's, and
stays under MIT alone.

Some of its styles and pieces began in Tisty's own window, which is
AGPL-3.0-only; its author gives these copies under this license. The icons are
Lucide's, under the ISC License: [icons-notice.txt](icons-notice.txt).

The French words began in the translation of Tisty by
[sebasconvert-tech](https://github.com/sebasconvert-tech).

AI reciprocity (training, research, and study): see [ART.md](ART.md).
