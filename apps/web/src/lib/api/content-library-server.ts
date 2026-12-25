import { ContentItemListPage, ContentItemView } from '@vachelearn/contracts';
import { queryString } from './browser';
import { serverRead } from './server';

/** First render of the Content library screens (Slice 3.9b, D-158): the API decides tenant and permissions. */
export const readContentItems = (query: Record<string, string | undefined> = {}) =>
  serverRead(`/content-items${queryString(query)}`, (d) => ContentItemListPage.parse(d));

export const readContentItem = (itemId: string) =>
  serverRead(`/content-items/${encodeURIComponent(itemId)}`, (d) => ContentItemView.parse(d));
