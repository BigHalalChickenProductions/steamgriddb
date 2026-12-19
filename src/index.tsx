import { definePlugin, quickAccessMenuClasses } from '@decky/ui';
import { call, routerHook, toaster } from '@decky/api';
import { checkForUpdate } from './utils/updater';

import QuickAccessSettings from './components/qam-contents/QuickAccessSettings';
import MenuIcon from './components/Icons/MenuIcon';
import { SGDBProvider } from './hooks/useSGDB';
import { SettingsProvider } from './hooks/useSettings';
import SGDBPage from './components/plugin-pages/SGDBPage';
import contextMenuPatch, { LibraryContextMenu } from './patches/contextMenuPatch';
import { removeSquareLibraryPatch, addSquareLibraryPatch } from './patches/squareLibraryPatch';
import { removeHomePatch, addHomePatch } from './patches/homePatch';
import { addCapsuleGlowPatch } from './patches/capsuleGlowPatch';
import { removeStyles } from './utils/styleInjector';
import { startSquareCapsuleSwap, stopSquareCapsuleSwap } from './patches/squareCapsuleSwap';

export default definePlugin(() => {
  const getSetting = async (key: string, fallback: any): Promise<any> => {
    return await call('get_setting', key, fallback);
  };

  routerHook.addRoute('/shattered-grid/:appid/:assetType?', () => (
    <SettingsProvider>
      <SGDBProvider>
        <SGDBPage />
      </SGDBProvider>
    </SettingsProvider>
  ), {
    exact: true,
  });

  let menuPatches: ReturnType<typeof contextMenuPatch> | undefined;
  try {
    menuPatches = contextMenuPatch(LibraryContextMenu);
  } catch (error) {
    // Fork: a menu patch that fails must not take the whole plugin down.
    console.error('[SteamGridDB] context menu patch failed', error);
  }

  Promise.all([
    getSetting('squares', false),
    getSetting('uniform_featured', false),
  ]).then(([squares, uniformFeatured]: [boolean, boolean]) => {
    if (squares || uniformFeatured) {
      // Fork: each style patch on its own, so one that no longer fits Steam can't stop the others.
      if (squares) {
        try {
          addSquareLibraryPatch(true);
        } catch (error) {
          console.error('[SteamGridDB] square library patch failed', error);
        }
        void startSquareCapsuleSwap().catch((error) => console.error('[SteamGridDB] square capsules failed', error));
      }
      try {
        addHomePatch(true, squares, uniformFeatured);
      } catch (error) {
        console.error('[SteamGridDB] home patch failed', error);
      }
    }
  });

  // Shattered Grid's own updates (its GitHub releases): a note when a newer one is out; install it from the panel.
  setTimeout(() => {
    void checkForUpdate().then((state) => {
      if (state.status === 'available') {
        toaster.toast({ title: 'Shattered Grid', body: `Version ${state.release.version} is out. Install it from Shattered Grid's panel.` });
      }
    });
  }, 15000);

  getSetting('capsule_glow_amount', 100).then((amount) => {
    try {
      addCapsuleGlowPatch(parseInt(amount, 10));
    } catch (error) {
      console.error('[SteamGridDB] capsule glow patch failed', error);
    }
  });

  return {
    title: <div className={quickAccessMenuClasses.Title}>Shattered Grid</div>,
    content: <SettingsProvider><QuickAccessSettings /></SettingsProvider>,
    icon: <MenuIcon />,
    onDismount() {
      routerHook.removeRoute('/shattered-grid/:appid/:assetType?');
      menuPatches?.unpatch();

      removeSquareLibraryPatch(true);
      stopSquareCapsuleSwap();
      removeHomePatch(true);

      removeStyles(
        'sgdb-square-capsules-library',
        'sgdb-square-capsules-home',
        'sgdb-capsule-glow',
        'sgdb-carousel-logo'
      );
    },
  };
});
