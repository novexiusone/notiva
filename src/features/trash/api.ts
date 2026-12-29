import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { commands } from '@/lib/commands';

export const trashKeys = {
  list: ['trash', 'list'] as const,
  settings: ['trash', 'settings'] as const,
};

/** The trashed pages, loaded afresh each time they are shown: deleting does not update them. */
export function useTrash() {
  return useQuery({ queryKey: trashKeys.list, queryFn: commands.listTrash, staleTime: 0 });
}

export function useTrashSettings() {
  return useQuery({ queryKey: trashKeys.settings, queryFn: commands.getTrashSettings });
}

/**
 * One change to the trash. A restore brings back pages, blocks, rows and links,
 * so everything that was loaded is loaded again.
 */
export function useTrashActions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: () => Promise<unknown>) => action(),
    onSettled: () => queryClient.invalidateQueries(),
  });
}
