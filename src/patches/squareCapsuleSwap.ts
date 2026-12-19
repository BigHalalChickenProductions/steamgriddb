import { findSP, libraryAssetImageClasses } from '@decky/ui';
import { call } from '@decky/api';

import getCurrentSteamUserId from '../utils/getCurrentSteamUserId';
import log from '../utils/log';

/*
  Two capsules per game. Steam's own capsule slot keeps the vertical capsule; a square one (the "Square" tab) is
  saved by the plugin beside it, in Steam's grid folder as <appid>_square.png. While square capsules are on, every
  capsule picture on screen (Library and Home) whose game has a square one is covered by it: a picture of our own laid
  over Steam's, which is never changed. (Changing Steam's picture itself made it flip back and forth, Steam putting
  its own back on every redraw.) Turned off, the covers are taken away.
*/

const COVER = 'shgrid-square-cover';
const ATTR = 'data-shgrid-square';

let squares = new Set<number>();
const urls = new Map<number, Promise<string | null>>();
const ready = new Map<number, string>();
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
        const u = URL.createObjectURL(new Blob([bytes]));
        ready.set(appid, u);
        return u;
      } catch (error) {
        log('square capsule read failed', appid, error);
        return null;
      }
    })();
    urls.set(appid, url);
  }
  return url;
};

const ensureStyle = () => {
  if (!doc || doc.getElementById('shgrid-square-style')) return;
  const style = doc.createElement('style');
  style.id = 'shgrid-square-style';
  style.textContent = `.${COVER}{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;z-index:1;border-radius:inherit}`;
  doc.head.appendChild(style);
};

/** One capsule box: covered with the game's square when it has one; a stale or wrong cover removed. */
const coverBox = (box: HTMLElement) => {
  const img = box.querySelector<HTMLImageElement>(`img:not(.${COVER})`);
  const appid = img ? appidFromSrc(img.getAttribute('src') ?? '') : 0;
  let cover = box.querySelector<HTMLImageElement>(`:scope > img.${COVER}`);
  if (!appid || !squares.has(appid)) {
    cover?.remove();
    return;
  }
  const url = ready.get(appid);
  if (!url) {
    void blobUrl(appid).then((u) => u && queueScan());
    return;
  }
  if (cover && cover.getAttribute(ATTR) === String(appid) && cover.src === url) return;
  if (!cover) {
    cover = doc!.createElement('img');
    cover.className = COVER;
    cover.alt = '';
    if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
    box.appendChild(cover);
  }
  cover.setAttribute(ATTR, String(appid));
  cover.src = url;
};

const scan = () => {
  queued = false;
  const portrait = libraryAssetImageClasses?.PortraitImage;
  if (!doc || !portrait) return;
  for (const box of doc.querySelectorAll<HTMLElement>(`.${portrait}`)) coverBox(box);
};

const queueScan = () => {
  if (queued || !doc) return;
  queued = true;
  (doc.defaultView ?? window).requestAnimationFrame(scan);
};

const removeCovers = () => {
  doc?.querySelectorAll(`img.${COVER}`).forEach((el) => el.remove());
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
  ensureStyle();
  // Our own covers are added under the boxes; changes to them alone don't start another pass.
  observer = new MutationObserver((records) => {
    if (records.some((r) => !(r.target instanceof HTMLElement && r.target.classList.contains(COVER))
      && !(r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every((n) => n instanceof HTMLElement && n.classList.contains(COVER))))) {
      queueScan();
    }
  });
  observer.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
  queueScan();
};

/** Back to Steam's vertical capsules everywhere (square capsules off, or the plugin unloading). */
export const stopSquareCapsuleSwap = () => {
  observer?.disconnect();
  observer = null;
  removeCovers();
  for (const u of ready.values()) URL.revokeObjectURL(u);
  ready.clear();
  urls.clear();
  doc = null;
};

/** A game's square capsule was set or removed: show the new one (or Steam's) at once. */
export const squareCapsuleChanged = (appid: number) => {
  void call<[owner_id: string], number[]>('list_square_capsules', getCurrentSteamUserId()).then((list) => {
    squares = new Set((list ?? []).map(Number));
    const old = ready.get(appid);
    ready.delete(appid);
    urls.delete(appid);
    if (old) URL.revokeObjectURL(old);
    queueScan();
  }).catch(() => undefined);
};
