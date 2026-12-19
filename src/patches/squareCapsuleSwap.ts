import { findSP, libraryAssetImageClasses } from '@decky/ui';
import { call } from '@decky/api';

import getCurrentSteamUserId from '../utils/getCurrentSteamUserId';
import log from '../utils/log';

/*
  Fork: two capsules per game. Steam's own capsule slot keeps the vertical capsule; a square one (the "Square"
  tab) is saved by the plugin beside it, in Steam's grid folder as <appid>_square.png. While square capsules are
  on, every capsule picture on screen (Library and Home) whose game has a square one is shown with it instead;
  turned off, Steam's vertical capsule is back without anything being re-applied.
*/

const MARK = 'data-sgdb-square';
const ORIGINAL = 'data-sgdb-original';

let squares = new Set<number>();
const urls = new Map<number, Promise<string | null>>();
let observer: MutationObserver | null = null;
let doc: Document | null = null;
let queued = false;

/** The game a capsule picture belongs to, from its address (Steam's art, or a custom capsule); 0 when unknown. */
const appidFromSrc = (src: string): number => {
  const m = /\/(?:assets|apps)\/(\d+)\//.exec(src) ?? /\/customimages\/(\d+)p\./.exec(src) ?? /\/grid\/(\d+)p\./.exec(src);
  return m ? Number(m[1]) : 0;
};

const blobUrl = (appid: number): Promise<string | null> => {
  let url = urls.get(appid);
  if (!url) {
    url = (async () => {
      try {
        const b64 = await call<[appid: number, owner_id: string], string | null>('read_square_capsule', appid, getCurrentSteamUserId());
        if (!b64) return null;
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        return URL.createObjectURL(new Blob([bytes]));
      } catch (error) {
        log('square capsule read failed', appid, error);
        return null;
      }
    })();
    urls.set(appid, url);
  }
  return url;
};

const capsuleImages = (root: ParentNode): HTMLImageElement[] => {
  const portrait = libraryAssetImageClasses?.PortraitImage;
  if (!portrait) return [];
  return [...root.querySelectorAll<HTMLImageElement>(`.${portrait} img`)];
};

const swap = async (img: HTMLImageElement) => {
  const current = img.getAttribute('src') ?? '';
  if (current.startsWith('blob:')) return;
  const appid = appidFromSrc(current);
  if (!appid || !squares.has(appid)) return;
  const url = await blobUrl(appid);
  if (!url || img.getAttribute('src') !== current) return;
  img.setAttribute(ORIGINAL, current);
  img.setAttribute(MARK, String(appid));
  img.removeAttribute('srcset');
  img.src = url;
};

const scan = () => {
  queued = false;
  if (!doc) return;
  for (const img of capsuleImages(doc)) void swap(img);
};

const queueScan = () => {
  if (queued || !doc) return;
  queued = true;
  (doc.defaultView ?? window).requestAnimationFrame(scan);
};

const restoreAll = () => {
  if (!doc) return;
  for (const img of doc.querySelectorAll<HTMLImageElement>(`img[${MARK}]`)) {
    const original = img.getAttribute(ORIGINAL);
    img.removeAttribute(MARK);
    img.removeAttribute(ORIGINAL);
    if (original) img.src = original;
  }
};

/** Show square capsules where a game has one (square capsules on). */
export const startSquareCapsuleSwap = async () => {
  if (observer) return;
  try {
    const list = await call<[owner_id: string], number[]>('list_square_capsules', getCurrentSteamUserId());
    squares = new Set((list ?? []).map(Number));
  } catch (error) {
    log('square capsule list failed', error);
  }
  doc = findSP()?.document ?? null;
  if (!doc?.body) return;
  observer = new MutationObserver(queueScan);
  observer.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
  queueScan();
};

/** Back to Steam's vertical capsules everywhere (square capsules off, or the plugin unloading). */
export const stopSquareCapsuleSwap = () => {
  observer?.disconnect();
  observer = null;
  restoreAll();
  for (const url of urls.values()) void url.then((u) => u && URL.revokeObjectURL(u));
  urls.clear();
  doc = null;
};

/** A game's square capsule was set or removed: show the new one (or Steam's) at once. */
export const squareCapsuleChanged = (appid: number) => {
  void call<[owner_id: string], number[]>('list_square_capsules', getCurrentSteamUserId()).then((list) => {
    squares = new Set((list ?? []).map(Number));
    const old = urls.get(appid);
    urls.delete(appid);
    void old?.then((u) => u && URL.revokeObjectURL(u));
    if (doc) {
      for (const img of doc.querySelectorAll<HTMLImageElement>(`img[${MARK}="${appid}"]`)) {
        const original = img.getAttribute(ORIGINAL);
        img.removeAttribute(MARK);
        img.removeAttribute(ORIGINAL);
        if (original) img.src = original;
      }
      queueScan();
    }
  }).catch(() => undefined);
};
