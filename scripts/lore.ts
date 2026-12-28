// Turns the Markdown lore in lore/<campaign>/ into an SQL upsert file and,
// optionally, runs it against a database.
//
//   pnpm lore:build         write supabase/seed/generated/<campaign>.sql
//   pnpm lore:push          build, then run it on the hosted Supabase project
//   pnpm lore:push:local    build, then run it on the local database
//
// The format of the lore files is described in lore/README.md.
//
// Run by Node directly (type stripping), so imports are relative and carry
// their .ts extension.

import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'
import { z } from 'zod'
import { docToText, isPageType, type DocNode, type PageType } from '../src/features/wiki/doc.ts'
import { markdownToDoc, splitSecret, wikiLinkTargets } from '../src/features/wiki/markdown.ts'
import { slugify } from '../src/lib/slug.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const LORE_DIR = join(ROOT, 'lore')
const OUT_DIR = join(ROOT, 'supabase', 'seed', 'generated')

// --- Input schemas -------------------------------------------------------------

const campaignSchema = z.object({
  name: z.string().min(1),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  ruleset: z.enum(['2014', '2024']).default('2024'),
})

const frontmatterSchema = z
  .object({
    title: z.string().min(1).optional(),
    type: z.string().optional(),
    summary: z.string().max(300).default(''),
    visibility: z.enum(['players', 'dm_only']).default('players'),
    details: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
    height_cm: z.number().int().min(1).max(10000).optional(),
  })
  .strict()

const ability = z.number().int().min(1).max(30)
const sheetSchema = z
  .object({
    name: z.string().min(1),
    /** Name of the character's lore page (file name without .md). */
    wikiPage: z.string().optional(),
    ruleset: z.enum(['2014', '2024']).optional(),
    species: z.string().default(''),
    background: z.string().default(''),
    speed: z.number().int().default(30),
    abilityScores: z.object({ str: ability, dex: ability, con: ability, int: ability, wis: ability, cha: ability }),
    classes: z.array(z.object({ class: z.string(), level: z.number().int().min(1).max(20), subclass: z.string().default('') })),
    skills: z.array(z.string()).default([]),
    expertise: z.array(z.string()).default([]),
    extraSaves: z.array(z.enum(['str', 'dex', 'con', 'int', 'wis', 'cha'])).default([]),
    otherProficiencies: z.string().default(''),
    resources: z
      .array(
        z.object({
          key: z.string().regex(/^[a-z0-9_]+$/),
          label: z.string(),
          max: z.number().int().nullable(),
          recharge: z.enum(['short', 'long', 'dawn', 'manual']),
        }),
      )
      .default([]),
    overrides: z
      .array(z.object({ target: z.string(), op: z.enum(['add', 'set']).default('add'), value: z.number(), label: z.string().default('') }))
      .default([]),
    items: z
      .array(
        z
          .object({
            name: z.string(),
            weight: z.number().default(0),
            quantity: z.number().int().default(1),
            equipped: z.boolean().default(false),
            attuned: z.boolean().default(false),
            notes: z.string().default(''),
            armor: z.object({ base: z.number().int(), dex: z.enum(['full', 'max2', 'none']) }).optional(),
            shield: z.object({ bonus: z.number().int() }).optional(),
            weapon: z
              .object({
                damage: z.string(),
                damageType: z.string().default(''),
                ability: z.enum(['str', 'dex', 'finesse']).default('str'),
                proficient: z.boolean().default(true),
                bonus: z.number().int().default(0),
                properties: z.string().default(''),
              })
              .optional(),
          })
          .strict(),
      )
      .default([]),
    spells: z
      .array(
        z
          .object({
            name: z.string().min(1),
            /** 0 = cantrip. */
            level: z.number().int().min(0).max(9),
            /** Class the spell is cast with; defaults to the first class. */
            class: z.string().optional(),
            school: z.string().default(''),
            castingTime: z.string().default(''),
            range: z.string().default(''),
            components: z.string().default(''),
            duration: z.string().default(''),
            concentration: z.boolean().default(false),
            ritual: z.boolean().default(false),
            description: z.string().default(''),
            alwaysPrepared: z.boolean().default(false),
            /** Whether the spell starts out prepared. Later pushes keep what the player chose. */
            prepared: z.boolean().default(false),
          })
          .strict(),
      )
      .default([]),
    features: z.array(z.object({ name: z.string(), text: z.string().default('') })).default([]),
    notes: z.string().default(''),
    /** Play state, applied only when the sheet is first created. */
    start: z
      .object({
        hp: z.number().int().default(0),
        currency: z
          .object({ cp: z.number().int().default(0), sp: z.number().int().default(0), ep: z.number().int().default(0), gp: z.number().int().default(0), pp: z.number().int().default(0) })
          .default({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }),
      })
      .default({ hp: 0, currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 } }),
  })
  .strict()

