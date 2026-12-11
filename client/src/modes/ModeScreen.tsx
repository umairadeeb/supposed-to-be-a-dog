import type { ComponentType } from 'react';
import type { ModeId } from '../../../shared/modes';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Shell } from '../components/ui/Shell';
import { useGame } from '../app/GameProvider';
import { SkribblDisplay, SkribblPlayer } from './skribbl/SkribblScreens';
import { ChainDisplay, ChainPlayer } from './chain/ChainScreens';

export interface ModeScreens {
  Player: ComponentType;
  Display: ComponentType;
}

// Each mode adds its screens here when it lands.
export const MODE_SCREENS: Partial<Record<ModeId, ModeScreens>> = {
  skribbl: { Player: SkribblPlayer, Display: SkribblDisplay },
  chain: { Player: ChainPlayer, Display: ChainDisplay }
};

/** The in-game screen for any mode other than drawful (which has its own phase screens). */
export function ModeScreen({ display = false }: { display?: boolean }): React.JSX.Element {
  const { snapshot } = useGame();
  const screens = snapshot?.modeId ? MODE_SCREENS[snapshot.modeId] : undefined;
  if (screens) {
    const Screen = display ? screens.Display : screens.Player;
    return <Screen />;
  }
  return (
    <Shell title="Game">
      <GlassPanel>
        <p className="muted">This game mode has no screen in this version.</p>
      </GlassPanel>
    </Shell>
  );
}
