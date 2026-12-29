import { createContext } from 'react';

export type Point = { x: number; y: number };

/** Where a dropped row's link goes, and the line that shows it. */
export type DropAnchor = {
  blockId: string;
  placement: 'before' | 'after';
  line: { left: number; top: number; width: number };
};

/** The page around an embedded database, which can take in a row of it. */
export type RowDestination = {
  pageId: string;
  /** Whether the content of the page may change. */
  canReceive: boolean;
  /** The place between two blocks at `point`; `null` outside the page's text. */
  anchorAt: (point: Point, databaseId: string) => DropAnchor | null;
  showLine: (anchor: DropAnchor | null) => void;
  /** Inserts a link to the page; without an anchor, after the database's block. */
  insertLink: (linkedPageId: string, databaseId: string, anchor: DropAnchor | null) => void;
};

export const RowDestinationContext = createContext<RowDestination | null>(null);