type Sheet = z.infer<typeof sheetSchema>

// Folder name -> page type, so a file's place in the tree is enough.
const FOLDER_TYPES: Record<string, PageType> = {
  locations: 'location',
  npcs: 'npc',
  characters: 'character',
  factions: 'faction',
  items: 'item',
  lore: 'lore',
  sessions: 'session',
  other: 'other',
}

// --- Reading -------------------------------------------------------------------

type Page = {
  file: string
  /** Obsidian note name: the file name without .md. Links point at this. */
  note: string
  title: string
  slug: string
  type: PageType
  summary: string
  visibility: 'players' | 'dm_only'
  details: { label: string; value: string }[]
  heightCm: number | null
  bodyMarkdown: string
  secretMarkdown: string | null
}

class LoreError extends Error {}

function fail(file: string, message: string): never {
  throw new LoreError(`${relative(ROOT, file)}: ${message}`)
}

function walk(dir: string, extension: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      // Skip Obsidian's own folder and anything hidden.
      if (entry.name.startsWith('.')) return []
      const path = join(dir, entry.name)
      if (entry.isDirectory()) return walk(path, extension)
      return extname(entry.name).toLowerCase() === extension ? [path] : []
    })
    .sort()
}

function readPage(file: string, campaignDir: string): Page {
  const source = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(source)
  let raw: unknown = {}
  if (match) {
    try {
      raw = parseYaml(match[1]!) ?? {}
    } catch (error) {
      fail(file, `the front matter is not valid YAML: ${(error as Error).message}`)
    }
  }
  const parsed = frontmatterSchema.safeParse(raw)
  if (!parsed.success) fail(file, `front matter: ${z.prettifyError(parsed.error)}`)
  const front = parsed.data

  const folder = relative(campaignDir, file).split(/[\\/]/)[0]!.toLowerCase()
  const type = front.type ?? FOLDER_TYPES[folder] ?? 'other'
  if (!isPageType(type)) fail(file, `unknown type "${type}"`)

  const note = basename(file, extname(file))
  const title = front.title ?? note
  const { body, secret } = splitSecret(match ? source.slice(match[0].length) : source)

  return {
    file,
    note,
    title,
    slug: slugify(title, 80),
    type,
    summary: front.summary,
    visibility: front.visibility,
    details: Object.entries(front.details).map(([label, value]) => ({ label, value: String(value) })),
    heightCm: front.height_cm ?? null,
    bodyMarkdown: body,
    secretMarkdown: secret,
  }
}

// --- SQL -------------------------------------------------------------------------

