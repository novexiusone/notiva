import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { SettingsDialog } from '@/features/settings/SettingsDialog';
import { setLanguagePreference, setThemePreference } from '@/lib/preferences';

afterEach(() => {
  setThemePreference('system');
  setLanguagePreference('system');
});

describe('SettingsDialog', () => {
  it('shows the preferences and changes the theme', async () => {
    const user = userEvent.setup();
    render(<SettingsDialog open onOpenChange={() => {}} />);

    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    expect(screen.getByRole('button', { name: 'Preferences' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('heading', { name: 'Appearance' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Language' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Theme: System' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Theme: Dark' })).toBeInTheDocument();
    expect(dialog).toBeInTheDocument();
  });

  it('switches the language of the whole dialog', async () => {
    const user = userEvent.setup();
    render(<SettingsDialog open onOpenChange={() => {}} />);

    await user.click(screen.getByRole('button', { name: 'Language: System' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));

    expect(await screen.findByRole('dialog', { name: 'Einstellungen' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Darstellung' })).toBeInTheDocument();
  });
});
