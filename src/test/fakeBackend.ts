import { mockIPC } from '@tauri-apps/api/mocks';
import { canMove, childIds, descendantIds, movePage } from '@/features/pages/tree';
import {
  SELECT_COLORS,
  type Block,
  type BackupInfo,
  type BackupSettings,
  type BackupStatus,
  type CellValue,
  type CommandError,
  type FilterOperator,
  type Database,
  type IncomingRelation,
  type Page,
  type PageLock,
  type PageVersion,
  type TrashSettings,
  type TrashedPage,
  type Property,
  type PropertyType,
  type Row,
  type SearchHit,
  type SelectOption,
  type View,
  type ViewConfig,
  type ViewSort,
} from '@/lib/commands';
import { createFakeNotes, type NotesOptions } from '@/test/fakeNotes';

const STORAGE_KEY = 'notiva.fake.pages';
const BLOCKS_KEY = 'notiva.fake.blocks';
const DATABASES_KEY = 'notiva.fake.databases';
const TRASH_KEY = 'notiva.fake.trash';
const VERSIONS_KEY = 'notiva.fake.versions';

const DEFAULT_RETENTION_DAYS = 30;
const SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000;
const MAX_VERSIONS = 50;

const PROPERTY_TYPES: PropertyType[] = ['text', 'number', 'date', 'select', 'relation'];

type Cells = Record<string, CellValue>;

/** What databases add to the pages: their columns, their views and the values of their rows. */
type DatabaseState = {
  properties: Property[];
  views: View[];
  /** Cell values by row id, then by property id. Empty cells are left out. */
  cells: Record<string, Cells>;
  /** The built-in Notes database, once it has been opened. */
  notes?: { databaseId: string; createdId: string };
};

/** What moving a page to the trash took out of the live data. */
type TrashEntry = {
  /** The page and everything below it, the page first. */
  pages: Page[];
  blocks: Record<string, Block[]>;
  properties: Property[];
  views: View[];
  cells: Record<string, Cells>;
  /** Relation cells of other rows that held a trashed row. */
  incoming: { rowId: string; propertyId: string; ids: string[] }[];
  /** The versions of the trashed pages, by page id. */
  versions: Record<string, StoredVersion[]>;
  deletedAt: string;
};

type StoredVersion = PageVersion & { blocks: Block[] };

type TrashState = { entries: TrashEntry[]; retentionDays: number | null };

type Options = {
  /** Keep the data in localStorage so that it survives a reload. */
  persist?: boolean;
  pages?: Page[];
  /** Documents by page id. */
  blocks?: Record<string, Block[]>;
  properties?: Property[];
  views?: View[];
  /** Cell values by row id, then by property id. */
  cells?: Record<string, Cells>;
  /** The notes folder: the chosen folder and its files by relative path. */
  notes?: NotesOptions;
};

function byPosition(a: { position: number }, b: { position: number }) {
  return a.position - b.position;
}

/** The position that puts something after everything in `items`. */
function positionAfter(items: readonly { position: number }[]): number {
  return items.reduce((last, item) => Math.max(last, item.position + 1), 0);
}

/** Pages stored before newer fields existed get their safe defaults. */
function withPageFields(page: Page): Page {
  return {
    ...page,
    kind: page.kind ?? 'page',
    databaseId: page.databaseId ?? null,
    isFavorite: page.isFavorite ?? false,
    icon: page.icon ?? null,
    banner: page.banner ?? null,
    bannerPosition: page.bannerPosition ?? 50,
    lock: page.lock ?? ('none' as const),
    updatedAt: page.updatedAt ?? '2026-01-01T00:00:00Z',
  };
}

/** Whether a value is a day of the calendar written as `yyyy-MM-dd`. */
function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** The number a text stands for, or `null` when it is not one. */
function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(trimmed)) return null;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : null;
}

function isEmpty(value: CellValue | undefined): value is null | undefined {
  return value === null || value === undefined || (Array.isArray(value) && value.length === 0);
}

/** The cells of a row with one of them set, or removed when the value is empty. */
function withCell(cells: Cells | undefined, propertyId: string, value: CellValue): Cells {
  const next = { ...cells };
  if (isEmpty(value)) delete next[propertyId];
  else next[propertyId] = value;
  return next;
}

/** A view without any mention of a property that is gone. */
function withoutProperty(config: ViewConfig, propertyId: string): ViewConfig {
  const kept = {
    filters: config.filters.filter((filter) => filter.propertyId !== propertyId),
    sorts: config.sorts.filter((sort) => sort.propertyId !== propertyId),
    properties: config.properties.filter((property) => property.propertyId !== propertyId),
  };

  switch (config.type) {
    case 'table':
      return {
        ...config,
        ...kept,
        groupBy: config.groupBy?.propertyId === propertyId ? null : config.groupBy,
      };
    case 'kanban':
      return config.groupPropertyId === propertyId
        ? { ...config, ...kept, groupPropertyId: null, hiddenGroups: [] }
        : { ...config, ...kept };
    case 'calendar':
      return {
        ...config,
        ...kept,
        datePropertyId: config.datePropertyId === propertyId ? null : config.datePropertyId,
      };
  }
}

const FILTER_OPERATORS: readonly FilterOperator[] = [
  'equals',
  'notEquals',
  'contains',
  'notContains',
  'greaterThan',
  'lessThan',
  'before',
  'after',
  'isEmpty',
  'isNotEmpty',
];

/** The keys a configuration of each type has, besides `version`, `type` and the shared lists. */
const VIEW_TYPE_KEYS: Record<ViewConfig['type'], readonly string[]> = {
  table: ['groupBy'],
  kanban: ['groupPropertyId', 'hiddenGroups'],
  calendar: ['datePropertyId'],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Refuses an object that lacks one of `keys` or has any other key. */
function requireKeys(value: unknown, keys: readonly string[], what: string) {
  if (!isRecord(value)) fail('invalid', `${what} is not an object`);
  const present = Object.keys(value);
  const missing = keys.find((key) => !present.includes(key));
  if (missing !== undefined) fail('invalid', `${what} has no ${missing}`);
  const unknown = present.find((key) => !keys.includes(key));
  if (unknown !== undefined) fail('invalid', `${what} has an unknown key ${unknown}`);
  return value;
}

function requireList<T>(value: unknown, what: string, read: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) fail('invalid', `${what} is not a list`);
  return value.map(read);
}

function requireString(value: unknown, what: string): string {
  return typeof value === 'string' ? value : fail('invalid', `${what} is not a string`);
}

function requireStringOrNull(value: unknown, what: string): string | null {
  return value === null ? null : requireString(value, what);
}

/**
 * Reads a view configuration as strictly as the real backend's serde types:
 * every key present, no other key, every value of its type. The value goes
 * through JSON first, because that is what the real backend receives.
 */
