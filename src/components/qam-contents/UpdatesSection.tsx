import { FC, useCallback, useEffect, useState } from 'react';
import { ButtonItem, PanelSection, PanelSectionRow, Field } from '@decky/ui';

import { checkForUpdate, installUpdate, UpdateState } from '../../utils/updater';

/** Shattered Grid's own updates: the installed version, a check, and an install button when a newer release is out. */
const UpdatesSection: FC = () => {
  const [state, setState] = useState<UpdateState | null>(null);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    setState(await checkForUpdate());
    setChecking(false);
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  const status = checking
    ? 'Checking…'
    : !state
      ? ''
      : state.status === 'available'
        ? `Version ${state.release.version} is out`
        : state.status === 'upToDate'
          ? 'Up to date'
          : 'Could not check (offline?)';

  return (
    <PanelSection title="Updates">
      <PanelSectionRow>
        <Field label="Installed" bottomSeparator="none">{state?.current ?? '…'}</Field>
      </PanelSectionRow>
      <PanelSectionRow>
        <Field label={status} bottomSeparator="none" />
      </PanelSectionRow>
      {state?.status === 'available' && (
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            disabled={installing}
            onClick={async () => {
              setInstalling(true);
              const ok = await installUpdate(state.release);
              setInstalling(false);
              if (!ok) setState({ status: 'error', current: state.current });
            }}
          >
            {installing ? 'Installing…' : `Install ${state.release.version}`}
          </ButtonItem>
        </PanelSectionRow>
      )}
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={checking} onClick={check}>
          Check for updates
        </ButtonItem>
      </PanelSectionRow>
    </PanelSection>
  );
};

export default UpdatesSection;
