# Lore

Campaign lore lives here as Markdown, one file per wiki page. Each folder under `lore/` is one campaign and can be opened as an Obsidian vault.

## Commands

| Command | What it does |
|---|---|
| `pnpm lore:build` | Checks the files and writes `supabase/seed/generated/<campaign>.sql`. |
| `pnpm lore:push` | Builds, then runs the SQL on the hosted Supabase project. |
| `pnpm lore:push:local` | Builds, then runs the SQL on the local database. |

The push is an upsert, so run it as often as you like:

- A page is matched on its title. Renaming a file (or changing `title`) creates a new page and leaves the old one in the wiki; delete that one in the app.
- For pages that have a file, the file wins: a push overwrites edits made in the app.
- Pages without a file are never touched or deleted, so pages written in the app are safe.
- Unchanged pages are skipped.

## Layout

```
lore/<campaign>/
  campaign.json          name, slug, ruleset
  Locations/             folder name sets the page type
  NPCs/
  Characters/            may also hold <name>.json character sheets
  Factions/
  Items/
  Lore/
  Sessions/
```

Folder names map to page types (`Locations`, `NPCs`, `Characters`, `Factions`, `Items`, `Lore`, `Sessions`, `Other`). A file anywhere else is type `other` unless its front matter says otherwise.

## A page

```markdown
---
summary: "One line, shown in lists."
visibility: dm_only          # leave out for pages players may read
details:                     # the side box on the page
  Role: Innkeeper
  Found at: The Gilded Eel
height_cm: 172               # characters and NPCs; sets the printed size of the miniature
---

Text the players can read. Link other pages the Obsidian way: [[Mara Voss]],
or with different link text: [[The Tide Wardens|the Wardens]].

## A heading

- A list item

# DM secrets

Everything under this heading is stored separately and never sent to players.
```

- The page title is the file name. Set `title:` in the front matter when the title has characters a file name cannot hold, such as a colon. Links always use the file name.
- Leaving `height_cm` out keeps whatever height was set in the app.
- A link to a file that does not exist yet is allowed (the build warns); the wiki shows it as a page waiting to be written.
- Supported Markdown: paragraphs, `##` and `###` headings, bulleted and numbered lists, `>` quotes, `**bold**`, `*italic*`.
- The build warns when a public page links to a DM-only page, because players would see a dead link with the hidden page's name.

## A character sheet

`Characters/<name>.json` next to the character's page defines the sheet: scores, classes, proficiencies, resources, items, spells, overrides and features. See `lanterns-over-harrowmere/Characters/Bryn Alder.json` (a fighter) and `Tobias Wren.json` (a wizard with spells).

A push rewrites the build but leaves play state alone: hit points, spent resources and spell slots, conditions, coins, and which spells the player has ticked as prepared. `start`, and a spell's `prepared`, apply only when the sheet or spell is first created. Spell slots are not listed in the file; they are calculated from the classes.
