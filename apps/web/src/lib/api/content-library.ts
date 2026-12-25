import {
  ContentItemListPage,
  ContentItemView,
  type ContentItemListQuery,
  type UpdateContentItemBody,
} from '@vachelearn/contracts';
import { call, queryString } from './browser';

/*
 * Content library from the browser (Slice 3.9b, D-158) through the same-origin `/api/v1` proxy. No call names a tenant
 * (the session's); changes carry the CSRF token read fresh and edits name the version they read. Files are uploaded
 * with `uploadAsset` (lib/api/course-admin), which answers with the new item's id.
 */

const id = (value: string) => encodeURIComponent(value);
const view = (d: unknown) => ContentItemView.parse(d);

export const listContentItems = (query: ContentItemListQuery) =>
  call(
    `/content-items${queryString({ ...query, limit: query.limit === undefined ? undefined : Number(query.limit) })}`,
    { method: 'GET' },
    (d) => ContentItemListPage.parse(d),
  );

export const readContentItemFromBrowser = (itemId: string) =>
  call(`/content-items/${id(itemId)}`, { method: 'GET' }, view);

export const updateContentItem = (itemId: string, body: UpdateContentItemBody, csrfToken: string) =>
  call(`/content-items/${id(itemId)}`, { method: 'PATCH', body, csrfToken }, view);

export const setContentItemArchived = (
  itemId: string,
  archived: boolean,
  reason: string,
  csrfToken: string,
) =>
  call(
    `/content-items/${id(itemId)}/${archived ? 'archive' : 'restore'}`,
    { method: 'POST', body: { reason }, csrfToken },
    view,
  );
