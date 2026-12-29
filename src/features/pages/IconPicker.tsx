import {
  Apple,
  ArrowRight,
  Briefcase,
  Flag,
  FileText,
  Hash,
  Laptop,
  Lightbulb,
  Leaf,
  Plane,
  Search,
  Shuffle,
  Smile,
  Star,
  Trophy,
  Users,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { flushSync } from 'react-dom';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  cssColor,
  formatIcon,
  ICON_CATEGORIES,
  ICON_SET,
  iconLabel,
  lucideIcon,
  parseIcon,
  toned,
  type IconCategory,
} from '@/features/pages/pageIcons';
import { ColorButton, PackMenu, SkinToneButton, Swatches } from '@/features/pages/IconPickerMenus';
import { useAskColor, useIconColor, useSkinTone } from '@/features/pages/pickerPreferences';
import { useUpdateAppearance } from '@/features/pages/api';
import type { Page } from '@/lib/commands';
import { cn } from '@/lib/utils';

type Emoji = {
  unicode: string;
  label: string;
  group: number;
  tags?: string[];
  skins?: { unicode: string; hexcode: string }[];
};

/** Emoji groups of emojibase in the order shown, with the icon of their button. */
const GROUPS: { group: number; icon: LucideIcon }[] = [
  { group: 0, icon: Smile },
  { group: 1, icon: Users },
  { group: 3, icon: Leaf },
  { group: 4, icon: Apple },
  { group: 5, icon: Plane },
  { group: 6, icon: Trophy },
  { group: 7, icon: Lightbulb },
  { group: 8, icon: Hash },
  { group: 9, icon: Flag },
];

const GROUP_KEYS: Record<number, string> = {
  0: 'smileys',
  1: 'people',
  3: 'animals',
  4: 'food',
  5: 'travel',
  6: 'activities',
  7: 'objects',
  8: 'symbols',
  9: 'flags',
};

/** The button of each icon category in the bar below the Icons tab. */
const CATEGORY_ICONS: Record<IconCategory, LucideIcon> = {
  general: Star,
  files: FileText,
  work: Briefcase,
  people: Users,
  nature: Leaf,
  food: Utensils,
  travel: Plane,
  tech: Laptop,
  arrows: ArrowRight,
  symbols: Hash,
};

/** Emoji are large; they are only loaded when the picker is first opened. */
function useEmoji(language: string) {
  const [emoji, setEmoji] = useState<Emoji[]>([]);

  useEffect(() => {
    let current = true;
    const load = language.startsWith('de')
      ? import('emojibase-data/de/compact.json')
      : import('emojibase-data/en/compact.json');
    void load.then((module) => {
      if (current)
        setEmoji((module.default as Emoji[]).filter((entry) => entry.group !== undefined));
    });
    return () => {
      current = false;
    };
  }, [language]);

  return emoji.filter((entry) => entry.group !== 2);
}

const cell =
  'hover:bg-accent focus-visible:ring-ring/50 flex size-8 items-center justify-center rounded-sm outline-none focus-visible:ring-2';