function parseViewConfig(value: unknown): ViewConfig {
  const json: unknown = value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  if (!isRecord(json)) fail('invalid', 'the view configuration is not an object');
  const type = json.type;
  if (type !== 'table' && type !== 'kanban' && type !== 'calendar') {
    fail('invalid', `${String(type)} is not a view type`);
  }
  const config = requireKeys(
    json,
    ['version', 'type', 'filters', 'sorts', 'properties', ...VIEW_TYPE_KEYS[type]],
    'the view configuration',
  );
  if (config.version !== 1) fail('invalid', `unknown view configuration version`);

  const base = {
    version: 1 as const,
    filters: requireList(config.filters, 'filters', (item) => {
      const filter = requireKeys(item, ['propertyId', 'operator', 'value'], 'a filter');
      if (!FILTER_OPERATORS.includes(filter.operator as FilterOperator)) {
        fail('invalid', `${String(filter.operator)} is not a filter operator`);
      }
      const filterValue = filter.value;
      if (
        filterValue !== null &&
        typeof filterValue !== 'string' &&
        typeof filterValue !== 'number'
      ) {
        fail('invalid', 'a filter value is a string, a number or null');
      }
      return {
        propertyId: requireString(filter.propertyId, 'propertyId'),
        operator: filter.operator as FilterOperator,
        value: filterValue,
      };
    }),
    sorts: requireList(config.sorts, 'sorts', (item) => {
      const sort = requireKeys(item, ['propertyId', 'direction'], 'a sort');
      if (sort.direction !== 'asc' && sort.direction !== 'desc') {
        fail('invalid', `${String(sort.direction)} is not a direction`);
      }
      return {
        propertyId: requireString(sort.propertyId, 'propertyId'),
        direction: sort.direction as ViewSort['direction'],
      };
    }),
    properties: requireList(config.properties, 'properties', (item) => {
      const property = requireKeys(item, ['propertyId', 'visible', 'width'], 'a property');
      if (typeof property.visible !== 'boolean') fail('invalid', 'visible is not a boolean');
      if (property.width !== null && typeof property.width !== 'number') {
        fail('invalid', 'width is not a number');
      }
      return {
        propertyId: requireString(property.propertyId, 'propertyId'),
        visible: property.visible,
        width: property.width,
      };
    }),
  };

  switch (type) {
    case 'table': {
      if (config.groupBy === null) return { ...base, type, groupBy: null };
      const groupBy = requireKeys(config.groupBy, ['propertyId', 'collapsed'], 'groupBy');
      return {
        ...base,
        type,
        groupBy: {
          propertyId: requireString(groupBy.propertyId, 'propertyId'),
          collapsed: requireList(groupBy.collapsed, 'collapsed', (id) =>
            requireString(id, 'a collapsed group'),
          ),
        },
      };
    }
    case 'kanban':
      return {
        ...base,
        type,
        groupPropertyId: requireStringOrNull(config.groupPropertyId, 'groupPropertyId'),
        hiddenGroups: requireList(config.hiddenGroups, 'hiddenGroups', (id) =>
          requireString(id, 'a hidden group'),
        ),
      };
    case 'calendar':
      return {
        ...base,
        type,
        datePropertyId: requireStringOrNull(config.datePropertyId, 'datePropertyId'),
      };
  }
}

/** Removes properties together with their values and what views say about them. */
function dropProperties(state: DatabaseState, gone: ReadonlySet<string>): DatabaseState {
  if (gone.size === 0) return state;

  return {
    ...state,
    properties: state.properties.filter((property) => !gone.has(property.id)),
    views: state.views.map((view) => ({
      ...view,
      config: [...gone].reduce(withoutProperty, view.config),
    })),
    cells: Object.fromEntries(
      Object.entries(state.cells).map(([rowId, cells]) => [
        rowId,
        Object.fromEntries(Object.entries(cells).filter(([propertyId]) => !gone.has(propertyId))),
      ]),
    ),
  };
}

/** Removes rows: their own values, and their id from every relation cell that held it. */
function dropRows(state: DatabaseState, gone: ReadonlySet<string>): DatabaseState {
  const cells: Record<string, Cells> = {};
  for (const [rowId, values] of Object.entries(state.cells)) {
    if (gone.has(rowId)) continue;
    cells[rowId] = Object.entries(values).reduce<Cells>(
      (kept, [propertyId, value]) =>
        withCell(
          kept,
          propertyId,
          Array.isArray(value) ? value.filter((id) => !gone.has(id)) : value,
        ),
      {},
    );
  }
  return { ...state, cells };
}

/** Lower case, without accents, the way the real analyzer folds text. */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

function blockTexts(document: Block[]): string[] {
  return document.flatMap((block) => {
    const inline = Array.isArray(block.content) ? (block.content as { text?: unknown }[]) : [];
    const text = inline.map((part) => (typeof part.text === 'string' ? part.text : '')).join('');
    return [text, ...blockTexts(block.children)];
  });
}

/** A small stand-in for the full-text search: every word has to start some word of the text. */
function search(pages: Page[], blocks: Record<string, Block[]>, query: string): SearchHit[] {
  const words = fold(query)
    .split(/\s+/)
    .filter((word) => word.length >= 2);
  if (words.length === 0) return [];

  const startsQueryWord = (token: string) => words.some((word) => fold(token).startsWith(word));
  const matches = (text: string) => {
    const tokens = fold(text).split(/[^\p{L}\p{N}]+/u);
    return words.every((word) => tokens.some((token) => token.startsWith(word)));
  };
  const excerptOf = (text: string) =>
    text
      .split(/([\p{L}\p{N}]+)/u)
      .filter((part) => part !== '')
      .map((part) => ({ text: part, matched: startsQueryWord(part) }));

  const hits = pages.map((page) => {
    const text = blockTexts(blocks[page.id] ?? []).find(matches);
    return {
      inTitle: matches(page.title),
      hit: { pageId: page.id, title: page.title, excerpt: text ? excerptOf(text) : null },
    };
  });

  return [
    ...hits.filter((entry) => entry.inTitle),
    ...hits.filter((entry) => !entry.inTitle && entry.hit.excerpt !== null),
  ]
    .map((entry) => entry.hit)
    .slice(0, 20);
}

/** Whether any block of a document contains a link to the page. */
function linksTo(document: Block[], pageId: string): boolean {
  const mentions = (value: unknown): boolean => {
    if (Array.isArray(value)) return value.some(mentions);
    if (typeof value !== 'object' || value === null) return false;
    const node = value as { type?: unknown; props?: { pageId?: unknown } };
    if (node.type === 'pageLink' && node.props?.pageId === pageId) return true;
    return Object.values(value).some(mentions);
  };

  return document.some((block) => mentions(block.content) || linksTo(block.children, pageId));
}

