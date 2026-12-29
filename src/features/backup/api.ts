import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { commands, type BackupSettings } from '@/lib/commands';

export const backupKeys = {
  all: ['backups'] as const,
  settings: ['backups', 'settings'] as const,
  list: ['backups', 'list'] as const,
  status: ['backups', 'status'] as const,
};

export function useBackupSettings() {
  return useQuery({ queryKey: backupKeys.settings, queryFn: commands.getBackupSettings });
}

/** The files of the backup folder; the schedule adds to them, so they are read each time. */
export function useBackups() {
  return useQuery({ queryKey: backupKeys.list, queryFn: commands.listBackups, staleTime: 0 });
}

export function useBackupStatus() {
  return useQuery({ queryKey: backupKeys.status, queryFn: commands.backupStatus, staleTime: 0 });
}

export function useSaveBackupSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: BackupSettings) => commands.setBackupSettings(settings),
    onSettled: () => queryClient.invalidateQueries({ queryKey: backupKeys.all }),
  });
}

export function useCreateBackup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (passphrase: string | null) => commands.createBackup(passphrase),
    onSettled: () => queryClient.invalidateQueries({ queryKey: backupKeys.all }),
    // The passphrase must not stay in the cache after the call.
    gcTime: 0,
  });
}