/** An SQL string literal. Safe because standard_conforming_strings is on in Postgres. */
function str(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

function jsonb(value: unknown): string {
  return `${str(JSON.stringify(value))}::jsonb`
}

function pageSql(page: Page, doc: DocNode, secret: DocNode | null): string {
  const lines = [
    `  -- ${relative(LORE_DIR, page.file).replace(/\\/g, '/')}`,
    `  insert into public.wiki_pages as page`,
    `    (campaign_id, slug, title, type, summary, visibility, attributes, body, body_text, created_by)`,
    `  values (c, ${str(page.slug)}, ${str(page.title)}, ${str(page.type)}, ${str(page.summary)}, ${str(page.visibility)},`,
    `    ${jsonb(page.details)},`,
    `    ${jsonb(doc)},`,
    `    ${str(docToText(doc))}, v_owner)`,
    `  on conflict (campaign_id, slug) do update`,
    `    set title = excluded.title, type = excluded.type, summary = excluded.summary,`,
    `        visibility = excluded.visibility, attributes = excluded.attributes,`,
    `        body = excluded.body, body_text = excluded.body_text`,
    `    where (page.title, page.type, page.summary, page.visibility, page.attributes, page.body)`,
    `      is distinct from`,
    `          (excluded.title, excluded.type, excluded.summary, excluded.visibility, excluded.attributes, excluded.body);`,
    `  select id into v_page from public.wiki_pages where campaign_id = c and slug = ${str(page.slug)};`,
  ]
  // Only when the file gives one, so a push keeps a height that was set in the app.
  if (page.heightCm !== null) {
    lines.push(
      `  update public.wiki_pages set height_cm = ${page.heightCm} where id = v_page and height_cm is distinct from ${page.heightCm};`,
    )
  }
  if (secret) {
    lines.push(
      `  insert into public.wiki_page_secrets as secret (page_id, body)`,
      `  values (v_page, ${jsonb(secret)})`,
      `  on conflict (page_id) do update set body = excluded.body where secret.body is distinct from excluded.body;`,
    )
  } else {
    lines.push(`  delete from public.wiki_page_secrets where page_id = v_page;`)
  }
  return lines.join('\n')
}

function sheetSql(sheet: Sheet, file: string, campaignRuleset: string, pageSlug: string | null): string {
  const name = str(sheet.name)
  const lines = [
    `  -- ${relative(LORE_DIR, file).replace(/\\/g, '/')}`,
    pageSlug
      ? `  select id into v_page from public.wiki_pages where campaign_id = c and slug = ${str(pageSlug)};`
      : `  v_page := null;`,
    `  select id into v_char from public.characters where campaign_id = c and name = ${name};`,
    `  if v_char is null then`,
    `    -- Play state is set once, here, and never touched again by this file.`,
    `    insert into public.characters (campaign_id, owner_id, name, hp_current, currency)`,
    `    values (c, v_owner, ${name}, ${sheet.start.hp}, ${jsonb(sheet.start.currency)})`,
    `    returning id into v_char;`,
    `  end if;`,
    `  update public.characters`,
    `  set wiki_page_id = v_page, ruleset = ${str(sheet.ruleset ?? campaignRuleset)}, species = ${str(sheet.species)},`,
    `      background = ${str(sheet.background)}, speed = ${sheet.speed},`,
    `      ability_scores = ${jsonb(sheet.abilityScores)},`,
    `      notes = ${jsonb({ features: sheet.features, text: sheet.notes })}`,
    `  where id = v_char;`,
    `  delete from public.character_classes where character_id = v_char;`,
  ]
  sheet.classes.forEach((c, index) => {
    lines.push(
      `  insert into public.character_classes (character_id, class_slug, level, subclass, sort_order)`,
      `  values (v_char, ${str(slugify(c.class, 40))}, ${c.level}, ${str(c.subclass)}, ${index});`,
    )
  })
  lines.push(`  delete from public.character_choices where character_id = v_char and source = 'manual';`)
  const choices: [string, unknown][] = [
    ['skills', sheet.skills],
    ['expertise', sheet.expertise],
    ['save_proficiencies', sheet.extraSaves],
    ['other_proficiencies', sheet.otherProficiencies],
  ]
  for (const [key, value] of choices) {
    lines.push(
      `  insert into public.character_choices (character_id, source, choice_key, value) values (v_char, 'manual', ${str(key)}, ${jsonb(value)});`,
    )
  }
  // Resources keep their "used" count across runs; removed ones are dropped
  // (spell slot rows are created by the app and left alone).
  const keys = sheet.resources.map((r) => str(r.key))
  lines.push(
    `  delete from public.character_resources where character_id = v_char and key !~ '^(spell_slot_[0-9]|pact_slot)$'` +
      (keys.length > 0 ? ` and key not in (${keys.join(', ')});` : ';'),
  )
  sheet.resources.forEach((r, index) => {
    lines.push(
      `  insert into public.character_resources as r (character_id, key, label, max, recharge, sort_order)`,
      `  values (v_char, ${str(r.key)}, ${str(r.label)}, ${r.max ?? 'null'}, ${str(r.recharge)}, ${index})`,
      `  on conflict (character_id, key) do update`,
      `    set label = excluded.label, max = excluded.max, recharge = excluded.recharge, sort_order = excluded.sort_order;`,
    )
  })
  lines.push(`  delete from public.character_overrides where character_id = v_char;`)
  for (const o of sheet.overrides) {
    lines.push(
      `  insert into public.character_overrides (character_id, target, op, value, label) values (v_char, ${str(o.target)}, ${str(o.op)}, ${o.value}, ${str(o.label)});`,
    )
  }
  // Spells are matched on name so the player's "prepared" ticks survive a push.
  const spellNames = sheet.spells.map((spell) => str(spell.name))
  lines.push(
    `  delete from public.character_spells where character_id = v_char` +
      (spellNames.length > 0 ? ` and (custom->>'name') not in (${spellNames.join(', ')});` : ';'),
  )
  sheet.spells.forEach((spell, index) => {
    const { class: spellClass, prepared, alwaysPrepared, ...custom } = spell
    const classSlug = slugify(spellClass ?? sheet.classes[0]?.class ?? '', 40)
    lines.push(
      `  update public.character_spells`,
      `  set custom = ${jsonb(custom)}, class_slug = ${str(classSlug)}, always_prepared = ${alwaysPrepared}, sort_order = ${index}`,
      `  where character_id = v_char and custom->>'name' = ${str(spell.name)};`,
      `  if not found then`,
      `    insert into public.character_spells (character_id, custom, class_slug, prepared, always_prepared, sort_order)`,
      `    values (v_char, ${jsonb(custom)}, ${str(classSlug)}, ${custom.level > 0 && prepared}, ${alwaysPrepared}, ${index});`,
      `  end if;`,
    )
  })
  lines.push(`  delete from public.character_items where character_id = v_char;`)
  sheet.items.forEach((item, index) => {
    const { quantity, equipped, attuned, notes, ...custom } = item
    lines.push(
      `  insert into public.character_items (character_id, custom, quantity, equipped, attuned, notes, sort_order)`,
      `  values (v_char, ${jsonb(custom)}, ${quantity}, ${equipped}, ${attuned}, ${str(notes)}, ${index});`,
    )
  })
  return lines.join('\n')
}

// --- Build -----------------------------------------------------------------------

function buildCampaign(dir: string): { slug: string; file: string; pages: number; sheets: number; warnings: string[] } {
  const campaignFile = join(dir, 'campaign.json')
  let campaignRaw: unknown
  try {
    campaignRaw = JSON.parse(readFileSync(campaignFile, 'utf8'))
  } catch (error) {
    fail(campaignFile, `cannot be read as JSON: ${(error as Error).message}`)
  }
  const campaignParsed = campaignSchema.safeParse(campaignRaw)
  if (!campaignParsed.success) fail(campaignFile, z.prettifyError(campaignParsed.error))
  const campaign = campaignParsed.data

  const pages = walk(dir, '.md').map((file) => readPage(file, dir))
  const warnings: string[] = []

  // Obsidian resolves a link by note name, so names must be unique in the vault.
  const byNote = new Map<string, Page>()
  const bySlug = new Map<string, Page>()
  for (const page of pages) {
    const key = page.note.toLowerCase()
    if (byNote.has(key)) fail(page.file, `two notes are both called "${page.note}" (also ${relative(ROOT, byNote.get(key)!.file)})`)
    byNote.set(key, page)
    if (bySlug.has(page.slug)) fail(page.file, `title "${page.title}" clashes with ${relative(ROOT, bySlug.get(page.slug)!.file)}`)
    bySlug.set(page.slug, page)
  }

  const resolverFor = (page: Page) => (target: string) => {
    const found = byNote.get(target.toLowerCase())
    if (found) return found.slug
    // Obsidian allows links to notes that do not exist yet, and so does the wiki.
    warnings.push(`${relative(ROOT, page.file)}: [[${target}]] has no file yet`)
    return slugify(target, 80)
  }

  const statements: string[] = []
  for (const page of pages) {
    const resolve = resolverFor(page)
    // A public page that links to a DM-only page would show players a dead link.
    if (page.visibility === 'players') {
      for (const target of wikiLinkTargets(page.bodyMarkdown)) {
        const linked = byNote.get(target.toLowerCase())
        if (linked?.visibility === 'dm_only') {
          warnings.push(`${relative(ROOT, page.file)}: public text links to the DM-only page [[${target}]]`)
        }
      }
    }
    const doc = markdownToDoc(page.bodyMarkdown, resolve)
    const secret = page.secretMarkdown ? markdownToDoc(page.secretMarkdown, resolve) : null
    statements.push(pageSql(page, doc, secret))
  }

  const sheetFiles = walk(dir, '.json').filter((file) => basename(file) !== 'campaign.json')
  for (const file of sheetFiles) {
    let raw: unknown
    try {
      raw = JSON.parse(readFileSync(file, 'utf8'))
    } catch (error) {
      fail(file, `cannot be read as JSON: ${(error as Error).message}`)
    }
    const parsed = sheetSchema.safeParse(raw)
    if (!parsed.success) fail(file, z.prettifyError(parsed.error))
    const sheet = parsed.data
    let pageSlug: string | null = null
    if (sheet.wikiPage) {
      const page = byNote.get(sheet.wikiPage.toLowerCase())
      if (!page) fail(file, `wikiPage "${sheet.wikiPage}" matches no lore file`)
      pageSlug = page.slug
    }
    statements.push(sheetSql(sheet, file, campaign.ruleset, pageSlug))
  }

  const sql = [
    `-- GENERATED by scripts/lore.ts from lore/${basename(dir)}/. Do not edit: change the`,
    `-- Markdown and run "pnpm lore:build" (or "pnpm lore:push").`,
    `--`,
    `-- An upsert: the campaign is matched on its slug, pages on (campaign, slug) and`,
    `-- character sheets on (campaign, name). Listed pages are overwritten with what`,
    `-- the files say; pages that are not listed are never touched or deleted. For`,
    `-- sheets the build is rewritten but play state (hit points, spent resources,`,
    `-- conditions, coins) is left alone. Unchanged pages are skipped.`,
    `-- On first run the earliest registered user becomes the owner and DM.`,
    ``,
    `do $lore_seed$`,
    `declare`,
    `  v_owner uuid;`,
    `  c uuid;`,
    `  v_page uuid;`,
    `  v_char uuid;`,
    `begin`,
    `  select id into v_owner from public.profiles order by created_at limit 1;`,
    `  if v_owner is null then`,
    `    raise exception 'No users yet: sign in to the app once, then run this again.';`,
    `  end if;`,
    ``,
    `  insert into public.campaigns as campaign (name, slug, ruleset, owner_id)`,
    `  values (${str(campaign.name)}, ${str(campaign.slug)}, ${str(campaign.ruleset)}, v_owner)`,
    `  on conflict (slug) do update`,
    `    set name = excluded.name, ruleset = excluded.ruleset`,
    `    where (campaign.name, campaign.ruleset) is distinct from (excluded.name, excluded.ruleset);`,
    `  select id, owner_id into c, v_owner from public.campaigns where slug = ${str(campaign.slug)};`,
    ``,
    statements.join('\n\n'),
    `end;`,
    `$lore_seed$;`,
    ``,
  ].join('\n')

  if (sql.split('$lore_seed$').length !== 3) fail(dir, 'the text "$lore_seed$" may not appear in lore files')

  mkdirSync(OUT_DIR, { recursive: true })
  const file = join(OUT_DIR, `${campaign.slug}.sql`)
  writeFileSync(file, sql, 'utf8')
  return { slug: campaign.slug, file, pages: pages.length, sheets: sheetFiles.length, warnings }
}

function campaignDirs(): string[] {
  return readdirSync(LORE_DIR)
    .map((name) => join(LORE_DIR, name))
    .filter((path) => statSync(path).isDirectory() && !basename(path).startsWith('.'))
    .sort()
}

function main() {
  const [command = 'build', ...flags] = process.argv.slice(2)
  if (command !== 'build' && command !== 'push') {
    console.error('Usage: node scripts/lore.ts build | push [--local]')
    process.exit(2)
  }
  const local = flags.includes('--local')

  const built = campaignDirs().map(buildCampaign)
  if (built.length === 0) throw new LoreError('No campaign folders found in lore/.')
  for (const result of built) {
    for (const warning of result.warnings) console.warn(`warning: ${warning}`)
    console.log(`${result.slug}: ${result.pages} pages, ${result.sheets} sheets -> ${relative(ROOT, result.file).replace(/\\/g, '/')}`)
  }

  if (command === 'push') {
    for (const result of built) {
      console.log(`Pushing ${result.slug} to the ${local ? 'local' : 'hosted'} database…`)
      const args = ['db', 'query', ...(local ? [] : ['--remote', '--yes']), '--file', `"${result.file}"`]
      // Output is discarded on success: the CLI echoes nothing useful for a DO block.
      // One command string: the supabase binary is a .cmd shim on Windows, which needs a shell.
      const run = spawnSync(`supabase ${args.join(' ')}`, { cwd: ROOT, shell: true, encoding: 'utf8' })
      if (run.status !== 0) {
        console.error(run.stdout)
        console.error(run.stderr)
        throw new LoreError(`Pushing ${result.slug} failed.`)
      }
      console.log(`Pushed ${result.slug}.`)
    }
  }
}

try {
  main()
} catch (error) {
  if (error instanceof LoreError) {
    console.error(`error: ${error.message}`)
    process.exit(1)
  }
  throw error
}
