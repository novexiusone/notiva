import { ChevronDown, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useExport } from '@/features/export/useExport';
import { cn } from '@/lib/utils';
import {
  setLanguagePreference,
  setThemePreference,
  themePreferences,
  usePreferences,
  type LanguagePreference,
  type ThemePreference,
} from '@/lib/preferences';

type SectionId = 'preferences';

/** The sections in the list on the left, in groups. Later sections slot in here. */
const groups: { id: string; sections: { id: SectionId; icon: LucideIcon }[] }[] = [
  { id: 'app', sections: [{ id: 'preferences', icon: SlidersHorizontal }] },
];

/** The settings: a large dialog with the sections on the left and the open one on the right. */
export function SettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [section, setSection] = useState<SectionId>('preferences');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(720px,calc(100%-4rem))] w-[calc(100%-4rem)] max-w-[1100px] gap-0 overflow-hidden p-0 select-none sm:max-w-[1100px]">
        <DialogTitle className="sr-only">{t('settings.title')}</DialogTitle>
        <nav
          aria-label={t('settings.sections')}
          className="bg-sidebar flex w-56 shrink-0 flex-col gap-4 overflow-y-auto border-r p-2 pt-4"
        >
          {groups.map((group) => (
            <div key={group.id} className="flex flex-col gap-px">
              <h2 className="text-muted-foreground px-2 pb-1 text-xs font-medium">
                {t(`settings.groups.${group.id}` as 'settings.groups.app')}
              </h2>
              {group.sections.map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-current={section === id ? 'page' : undefined}
                  onClick={() => setSection(id)}
                  className={cn(
                    'hover:bg-accent flex h-7 items-center gap-2 rounded-sm px-2 text-sm',
                    section === id && 'bg-accent font-medium',
                  )}
                >
                  <Icon size={16} aria-hidden />
                  <span className="truncate">{t(`settings.${id}.title`)}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="min-w-0 flex-1 overflow-y-auto">
          {section === 'preferences' ? <PreferencesSection /> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PreferencesSection() {
  const { t } = useTranslation();
  const preferences = usePreferences();
  const exportMarkdown = useExport();
  const languages: { value: LanguagePreference; label: string }[] = [
    { value: 'system', label: t('settings.preferences.system') },
    // Each language is named in itself, so it can be found from any language.
    { value: 'en', label: 'English' },
    { value: 'de', label: 'Deutsch' },
  ];

  return (
    <section className="mx-auto flex max-w-[720px] flex-col gap-9 px-12 py-10">
      <header className="flex flex-col gap-1">
        <h2 className="text-2xl font-semibold">{t('settings.preferences.title')}</h2>
        <DialogDescription>{t('settings.preferences.description')}</DialogDescription>
      </header>

      <Group title={t('settings.preferences.appearance')}>
        <Row
          label={t('settings.preferences.theme')}
          description={t('settings.preferences.themeDescription')}
        >
          <Choice
            label={t('settings.preferences.theme')}
            value={preferences.theme}
            options={themePreferences.map((theme) => ({
              value: theme,
              label: t(`settings.preferences.themes.${theme}`),
            }))}
            onChange={(theme) => setThemePreference(theme as ThemePreference)}
          />
        </Row>
      </Group>

      <Group title={t('settings.preferences.languageGroup')}>
        <Row
          label={t('settings.preferences.language')}
          description={t('settings.preferences.languageDescription')}
        >
          <Choice
            label={t('settings.preferences.language')}
            value={preferences.language}
            options={languages}
            onChange={(language) => setLanguagePreference(language as LanguagePreference)}
          />
        </Row>
      </Group>

      <Group title={t('settings.preferences.data')}>
        <Row
          label={t('settings.preferences.exportAll')}
          description={t('settings.preferences.exportDescription')}
        >
          <button
            type="button"
            onClick={() => void exportMarkdown(null)}
            className="hover:bg-accent h-7 shrink-0 rounded-md border px-2.5 text-sm"
          >
            {t('settings.preferences.export')}
          </button>
        </Row>
      </Group>
    </section>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="border-b pb-3 text-base font-medium">{title}</h3>
      {children}
    </section>
  );
}

function Row({
  label,
  description,
  children,
}: {
  label: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-6">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm">{label}</span>
        <span className="text-muted-foreground text-xs">{description}</span>
      </div>
      {children}
    </div>
  );
}

/** A compact menu showing the current choice, like a select. */
function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const current = options.find((option) => option.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${label}: ${current?.label ?? value}`}
        className="hover:bg-accent flex h-7 shrink-0 items-center gap-1 rounded-md border px-2.5 text-sm"
      >
        {current?.label ?? value}
        <ChevronDown size={14} aria-hidden className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
