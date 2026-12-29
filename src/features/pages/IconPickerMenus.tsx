import { Check, ChevronDown, Hand } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cssColor, ICON_COLORS, ICON_PACKS } from '@/features/pages/pageIcons';
import { cn } from '@/lib/utils';

const square =
  'hover:bg-accent focus-visible:ring-ring/50 flex size-8 shrink-0 items-center justify-center rounded-sm border outline-none focus-visible:ring-2';

/** The hand shown for each tone, the plain one first. */
const HANDS = ['✋', '✋🏻', '✋🏼', '✋🏽', '✋🏾', '✋🏿'];
const TONE_KEYS = ['default', 'light', 'mediumLight', 'medium', 'mediumDark', 'dark'] as const;

export function SkinToneButton({
  tone,
  onChange,
}: {
  tone: number;
  onChange: (tone: number) => void;
}) {
  const { t } = useTranslation();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${t('pages.picker.skinTone')}: ${t(`pages.picker.tones.${TONE_KEYS[tone]!}`)}`}
        title={t('pages.picker.skinTone')}
        className={cn(square, 'text-base')}
      >
        {tone === 0 ? <Hand size={15} aria-hidden /> : <span aria-hidden>{HANDS[tone]}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max">
        <DropdownMenuRadioGroup value={String(tone)} onValueChange={(v) => onChange(Number(v))}>
          {TONE_KEYS.map((key, index) => (
            <DropdownMenuRadioItem key={key} value={String(index)}>
              <span aria-hidden>{HANDS[index]}</span>
              {t(`pages.picker.tones.${key}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Dot({ color }: { color: string | null }) {
  return (
    <span
      aria-hidden
      className={cn('size-4 rounded-full', color === null && 'bg-foreground')}
      style={color === null ? undefined : { background: cssColor(color) }}
    />
  );
}

/** The swatches: the default, the named colours and one of the user's own. */
export function Swatches({
  color,
  onChange,
}: {
  color: string | null;
  onChange: (color: string | null) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-5 gap-1">
        {[null, ...ICON_COLORS].map((value) => (
          <button
            key={value ?? 'default'}
            type="button"
            aria-label={t(`pages.picker.colors.${value ?? 'default'}`)}
            title={t(`pages.picker.colors.${value ?? 'default'}`)}
            aria-pressed={value === color}
            className={cn(square, 'relative border-0')}
            onClick={() => onChange(value)}
          >
            <Dot color={value} />
            {value === color ? (
              <Check size={10} aria-hidden className="text-background absolute" />
            ) : null}
          </button>
        ))}
      </div>
      <label className="text-muted-foreground flex items-center justify-between gap-2 text-xs">
        {t('pages.picker.colors.custom')}
        <input
          type="color"
          value={color?.startsWith('#') ? color : '#888888'}
          onChange={(event) => onChange(event.currentTarget.value)}
          className="h-6 w-10 cursor-pointer bg-transparent"
        />
      </label>
    </div>
  );
}

export function ColorButton({
  color,
  ask,
  onChange,
  onAskChange,
}: {
  color: string | null;
  ask: boolean;
  onChange: (color: string | null) => void;
  onAskChange: (ask: boolean) => void;
}) {
  const { t } = useTranslation();

  return (
    <Popover>
      <PopoverTrigger
        aria-label={t('pages.picker.color')}
        title={t('pages.picker.color')}
        className={square}
      >
        <Dot color={color} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-48">
        <Swatches color={color} onChange={onChange} />
        <label className="flex items-center justify-between gap-2 border-t pt-2 text-sm">
          {t('pages.picker.ask')}
          <input
            type="checkbox"
            checked={ask}
            onChange={(event) => onAskChange(event.currentTarget.checked)}
          />
        </label>
      </PopoverContent>
    </Popover>
  );
}

export function PackMenu() {
  const { t } = useTranslation();
  const pack = ICON_PACKS[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${t('pages.picker.pack')}: ${pack.name}`}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex items-center gap-1 self-start rounded-sm px-2 text-xs font-medium outline-none focus-visible:ring-2"
      >
        {pack.name}
        <ChevronDown size={12} aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-max">
        <DropdownMenuRadioGroup value={pack.id}>
          {ICON_PACKS.map((entry) => (
            <DropdownMenuRadioItem key={entry.id} value={entry.id}>
              {entry.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
