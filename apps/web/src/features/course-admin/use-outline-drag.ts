'use client';

import * as React from 'react';
import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import {
  draggable,
  dropTargetForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import {
  attachClosestEdge,
  extractClosestEdge,
  type Edge,
} from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge';

/*
 * Drag for the outline editor (Slice 3.5b, D-139) with Atlassian's pragmatic-drag-and-drop (native HTML drag events).
 * Drag is a convenience only: the Move up / Move down buttons and the "Move to module" menu do everything it does by
 * keyboard and single pointer (WCAG 2.1.1, 2.5.7). The editor's monitor turns a drop into the same API call a button
 * makes, so the API decides the result.
 */

export type DragItem =
  { kind: 'module'; id: string } | { kind: 'lesson'; id: string; moduleId: string };
/** A drop on an empty module's lesson area: the lesson goes to its end. */
export type LessonArea = { kind: 'lesson-area'; moduleId: string };

const KEY = Symbol('vachelearn-outline');
type Tagged<T> = T & { [KEY]: true };

export const tag = <T extends object>(data: T): Tagged<T> => ({ ...data, [KEY]: true });
export const isItem = (data: Record<string | symbol, unknown>): data is Tagged<DragItem> =>
  data[KEY] === true && (data.kind === 'module' || data.kind === 'lesson');
export const isArea = (data: Record<string | symbol, unknown>): data is Tagged<LessonArea> =>
  data[KEY] === true && data.kind === 'lesson-area';
export { extractClosestEdge, type Edge };

/**
 * Makes `ref` a draggable row (dragged by `handleRef`) and a drop target for rows of the same kind; returns the edge
 * where a dragged row would land, for the drop indicator.
 */
export function useSortableRow(
  item: DragItem,
  refs: {
    row: React.RefObject<HTMLElement | null>;
    handle: React.RefObject<HTMLElement | null>;
  },
  enabled: boolean,
) {
  const [edge, setEdge] = React.useState<Edge | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const { kind, id } = item;
  const moduleId = item.kind === 'lesson' ? item.moduleId : null;

  React.useEffect(() => {
    const row = refs.row.current;
    const handle = refs.handle.current;
    if (!enabled || !row || !handle) return;
    const data: DragItem =
      kind === 'lesson' ? { kind, id, moduleId: moduleId ?? '' } : { kind: 'module', id };
    return combine(
      draggable({
        element: row,
        dragHandle: handle,
        getInitialData: () => tag(data),
        onDragStart: () => setDragging(true),
        onDrop: () => setDragging(false),
      }),
      dropTargetForElements({
        element: row,
        canDrop: ({ source }) => isItem(source.data) && source.data.kind === kind,
        getData: ({ input, element }) =>
          attachClosestEdge(tag(data), { input, element, allowedEdges: ['top', 'bottom'] }),
        onDrag: ({ self, source }) =>
          setEdge(source.data.id === id ? null : extractClosestEdge(self.data)),
        onDragLeave: () => setEdge(null),
        onDrop: () => setEdge(null),
      }),
    );
  }, [enabled, kind, id, moduleId, refs.row, refs.handle]);

  return { edge, dragging };
}

/** Makes an empty module's lesson area a drop target for lessons. */
export function useLessonArea(
  moduleId: string,
  ref: React.RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  const [over, setOver] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    return dropTargetForElements({
      element: el,
      canDrop: ({ source }) => isItem(source.data) && source.data.kind === 'lesson',
      getData: () => tag<LessonArea>({ kind: 'lesson-area', moduleId }),
      onDragEnter: () => setOver(true),
      onDragLeave: () => setOver(false),
      onDrop: () => setOver(false),
    });
  }, [enabled, moduleId, ref]);
  return over;
}