/** Recognises an image by its first bytes, like the real backend. */
function imageType(bytes: Uint8Array): string | null {
  const startsWith = (...signature: number[]) =>
    signature.every((byte, index) => bytes[index] === byte);

  if (startsWith(0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (startsWith(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (startsWith(0x47, 0x49, 0x46, 0x38)) return 'image/gif';
  if (startsWith(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45) {
    return 'image/webp';
  }
  return null;
}

/** The start of the text of a document, to tell versions apart. */
function previewOf(document: Block[]): string {
  return blockTexts(document).join(' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function fail(kind: CommandError['kind'], message: string): never {
  // Commands reject with a plain object, exactly like the real backend.
  throw { kind, message } satisfies CommandError;
}

/**
 * An in-memory implementation of the backend commands, following the same
 * rules as the repository layer. For development and tests only.
 */
export function installFakeBackend({
  persist = false,
  pages: initial = [],
  blocks: initialBlocks = {},
  properties: initialProperties = [],
  views: initialViews = [],
  cells: initialCells = {},
  notes: initialNotes,
}: Options = {}) {
  let pages: Page[] = initial;
  let blocks: Record<string, Block[]> = initialBlocks;
  let databases: DatabaseState = {
    properties: initialProperties,
    views: initialViews,
    cells: initialCells,
  };
  if (persist) {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored !== null) pages = JSON.parse(stored) as Page[];
    const storedBlocks = window.localStorage.getItem(BLOCKS_KEY);
    if (storedBlocks !== null) blocks = JSON.parse(storedBlocks) as Record<string, Block[]>;
    const storedDatabases = window.localStorage.getItem(DATABASES_KEY);
    if (storedDatabases !== null) databases = JSON.parse(storedDatabases) as DatabaseState;
  }
  let trash: TrashState = { entries: [], retentionDays: DEFAULT_RETENTION_DAYS };
  let versions: Record<string, StoredVersion[]> = {};
  if (persist) {
    const storedTrash = window.localStorage.getItem(TRASH_KEY);
    if (storedTrash !== null) trash = JSON.parse(storedTrash) as TrashState;
    const storedVersions = window.localStorage.getItem(VERSIONS_KEY);
    if (storedVersions !== null) {
      versions = JSON.parse(storedVersions) as Record<string, StoredVersion[]>;
    }
  }
  pages = pages.map(withPageFields);
  const notes = createFakeNotes(initialNotes);

  const save = (next: Page[]) => {
    pages = next;
    if (persist) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pages));
  };

  const saveBlocks = (next: Record<string, Block[]>) => {
    blocks = next;
    if (persist) window.localStorage.setItem(BLOCKS_KEY, JSON.stringify(blocks));
  };

  const saveDatabases = (next: DatabaseState) => {
    databases = next;
    if (persist) window.localStorage.setItem(DATABASES_KEY, JSON.stringify(databases));
  };

  // Backups are only kept in memory; the real ones are covered by the backend tests.
  let backupSettings: BackupSettings = { interval: 'manual', keepLast: 7, folder: null };
  let backupStatus: BackupStatus = { running: false, lastSuccessAt: null, lastError: null };
  type FakeBackup = BackupInfo & { passphrase: string | null };
  const backups: FakeBackup[] = [];
  const publicBackup = (backup: FakeBackup): BackupInfo => ({
    name: backup.name,
    path: backup.path,
    sizeBytes: backup.sizeBytes,
    createdAt: backup.createdAt,
    encrypted: backup.encrypted,
    kind: backup.kind,
  });
  const openBackup = (path: unknown, passphrase: unknown) => {
    const backup = backups.find((entry) => entry.path === path);
    if (!backup) fail('not_found', 'the backup file was not found');
    if (backup.passphrase !== null) {
      if (!passphrase)
        fail('passphrase_required', 'this backup is encrypted; enter its passphrase');
      if (passphrase !== backup.passphrase) fail('wrong_passphrase', 'the passphrase is wrong');
    }
    return backup;
  };

  const saveTrash = (next: TrashState) => {
    trash = next;
    if (persist) window.localStorage.setItem(TRASH_KEY, JSON.stringify(trash));
  };

  const saveVersions = (next: Record<string, StoredVersion[]>) => {
    versions = next;
    if (persist) window.localStorage.setItem(VERSIONS_KEY, JSON.stringify(versions));
  };

  /** Keeps the blocks that are about to be overwritten, at most once per interval. */
  const snapshot = (pageId: string, force: boolean) => {
    const current = blocks[pageId] ?? [];
    if (current.length === 0) return;
    const kept = versions[pageId] ?? [];
    const newest = kept[0];
    if (newest && JSON.stringify(newest.blocks) === JSON.stringify(current)) return;
    if (!force && newest && Date.now() - Date.parse(newest.createdAt) < SNAPSHOT_INTERVAL_MS) {
      return;
    }
    const countBlocks = (list: Block[]): number =>
      list.reduce((sum, block) => sum + 1 + countBlocks(block.children), 0);
    const version: StoredVersion = {
      id: crypto.randomUUID(),
      title: pages.find((page) => page.id === pageId)?.title ?? '',
      blockCount: countBlocks(current),
      preview: previewOf(current),
      createdAt: new Date().toISOString(),
      blocks: structuredClone(current),
    };
    saveVersions({ ...versions, [pageId]: [version, ...kept].slice(0, MAX_VERSIONS) });
  };

  const requireVersion = (pageId: string, versionId: string) =>
    (versions[pageId] ?? []).find((version) => version.id === versionId) ??
    fail('not_found', `version ${versionId} was not found`);

  const requireEntry = (id: string) =>
    trash.entries.find((entry) => entry.pages[0].id === id) ??
    fail('not_found', `trashed page ${id} was not found`);

  /** Pages that stayed longer than the retention are gone for good. */
  const purgeExpired = () => {
    if (trash.retentionDays === null) return;
    const limit = Date.now() - trash.retentionDays * 24 * 60 * 60 * 1000;
    const kept = trash.entries.filter((entry) => Date.parse(entry.deletedAt) >= limit);
    if (kept.length !== trash.entries.length) saveTrash({ ...trash, entries: kept });
  };

  const require = (id: string) => {
    const page = pages.find((candidate) => candidate.id === id);
    return page ?? fail('not_found', `page ${id} was not found`);
  };

  const requireDatabase = (id: string) => {
    const page = pages.find((candidate) => candidate.id === id);
    return page?.kind === 'database' ? page : fail('not_found', `database ${id} was not found`);
  };

  const requireRow = (id: string) => {
    const page = require(id);
    return page.databaseId === null ? fail('invalid', `page ${id} is not a row`) : page;
  };

  const refuse = (id: string): never => fail('locked', `page ${id} is locked`);

  /** The lock of the database a page is a row of, `none` for any other page. */
  const databaseLockOf = (page: Page) =>
    page.databaseId === null
      ? 'none'
      : (pages.find((candidate) => candidate.id === page.databaseId)?.lock ?? 'none');

  /** Title, text, icon, cover and position: locked by the page or by `all` on its database. */
  const guardContent = (id: string) => {
    const page = require(id);
    if (page.lock !== 'none' || databaseLockOf(page) === 'all') refuse(id);
  };

  /** The cells of a row: locked by `all` on the row or on its database. */
  const guardCells = (id: string) => {
    const page = require(id);
    if (page.lock === 'all' || databaseLockOf(page) === 'all') refuse(id);
  };

  /** A cascade rewrites the cells of every row that holds a value: none may be locked `all`. */
  const guardHeldCells = (propertyId: string, held?: (value: unknown) => boolean) => {
    for (const page of pages) {
      const value = databases.cells[page.id]?.[propertyId];
      const holds = value !== undefined && value !== null && (held ? held(value) : true);
      if (holds && page.lock === 'all') refuse(page.id);
    }
  };

  /** Properties, views and rows of a database: locked by `all`. */
  const guardDatabase = (id: string) => {
    if (require(id).lock === 'all') refuse(id);
  };

  /** A page goes with its subpages, so none of them may be locked. */
  const guardDelete = (id: string) => {
    const page = require(id);
    if (databaseLockOf(page) === 'all') refuse(id);
    const removed = new Set([id, ...descendantIds(pages, id)]);
    const locked = pages.find(
      (candidate) => removed.has(candidate.id) && candidate.lock !== 'none',
    );
    if (locked) refuse(locked.id);
  };

  const requireProperty = (id: string) => {
    const property = databases.properties.find((candidate) => candidate.id === id);
    return property ?? fail('not_found', `property ${id} was not found`);
  };

  /** A database has rows, not subpages. */
  const requireParent = (id: string) => {
    if (require(id).kind === 'database') fail('invalid', 'a database cannot have subpages');
  };

  const requirePropertyType = (type: unknown) =>
    PROPERTY_TYPES.includes(type as PropertyType)
      ? (type as PropertyType)
      : fail('invalid', `${String(type)} is not a property type`);

  const propertiesOf = (databaseId: string) =>
    databases.properties.filter((property) => property.databaseId === databaseId).sort(byPosition);

  const viewsOf = (databaseId: string) =>
    databases.views.filter((view) => view.databaseId === databaseId).sort(byPosition);

  const requireView = (id: string) => {
    const view = databases.views.find((candidate) => candidate.id === id);
    return view ?? fail('not_found', `view ${id} was not found`);
  };

  const rowsOf = (databaseId: string) =>
    pages.filter((page) => page.databaseId === databaseId).sort(byPosition);

  /** Stores a changed property and, with it, changed cells. */
  const saveProperty = (property: Property, cells = databases.cells) =>
    saveDatabases({
      ...databases,
      cells,
      properties: databases.properties.map((candidate) =>
        candidate.id === property.id ? property : candidate,
      ),
    });

  /** The cells of every row of a property's database after `convert` went over that property. */
  const convertCells = (property: Property, convert: (value: CellValue) => CellValue) => {
    const cells = { ...databases.cells };
    // In the order of the rows, so that what `convert` collects comes out in that order.
    for (const row of rowsOf(property.databaseId)) {
      const value = cells[row.id]?.[property.id];
      if (!isEmpty(value)) cells[row.id] = withCell(cells[row.id], property.id, convert(value));
    }
    return cells;
  };

  /**
   * The rows as a reader sees them: values of properties, options and rows
   * that no longer exist are skipped, so a missed clean-up breaks nothing.
   */
  const readRows = (databaseId: string): Row[] => {
    const properties = propertiesOf(databaseId);
    const targetRows = new Map(
      properties
        .filter((property) => property.type === 'relation')
        .map((property) => [
          property.id,
          new Set(rowsOf(property.targetId ?? '').map((row) => row.id)),
        ]),
    );

    return rowsOf(databaseId).map((page) => {
      const stored = databases.cells[page.id] ?? {};
      const cells: Cells = {};

      for (const property of properties) {
        const value = stored[property.id];
        if (isEmpty(value)) continue;
        if (property.type === 'select') {
          if (property.options.some((option) => option.id === value)) cells[property.id] = value;
        } else if (property.type === 'relation') {
          const rows = (value as string[]).filter((id) => targetRows.get(property.id)?.has(id));
          if (rows.length > 0) cells[property.id] = rows;
        } else {
          cells[property.id] = value;
        }
      }

      return { id: page.id, title: page.title, position: page.position, cells };
    });
  };

  /** Refuses a value that does not fit the property and returns what is stored for it. */
  const checkCell = (property: Property, value: unknown): CellValue => {
    if (value === null || value === undefined) return null;

    switch (property.type) {
      case 'text':
        return typeof value === 'string' ? value : fail('invalid', 'a text cell takes a string');
      case 'number':
        return typeof value === 'number' && Number.isFinite(value)
          ? value
          : fail('invalid', 'a number cell takes a number');
      case 'date':
        return isDate(value) ? value : fail('invalid', 'a date cell takes a date as yyyy-MM-dd');
      case 'select':
        return property.options.some((option) => option.id === value)
          ? (value as string)
          : fail('invalid', `${String(value)} is not an option of this property`);
      case 'relation': {
        if (!Array.isArray(value) || value.some((id) => typeof id !== 'string')) {
          fail('invalid', 'a relation cell takes a list of row ids');
        }
        const ids = value as string[];
        if (new Set(ids).size !== ids.length) {
          fail('invalid', 'a relation cell holds a row only once');
        }
        for (const id of ids) {
          if (pages.find((page) => page.id === id)?.databaseId !== property.targetId) {
            fail('invalid', `${id} is not a row of the target database`);
          }
        }
        return ids.length > 0 ? ids : null;
      }
    }
  };

  mockIPC((command, payload) => {
    const args = (payload ?? {}) as Record<string, unknown>;

    switch (command) {
      case 'app_info':
        return { name: 'Notiva', version: '0.0.0-fake' };

      case 'list_pages':
        return [...pages].sort(byPosition);

      case 'create_page': {
        const parentId = (args.parentId as string | null | undefined) ?? null;
        if (parentId !== null) requireParent(parentId);
        const page: Page = {
          id: crypto.randomUUID(),
          title: '',
          parentId,
          position: childIds(pages, parentId).length,
          kind: 'page',
          databaseId: null,
          isFavorite: false,
          icon: null,
          banner: null,
          bannerPosition: 50,
          lock: 'none',
          updatedAt: new Date().toISOString(),
        };
        save([...pages, page]);
        return page;
      }

      case 'rename_page': {
        guardContent(args.id as string);
        const page = {
          ...require(args.id as string),
          title: args.title as string,
          updatedAt: new Date().toISOString(),
        };
        save(pages.map((candidate) => (candidate.id === page.id ? page : candidate)));
        return page;
      }

      case 'set_lock': {
        const lock = args.lock as PageLock;
        if (lock !== 'none' && lock !== 'content' && lock !== 'all') {
          fail('invalid', `${String(lock)} is not a lock level`);
        }
        // The lock is not an edit: `updatedAt` stays.
        const page = { ...require(args.id as string), lock };
        save(pages.map((candidate) => (candidate.id === page.id ? page : candidate)));
        return page;
      }

      case 'set_favorite': {
        const page = { ...require(args.id as string), isFavorite: args.favorite as boolean };
        save(pages.map((candidate) => (candidate.id === page.id ? page : candidate)));
        return page;
      }

      case 'update_appearance': {
        if (args.icon === '' || args.banner === '') {
          fail('invalid', 'an icon or banner must be a non-empty string or null');
        }
        guardContent(args.id as string);
        const current = require(args.id as string);
        const banner = args.banner as string | null;
        const page = {
          ...current,
          icon: args.icon as string | null,
          banner,
          // A new cover starts in the middle.
          bannerPosition: banner === current.banner ? current.bannerPosition : 50,
          updatedAt: new Date().toISOString(),
        };
        save(pages.map((candidate) => (candidate.id === page.id ? page : candidate)));
        return page;
      }

      case 'set_banner_position': {
        const position = args.position as number;
        guardContent(args.id as string);
        const current = require(args.id as string);
        if (!Number.isInteger(position) || position < 0 || position > 100) {
          fail('invalid', 'a cover position is between 0 and 100');
        }
        if (current.banner === null) fail('invalid', 'the page has no cover');
        const page = {
          ...current,
          bannerPosition: position,
          updatedAt: new Date().toISOString(),
        };
        save(pages.map((candidate) => (candidate.id === page.id ? page : candidate)));
        return page;
      }

      case 'move_page': {
        const id = args.id as string;
        const parentId = (args.parentId as string | null | undefined) ?? null;
        guardContent(id);
        if (require(id).databaseId !== null) fail('invalid', 'a row cannot be moved');
        if (parentId !== null && require(parentId).kind === 'database') {
          fail('invalid', 'a page cannot be moved into a database');
        }
        if (!canMove(pages, id, parentId)) {
          fail('invalid', 'a page cannot be moved into itself or one of its subpages');
        }
        save(movePage(pages, id, parentId, args.index as number));
        return null;
      }

      case 'delete_page': {
        const id = args.id as string;
        guardDelete(id);
        const root = require(id);
        const removed = new Set([id, ...descendantIds(pages, id)]);
        const lostProperties = new Set(
          databases.properties
            .filter(
              (property) =>
                removed.has(property.databaseId) ||
                (property.targetId !== null && removed.has(property.targetId)),
            )
            .map((property) => property.id),
        );
        // Everything the page takes along goes into the trash first.
        const entry: TrashEntry = {
          pages: [root, ...pages.filter((page) => page.id !== id && removed.has(page.id))],
          blocks: Object.fromEntries(
            Object.entries(blocks).filter(([pageId]) => removed.has(pageId)),
          ),
          properties: databases.properties.filter((property) => lostProperties.has(property.id)),
          views: databases.views.filter((view) => removed.has(view.databaseId)),
          cells: Object.fromEntries(
            Object.entries(databases.cells).filter(([rowId]) => removed.has(rowId)),
          ),
          incoming: Object.entries(databases.cells).flatMap(([rowId, values]) =>
            removed.has(rowId)
              ? []
              : Object.entries(values).flatMap(([propertyId, value]) => {
                  const ids = Array.isArray(value) ? value.filter((v) => removed.has(v)) : [];
                  return ids.length > 0 ? [{ rowId, propertyId, ids }] : [];
                }),
          ),
          versions: Object.fromEntries(
            Object.entries(versions).filter(([pageId]) => removed.has(pageId)),
          ),
          deletedAt: new Date().toISOString(),
        };
        saveTrash({ ...trash, entries: [entry, ...trash.entries] });

        save(pages.filter((page) => !removed.has(page.id)));
        saveBlocks(
          Object.fromEntries(Object.entries(blocks).filter(([pageId]) => !removed.has(pageId))),
        );
        // A database takes its properties and views along, and the relations that point at it.
        const remaining = dropRows(dropProperties(databases, lostProperties), removed);
        saveDatabases({
          ...remaining,
          views: remaining.views.filter((view) => !removed.has(view.databaseId)),
        });
        saveVersions(
          Object.fromEntries(Object.entries(versions).filter(([pageId]) => !removed.has(pageId))),
        );
        return null;
      }

      case 'list_trash': {
        purgeExpired();
        return trash.entries.map((entry): TrashedPage => ({
          id: entry.pages[0].id,
          title: entry.pages[0].title,
          kind: entry.pages[0].kind,
          icon: entry.pages[0].icon,
          parentId: entry.pages[0].parentId,
          databaseId: entry.pages[0].databaseId,
          pageCount: entry.pages.length,
          deletedAt: entry.deletedAt,
        }));
      }

      case 'restore_page': {
        const entry = requireEntry(args.id as string);
        const [root, ...below] = entry.pages;
        const parent = pages.find((page) => page.id === root.parentId);
        const database = pages.find((page) => page.id === root.databaseId);
        const lastAtTop = positionAfter(pages.filter((page) => page.parentId === null));
        let placed: Page = root;
        let detached = false;
        if (root.databaseId !== null) {
          if (database?.kind !== 'database') {
            placed = { ...root, parentId: null, databaseId: null, position: lastAtTop };
            detached = true;
          }
        } else if (root.parentId !== null && (parent === undefined || parent.kind === 'database')) {
          placed = { ...root, parentId: null, position: lastAtTop };
        }
        save([...pages, placed, ...below]);
        saveBlocks({ ...blocks, ...entry.blocks });
        saveVersions({ ...versions, ...entry.versions });

        const liveIds = new Set([
          ...pages.map((page) => page.id),
          placed.id,
          ...below.map((p) => p.id),
        ]);
        const properties = [
          ...databases.properties,
          ...entry.properties.filter(
            (property) =>
              liveIds.has(property.databaseId) &&
              (property.targetId === null || liveIds.has(property.targetId)),
          ),
        ];
        const cells = { ...databases.cells };
        for (const [rowId, values] of Object.entries(entry.cells)) {
          if (rowId === root.id && detached) continue;
          cells[rowId] = values;
        }
        for (const { rowId, propertyId, ids } of entry.incoming) {
          if (!liveIds.has(rowId) || !properties.some((property) => property.id === propertyId)) {
            continue;
          }
          const held = cells[rowId]?.[propertyId];
          cells[rowId] = withCell(cells[rowId], propertyId, [
            ...(Array.isArray(held) ? held : []),
            ...ids.filter((target) => liveIds.has(target)),
          ]);
        }
        saveDatabases({
          properties,
          views: [
            ...databases.views,
            ...entry.views.filter((view) => liveIds.has(view.databaseId)),
          ],
          cells,
        });
        saveTrash({ ...trash, entries: trash.entries.filter((candidate) => candidate !== entry) });
        return pages.find((page) => page.id === root.id);
      }

      case 'delete_page_permanently': {
        const entry = requireEntry(args.id as string);
        saveTrash({ ...trash, entries: trash.entries.filter((candidate) => candidate !== entry) });
        return null;
      }

      case 'empty_trash': {
        const count = trash.entries.length;
        saveTrash({ ...trash, entries: [] });
        return count;
      }

      case 'get_trash_settings':
        return { retentionDays: trash.retentionDays } satisfies TrashSettings;

      case 'set_trash_retention': {
        const days = (args.days as number | null | undefined) ?? null;
        if (days !== null && (!Number.isInteger(days) || days < 1 || days > 3650)) {
          fail('invalid', 'the trash keeps pages for 1 to 3650 days');
        }
        saveTrash({ ...trash, retentionDays: days });
        return { retentionDays: days } satisfies TrashSettings;
      }

      case 'list_page_versions': {
        const pageId = args.pageId as string;
        require(pageId);
        return (versions[pageId] ?? []).map((version): PageVersion => ({
          id: version.id,
          title: version.title,
          blockCount: version.blockCount,
          preview: version.preview,
          createdAt: version.createdAt,
        }));
      }

      case 'load_page_version': {
        require(args.pageId as string);
        return structuredClone(requireVersion(args.pageId as string, args.versionId as string));
      }

      case 'restore_page_version': {
        const pageId = args.pageId as string;
        require(pageId);
        const version = requireVersion(pageId, args.versionId as string);
        // The state being replaced is kept, so that restoring can be undone.
        snapshot(pageId, true);
        saveBlocks({ ...blocks, [pageId]: structuredClone(version.blocks) });
        save(
          pages.map((page) =>
            page.id === pageId ? { ...page, updatedAt: new Date().toISOString() } : page,
          ),
        );
        return structuredClone(version.blocks);
      }

      case 'create_database': {
        const parentId = (args.parentId as string | null | undefined) ?? null;
        if (parentId !== null) requireParent(parentId);
        const page: Page = {
          id: crypto.randomUUID(),
          title: '',
          parentId,
          position: childIds(pages, parentId).length,
          kind: 'database',
          databaseId: null,
          isFavorite: false,
          icon: null,
          banner: null,
          bannerPosition: 50,
          lock: 'none',
          updatedAt: new Date().toISOString(),
        };
        const view: View = {
          id: crypto.randomUUID(),
          databaseId: page.id,
          name: 'Table',
          position: 0,
          config: {
            version: 1,
            type: 'table',
            filters: [],
            sorts: [],
            properties: [],
            groupBy: null,
          },
        };
        save([...pages, page]);
        saveDatabases({ ...databases, views: [...databases.views, view] });
        return { page, properties: [], views: [view] } satisfies Database;
      }

      case 'open_notes_database': {
        const known = pages.find(
          (page) => page.id === databases.notes?.databaseId && page.kind === 'database',
        );
        if (known) return known;

        const page: Page = {
          id: crypto.randomUUID(),
          title: 'Notes',
          parentId: null,
          position: childIds(pages, null).length,
          kind: 'database',
          databaseId: null,
          isFavorite: false,
          icon: null,
          banner: null,
          bannerPosition: 50,
          lock: 'none',
          updatedAt: new Date().toISOString(),
        };
        const view: View = {
          id: crypto.randomUUID(),
          databaseId: page.id,
          name: 'Table',
          position: 0,
          config: {
            version: 1,
            type: 'table',
            filters: [],
            sorts: [],
            properties: [],
            groupBy: null,
          },
        };
        const type: Property = {
          id: crypto.randomUUID(),
          databaseId: page.id,
          name: 'Type',
          type: 'select',
          position: 0,
          options: [
            { id: crypto.randomUUID(), name: 'Reference', color: 'blue' },
            { id: crypto.randomUUID(), name: 'Log', color: 'gray' },
            { id: crypto.randomUUID(), name: 'Idea', color: 'yellow' },
          ],
          targetId: null,
        };
        const created: Property = {
          id: crypto.randomUUID(),
          databaseId: page.id,
          name: 'Created',
          type: 'date',
          position: 1,
          options: [],
          targetId: null,
        };
        save([...pages, page]);
        saveDatabases({
          ...databases,
          views: [...databases.views, view],
          properties: [...databases.properties, type, created],
          notes: { databaseId: page.id, createdId: created.id },
        });
        return page;
      }

      case 'load_database': {
        const page = requireDatabase(args.id as string);
        return {
          page,
          properties: propertiesOf(page.id),
          views: viewsOf(page.id),
        } satisfies Database;
      }

      case 'create_property': {
        const database = requireDatabase(args.databaseId as string);
        guardDatabase(database.id);
        const type = requirePropertyType(args.type);
        const targetId = (args.targetId as string | null | undefined) ?? null;
        if (type === 'relation') {
          if (targetId === null) fail('invalid', 'a relation needs a target database');
          requireDatabase(targetId);
        } else if (targetId !== null) {
          fail('invalid', 'only a relation has a target database');
        }
        const property: Property = {
          id: crypto.randomUUID(),
          databaseId: database.id,
          name: args.name as string,
          type,
          position: positionAfter(propertiesOf(database.id)),
          options: [],
          targetId,
        };
        saveDatabases({ ...databases, properties: [...databases.properties, property] });
        return property;
      }

      case 'update_property': {
        const property = requireProperty(args.id as string);
        guardDatabase(property.databaseId);
        const name = (args.name as string | null | undefined) ?? null;
        const options = (args.options as SelectOption[] | null | undefined) ?? null;
        if (options !== null) {
          if (property.type !== 'select') fail('invalid', 'only a select has options');
          const wellFormed = options.every(
            (option) =>
              typeof option.id === 'string' &&
              option.id !== '' &&
              typeof option.name === 'string' &&
              SELECT_COLORS.some((color) => color === option.color),
          );
          if (!wellFormed) fail('invalid', 'an option needs an id, a name and a colour');
          if (new Set(options.map((option) => option.id)).size !== options.length) {
            fail('invalid', 'two options cannot share an id');
          }
        }
        const updated: Property = {
          ...property,
          name: name ?? property.name,
          options:
            options?.map((option) => ({ id: option.id, name: option.name, color: option.color })) ??
            property.options,
        };
        saveProperty(updated);
        return updated;
      }

      case 'delete_property': {
        const property = requireProperty(args.id as string);
        guardDatabase(property.databaseId);
        guardHeldCells(property.id);
        saveDatabases(dropProperties(databases, new Set([property.id])));
        return null;
      }

      case 'delete_select_option': {
        const property = requireProperty(args.propertyId as string);
        guardDatabase(property.databaseId);
        const optionId = args.optionId as string;
        guardHeldCells(property.id, (value) => value === optionId);
        if (property.type !== 'select') fail('invalid', 'only a select has options');
        if (!property.options.some((option) => option.id === optionId)) {
          fail('not_found', `option ${optionId} was not found`);
        }
        saveProperty(
          { ...property, options: property.options.filter((option) => option.id !== optionId) },
          convertCells(property, (value) => (value === optionId ? null : value)),
        );
        return null;
      }

      case 'change_property_type': {
        const property = requireProperty(args.id as string);
        guardDatabase(property.databaseId);
        if ((args.type as string) !== property.type) guardHeldCells(property.id);
        const type = requirePropertyType(args.type);
        if (type === property.type) return property;
        if (property.type === 'relation') fail('invalid', 'a relation cannot change its type');
        if (type === 'relation') fail('invalid', 'a property cannot become a relation');

        // Text that becomes a select gets one option per distinct text.
        const options: SelectOption[] = [];
        const optionFor = (name: string) => {
          let option = options.find((candidate) => candidate.name === name);
          if (!option) {
            const color = SELECT_COLORS[options.length % SELECT_COLORS.length]!;
            option = { id: crypto.randomUUID(), name, color };
            options.push(option);
          }
          return option.id;
        };

        const cells = convertCells(property, (value) => {
          if (type === 'text') {
            if (property.type !== 'select') return String(value);
            return property.options.find((option) => option.id === value)?.name || null;
          }
          // Only text can become anything else.
          if (property.type !== 'text' || typeof value !== 'string') return null;
          if (type === 'number') return parseNumber(value);
          if (type === 'date') return isDate(value.trim()) ? value.trim() : null;
          return value === '' ? null : optionFor(value);
        });

        const changed: Property = { ...property, type, options };
        saveProperty(changed, cells);
        return changed;
      }

      case 'create_view': {
        // Like the real command, the configuration is read before the database is looked up.
        const config = parseViewConfig(args.config);
        const database = requireDatabase(args.databaseId as string);
        guardDatabase(database.id);
        const siblings = viewsOf(database.id);
        const view: View = {
          id: crypto.randomUUID(),
          databaseId: database.id,
          name: requireString(args.name, 'the name'),
          // After the last view, wherever that is; the first view is at 0.
          position:
            siblings.length === 0 ? 0 : Math.max(...siblings.map((view) => view.position)) + 1,
          config,
        };
        saveDatabases({ ...databases, views: [...databases.views, view] });
        return view;
      }

      case 'update_view': {
        const name = args.name === undefined || args.name === null ? null : args.name;
        const config =
          args.config === undefined || args.config === null ? null : parseViewConfig(args.config);
        const view = requireView(args.id as string);
        guardDatabase(view.databaseId);
        const updated: View = {
          ...view,
          name: name === null ? view.name : requireString(name, 'the name'),
          config: config ?? view.config,
        };
        saveDatabases({
          ...databases,
          views: databases.views.map((candidate) =>
            candidate.id === view.id ? updated : candidate,
          ),
        });
        return updated;
      }

      case 'delete_view': {
        const view = requireView(args.id as string);
        guardDatabase(view.databaseId);
        if (viewsOf(view.databaseId).length <= 1) {
          fail('invalid', 'the last view of a database cannot be deleted');
        }
        saveDatabases({
          ...databases,
          views: databases.views.filter((candidate) => candidate.id !== view.id),
        });
        return null;
      }

      case 'list_rows':
        return readRows(requireDatabase(args.databaseId as string).id);

      case 'create_row': {
        const database = requireDatabase(args.databaseId as string);
        guardDatabase(database.id);
        const page: Page = {
          id: crypto.randomUUID(),
          title: '',
          parentId: database.id,
          // After the last row, without touching the others.
          position: positionAfter(rowsOf(database.id)),
          kind: 'page',
          databaseId: database.id,
          isFavorite: false,
          icon: null,
          banner: null,
          bannerPosition: 50,
          lock: 'none',
          updatedAt: new Date().toISOString(),
        };
        save([...pages, page]);
        // A new note carries the date it was made on.
        const cells: Cells = {};
        const dated = propertiesOf(database.id).find(
          (property) =>
            databases.notes?.databaseId === database.id &&
            property.id === databases.notes.createdId &&
            property.type === 'date',
        );
        if (dated) {
          const now = new Date();
          const two = (value: number) => String(value).padStart(2, '0');
          cells[dated.id] = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
          saveDatabases({ ...databases, cells: { ...databases.cells, [page.id]: cells } });
        }
        return { id: page.id, title: page.title, position: page.position, cells } satisfies Row;
      }

      case 'move_row_out': {
        const row = requireRow(args.rowId as string);
        const pageId = args.pageId as string | null;
        const lines = args.lines as string[];
        guardContent(row.id);
        if (pageId !== null) {
          for (let id: string | null = pageId; id !== null; id = require(id).parentId) {
            if (id === row.id) fail('invalid', 'a row cannot be moved into itself');
          }
          if (require(pageId).kind === 'database') {
            fail('invalid', 'a page cannot be moved into a database');
          }
          guardContent(pageId);
        }
        const moved: Page = {
          ...row,
          parentId: pageId,
          databaseId: null,
          updatedAt: new Date().toISOString(),
        };
        const list: Block[] = lines.map((line) => ({
          id: crypto.randomUUID(),
          type: 'bulletListItem',
          props: {},
          content: [{ type: 'text', text: line, styles: {} }],
          children: [],
        }));
        saveBlocks({ ...blocks, [row.id]: [...list, ...(blocks[row.id] ?? [])] });
        // The row's values go, and so do the cells that held it.
        const cells: typeof databases.cells = {};
        for (const [rowId, values] of Object.entries(databases.cells)) {
          if (rowId === row.id) continue;
          cells[rowId] = Object.fromEntries(
            Object.entries(values).map(([propertyId, value]) => [
              propertyId,
              Array.isArray(value) ? value.filter((id) => id !== row.id) : value,
            ]),
          );
        }
        saveDatabases({ ...databases, cells });
        save([...pages.filter((page) => page.id !== row.id), moved]);
        return moved;
      }

      case 'move_row': {
        const row = requireRow(args.rowId as string);
        guardContent(row.id);
        const afterRowId = args.afterRowId as string | null;
        const after = afterRowId === null ? null : requireRow(afterRowId);
        if (after !== null && after.databaseId !== row.databaseId) {
          fail('invalid', 'the rows do not belong to the same database');
        }
        if (after?.id === row.id) return null;

        const remaining = rowsOf(row.databaseId!).filter((candidate) => candidate.id !== row.id);
        const index =
          after === null ? 0 : remaining.findIndex((candidate) => candidate.id === after.id) + 1;
        const previous = remaining[index - 1];
        const next = remaining[index];
        const position = previous
          ? next
            ? (previous.position + next.position) / 2
            : previous.position + 1
          : next
            ? next.position - 1
            : 0;
        const fits = previous
          ? next
            ? Number.isFinite(position) && position > previous.position && position < next.position
            : Number.isFinite(position) && position > previous.position
          : next
            ? Number.isFinite(position) && position < next.position
            : Number.isFinite(position);
        if (!fits) fail('invalid', 'there is no finite position between the new neighbours');
        save(
          pages.map((page) =>
            page.id === row.id ? { ...page, position, updatedAt: new Date().toISOString() } : page,
          ),
        );
        return null;
      }

      case 'set_cell': {
        const row = requireRow(args.rowId as string);
        const property = requireProperty(args.propertyId as string);
        if (property.databaseId !== row.databaseId) {
          fail('invalid', 'the property does not belong to the database of the row');
        }
        guardCells(row.id);
        const value = checkCell(property, args.value);
        saveDatabases({
          ...databases,
          cells: {
            ...databases.cells,
            [row.id]: withCell(databases.cells[row.id], property.id, value),
          },
        });
        save(
          pages.map((page) =>
            page.id === row.id ? { ...page, updatedAt: new Date().toISOString() } : page,
          ),
        );
        return null;
      }

      case 'list_incoming_relations': {
        const row = requireRow(args.rowId as string);
        return databases.properties
          .filter(
            (property) => property.type === 'relation' && property.targetId === row.databaseId,
          )
          .sort(byPosition)
          .map((property) => ({
            property,
            rows: rowsOf(property.databaseId)
              .filter((source) => {
                const value = databases.cells[source.id]?.[property.id];
                return Array.isArray(value) && value.includes(row.id);
              })
              .map((source) => ({ id: source.id, title: source.title })),
          }))
          .filter((group) => group.rows.length > 0) satisfies IncomingRelation[];
      }

      case 'load_blocks': {
        const pageId = args.pageId as string;
        require(pageId);
        return blocks[pageId] ?? [];
      }

      case 'save_blocks': {
        const pageId = args.pageId as string;
        guardContent(pageId);
        const incoming = structuredClone(args.blocks as Block[]);
        if (JSON.stringify(incoming) !== JSON.stringify(blocks[pageId] ?? [])) {
          snapshot(pageId, false);
        }
        saveBlocks({ ...blocks, [pageId]: incoming });
        save(
          pages.map((page) =>
            page.id === pageId ? { ...page, updatedAt: new Date().toISOString() } : page,
          ),
        );
        return null;
      }

      case 'list_backlinks': {
        const pageId = args.pageId as string;
        require(pageId);
        return pages
          .filter((page) => page.id !== pageId && linksTo(blocks[page.id] ?? [], pageId))
          .map((page) => ({ id: page.id, title: page.title }))
          .sort((a, b) => a.title.localeCompare(b.title));
      }

      case 'search':
        return search(pages, blocks, args.query as string);

      // The native window follows the theme chosen in the settings.
      case 'plugin:window|set_theme':
        return null;

      // The updater: `notiva.fake.update` set to a version offers that version;
      // `notiva.fake.updateFails` set as well makes the download fail.
      case 'plugin:updater|check': {
        const version = window.localStorage.getItem('notiva.fake.update');
        if (version === null) return null;
        return {
          rid: 1,
          currentVersion: '0.0.0-fake',
          version,
          date: '2026-12-01 10:00:00.0 +00:00:00',
          body: '### Features\n\n* a new thing',
          rawJson: {},
        };
      }
      case 'plugin:updater|download_and_install':
        if (window.localStorage.getItem('notiva.fake.updateFails') !== null) {
          return fail('internal', 'the signature does not match');
        }
        return null;
      case 'plugin:process|restart':
        window.localStorage.setItem('notiva.fake.restarted', 'true');
        return null;

      // The system folder dialog of the dialog plugin.
      case 'plugin:dialog|open':
        return window.localStorage.getItem('notiva.fake.dialog') === 'cancel'
          ? null
          : '/Users/demo/Documents';

      // The system dialog for choosing where to save a file.
      case 'plugin:dialog|save':
        return window.localStorage.getItem('notiva.fake.dialog') === 'cancel'
          ? null
          : '/Users/demo/Downloads/cover.png';

      case 'download_image':
        return undefined;

      case 'get_backup_settings':
        return backupSettings;

      case 'set_backup_settings': {
        const next = args.settings as BackupSettings;
        if (next.keepLast < 1 || next.keepLast > 365) {
          fail('invalid', 'keep between 1 and 365 backups');
        }
        if (next.folder !== null && !next.folder.startsWith('/')) {
          fail('invalid', 'the backup folder must be an absolute path');
        }
        backupSettings = next;
        return next;
      }

      case 'create_backup': {
        if (window.localStorage.getItem('notiva.fake.backup') === 'fail') {
          const message = 'could not read or write the backup: the disk is full';
          backupStatus = { ...backupStatus, lastError: message };
          fail('internal', message);
        }
        const createdAt = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
        const stamp = createdAt.replace(/[-:]/g, '');
        const folder =
          backupSettings.folder ?? '/Users/demo/Library/Application Support/Notiva/backups';
        const name = `notiva-backup-${stamp}-${backups.length}.notiva-backup`;
        const passphrase = (args.passphrase as string | null) || null;
        const backup: FakeBackup = {
          name,
          path: `${folder}/${name}`,
          sizeBytes: 1024,
          createdAt,
          encrypted: passphrase !== null,
          kind: 'manual',
          passphrase,
        };
        backups.unshift(backup);
        backupStatus = { running: false, lastSuccessAt: createdAt, lastError: null };
        return publicBackup(backup);
      }

      case 'list_backups':
        return backups.map(publicBackup);

      case 'inspect_backup': {
        const backup = openBackup(args.path, args.passphrase);
        return {
          appVersion: '0.0.0',
          schemaVersion: 10,
          createdAt: backup.createdAt,
          images: 0,
          restorable: true,
        };
      }

      case 'restore_backup':
        openBackup(args.path, args.passphrase);
        return {
          restartRequired: true,
          safetyBackup: '/Users/demo/backups/notiva-pre-restore.notiva-backup',
        };

      case 'restore_backup_to_folder':
        openBackup(args.path, args.passphrase);
        return undefined;

      case 'backup_status':
        return backupStatus;

      case 'restart_app':
        return undefined;

      case 'export_page':
      case 'export_all': {
        if (window.localStorage.getItem('notiva.fake.export') === 'fail') {
          fail('internal', 'could not write the export: the disk is full');
        }
        const exported =
          command === 'export_all'
            ? pages.length
            : 1 + descendantIds(pages, require(args.pageId as string).id).length;
        // Nothing is written here; the real export is covered by the backend tests.
        return {
          directory: `${args.directory as string}/Notiva export`,
          pages: exported,
          images: 0,
        };
      }

      case 'save_image': {
        const bytes = payload as unknown as Uint8Array;
        const type = imageType(bytes);
        if (bytes.length > 20 * 1024 * 1024) fail('invalid', 'the image is larger than 20 MiB');
        if (type === null) {
          fail('invalid', 'only PNG, JPEG, GIF and WebP images are supported');
        }
        // The real backend returns a notiva-image URL; a data URL shows the same picture here.
        let binary = '';
        for (const byte of bytes) binary += String.fromCharCode(byte);
        return `data:${type};base64,${btoa(binary)}`;
      }

      default: {
        const result = notes(command, args);
        if (result !== undefined) return result;
        return fail('internal', `the fake backend does not implement ${command}`);
      }
    }
  });
}