/** Mounted while the popover is open, so every opening starts with a fresh filter. */
export function IconPickerPanel({
  current,
  onChoose,
  onClose,
}: {
  /** The icon that is set now, if any. */
  current: string | null;
  /** `null` removes the icon. */
  onChoose: (icon: string | null) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [filter, setFilter] = useState('');
  const [tab, setTab] = useState('emoji');
  const emoji = useEmoji(i18n.language);
  const scroller = useRef<HTMLDivElement>(null);
  const iconScroller = useRef<HTMLDivElement>(null);
  const query = filter.trim().toLowerCase();
  const [tone, setTone] = useSkinTone();
  const [color, setColor] = useIconColor();
  const [ask, setAsk] = useAskColor();
  /** The icon whose colour is being asked for. */
  const [asking, setAsking] = useState<string | null>(null);
  const currentName = current === null ? null : parseIcon(current).name;

  const choose = (icon: string | null) => {
    onChoose(icon);
    onClose();
  };

  const matching = useMemo(
    () =>
      query === ''
        ? emoji
        : emoji.filter(
            (entry) =>
              entry.label.toLowerCase().includes(query) ||
              entry.tags?.some((tag) => tag.toLowerCase().includes(query)),
          ),
    [emoji, query],
  );

  const iconQuery = query.replace(/[\s-]/g, '');
  const categories = useMemo(
    () =>
      ICON_CATEGORIES.map((category) => ({
        category,
        names: ICON_SET[category].filter((name) => name.toLowerCase().includes(iconQuery)),
      })).filter(({ names }) => names.length > 0),
    [iconQuery],
  );

  return (
    <Tabs value={tab} onValueChange={setTab} className="gap-0">
      <div className="flex items-center justify-between border-b px-3 pt-2">
        <TabsList variant="line" className="h-9">
          <TabsTrigger value="emoji">{t('pages.picker.emoji')}</TabsTrigger>
          <TabsTrigger value="icons">{t('pages.picker.icons')}</TabsTrigger>
        </TabsList>
        {current !== null ? (
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-sm px-1 text-sm outline-none focus-visible:ring-2"
            onClick={() => choose(null)}
          >
            {t('pages.picker.remove')}
          </button>
        ) : null}
      </div>
      {tab === 'icons' ? (
        <div className="flex px-1 pt-2">
          <PackMenu />
        </div>
      ) : null}
      <div className="flex items-center gap-2 p-2">
        <div className="relative flex-1">
          <Search
            size={14}
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
          />
          <Input
            autoFocus
            value={filter}
            placeholder={t('pages.picker.filter')}
            aria-label={t('pages.picker.filter')}
            className="h-8 pl-8"
            onChange={(event) => setFilter(event.currentTarget.value)}
          />
        </div>
        {tab === 'emoji' ? (
          <SkinToneButton tone={tone} onChange={setTone} />
        ) : (
          <ColorButton color={color} ask={ask} onChange={setColor} onAskChange={setAsk} />
        )}
        <button
          type="button"
          aria-label={t('pages.picker.random')}
          title={t('pages.picker.random')}
          disabled={emoji.length === 0}
          className={cn(cell, 'text-muted-foreground size-8 border')}
          onClick={() => {
            const pick = emoji[Math.floor(Math.random() * emoji.length)];
            if (pick) choose(toned(pick, tone));
          }}
        >
          <Shuffle size={15} aria-hidden />
        </button>
      </div>

      <TabsContent value="emoji" className="m-0">
        <div ref={scroller} className="h-64 overflow-y-auto px-2 pb-2">
          {GROUPS.map(({ group }) => {
            const entries = matching.filter((entry) => entry.group === group);
            if (entries.length === 0) return null;
            return (
              <section key={group} data-group={group}>
                <h3 className="text-muted-foreground px-1 pt-2 pb-1 text-xs font-medium">
                  {t(`pages.picker.groups.${GROUP_KEYS[group]}` as 'pages.picker.groups.smileys')}
                </h3>
                <div className="grid grid-cols-10">
                  {entries.map((entry) => (
                    <button
                      key={entry.unicode}
                      type="button"
                      title={entry.label}
                      aria-label={entry.label}
                      className={cn(cell, 'text-lg')}
                      onClick={() => choose(toned(entry, tone))}
                    >
                      {toned(entry, tone)}
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
          {emoji.length > 0 && matching.length === 0 ? (
            <p className="text-muted-foreground p-4 text-center text-sm">
              {t('pages.picker.none')}
            </p>
          ) : null}
        </div>
        <div className="text-muted-foreground flex justify-between border-t px-2 py-1">
          {GROUPS.map(({ group, icon: Icon }) => (
            <button
              key={group}
              type="button"
              aria-label={t(
                `pages.picker.groups.${GROUP_KEYS[group]}` as 'pages.picker.groups.smileys',
              )}
              className={cn(cell, 'size-7')}
              onClick={() => {
                flushSync(() => setFilter(''));
                scroller.current
                  ?.querySelector(`[data-group="${group}"]`)
                  ?.scrollIntoView?.({ block: 'start' });
              }}
            >
              <Icon size={16} aria-hidden />
            </button>
          ))}
        </div>
      </TabsContent>

      <TabsContent value="icons" className="m-0">
        {asking !== null ? (
          <div className="flex flex-col gap-2 border-t p-3">
            <p className="text-sm">{t('pages.picker.colorFor', { name: iconLabel(asking) })}</p>
            <Swatches
              color={color}
              onChange={(next) => {
                setColor(next);
                // A custom colour is still being picked while the value changes.
                if (next?.startsWith('#')) return;
                choose(formatIcon(asking, next));
              }}
            />
            {color?.startsWith('#') ? (
              <button
                type="button"
                className="hover:bg-accent h-7 rounded-md border text-sm"
                onClick={() => choose(formatIcon(asking, color))}
              >
                {t('pages.picker.use')}
              </button>
            ) : null}
          </div>
        ) : null}
        <div
          ref={iconScroller}
          className={cn('h-64 overflow-y-auto px-2 pb-2', asking !== null && 'hidden')}
        >
          {categories.map(({ category, names }) => (
            <section key={category} data-icon-group={category}>
              <h3 className="text-muted-foreground px-1 pt-2 pb-1 text-xs font-medium">
                {t(`pages.picker.iconGroups.${category}`)}
              </h3>
              <div className="grid grid-cols-10">
                {names.map((name) => {
                  const Icon = lucideIcon(name);
                  if (!Icon) return null;
                  return (
                    <button
                      key={name}
                      type="button"
                      title={iconLabel(name)}
                      aria-label={iconLabel(name)}
                      className={cn(cell, currentName === name && 'bg-accent')}
                      onClick={() => (ask ? setAsking(name) : choose(formatIcon(name, color)))}
                    >
                      <Icon
                        size={18}
                        aria-hidden
                        style={color === null ? undefined : { color: cssColor(color) }}
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          {categories.length === 0 ? (
            <p className="text-muted-foreground p-4 text-center text-sm">
              {t('pages.picker.none')}
            </p>
          ) : null}
        </div>
        <div className="text-muted-foreground flex justify-between border-t px-2 py-1">
          {ICON_CATEGORIES.map((category) => {
            const Icon = CATEGORY_ICONS[category];
            return (
              <button
                key={category}
                type="button"
                aria-label={t(`pages.picker.iconGroups.${category}`)}
                title={t(`pages.picker.iconGroups.${category}`)}
                className={cn(cell, 'size-7')}
                onClick={() => {
                  // Render the unfiltered sections first, or the target may not exist yet.
                  flushSync(() => setFilter(''));
                  iconScroller.current
                    ?.querySelector(`[data-icon-group="${category}"]`)
                    ?.scrollIntoView?.({ block: 'start' });
                }}
              >
                <Icon size={16} aria-hidden />
              </button>
            );
          })}
        </div>
      </TabsContent>
    </Tabs>
  );
}

/**
 * Wraps the element the picker opens from. The picker sits below it and
 * chooses an emoji or one of the curated icons.
 */
export function IconPicker({
  page,
  open,
  onOpenChange,
  children,
}: {
  page: Page;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { change } = useUpdateAppearance();

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-[22rem] gap-0 p-0"
        aria-label={t('pages.iconPicker')}
      >
        <IconPickerPanel
          current={page.icon}
          onChoose={(icon) => change(page.id, { icon })}
          onClose={() => onOpenChange(false)}
        />
      </PopoverContent>
    </Popover>
  );
}
