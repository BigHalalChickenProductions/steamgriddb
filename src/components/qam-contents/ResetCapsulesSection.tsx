import { FC, useState } from 'react';
import { ButtonItem, ConfirmModal, PanelSection, PanelSectionRow, showModal } from '@decky/ui';
import { call, toaster } from '@decky/api';

import getCurrentSteamUserId from '../../utils/getCurrentSteamUserId';
import { squareCapsuleChanged } from '../../patches/squareCapsuleSwap';

/** Steam's custom capsule asset type (the vertical capsule). */
const CAPSULE = 0;

/**
 * Puts every game's capsule back to the one it came with: each custom vertical capsule is cleared through Steam (so
 * its library updates at once), and, if asked, every square capsule from the Square tab is deleted. Other artwork
 * (wide capsules, heroes, logos, icons) is left alone.
 */
const resetCapsules = async (squaresToo: boolean, onProgress: (done: number, total: number) => void) => {
  const owner = getCurrentSteamUserId();
  const custom = (await call<[owner_id: string], number[]>('list_custom_capsules', owner)) ?? [];
  const squares = squaresToo ? (await call<[owner_id: string], number[]>('list_square_capsules', owner)) ?? [] : [];
  const total = custom.length + squares.length;
  let done = 0;
  let failed = 0;
  for (const appid of custom) {
    try {
      await SteamClient.Apps.ClearCustomArtworkForApp(appid, CAPSULE);
    } catch {
      failed++;
    }
    onProgress(++done, total);
  }
  for (const appid of squares) {
    try {
      await call('clear_square_capsule', appid, owner);
      squareCapsuleChanged(appid);
    } catch {
      failed++;
    }
    onProgress(++done, total);
  }
  return { custom: custom.length, squares: squares.length, failed };
};

const ResetCapsulesSection: FC = () => {
  const [progress, setProgress] = useState<string | null>(null);

  const run = (squaresToo: boolean) => {
    showModal(
      <ConfirmModal
        strTitle={squaresToo ? 'Reset all capsules?' : 'Reset all vertical capsules?'}
        strDescription={squaresToo
          ? 'Every game goes back to the capsule it came with, and every square capsule you set is deleted. This can\'t be undone.'
          : 'Every game goes back to the vertical capsule it came with. Your square capsules stay. This can\'t be undone.'}
        strOKButtonText="Reset"
        bDestructiveWarning
        onOK={async () => {
          setProgress('Resetting…');
          const res = await resetCapsules(squaresToo, (done, total) => setProgress(`Resetting… ${done} of ${total}`));
          setProgress(null);
          toaster.toast({
            title: 'Shattered Grid',
            body: res.custom + res.squares === 0
              ? 'No custom capsules to reset.'
              : `Reset ${res.custom} capsule${res.custom === 1 ? '' : 's'}${squaresToo ? ` and removed ${res.squares} square${res.squares === 1 ? '' : 's'}` : ''}${res.failed ? ` (${res.failed} failed)` : ''}.`,
          });
        }}
      />
    );
  };

  return (
    <PanelSection title="Reset">
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={!!progress} onClick={() => run(false)} description="Back to each game's own vertical capsule. Square capsules stay.">
          {progress ?? 'Reset vertical capsules'}
        </ButtonItem>
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={!!progress} onClick={() => run(true)} description="Vertical capsules back to default, and every square capsule removed.">
          Reset all capsules
        </ButtonItem>
      </PanelSectionRow>
    </PanelSection>
  );
};

export default ResetCapsulesSection;
