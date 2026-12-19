import JSX = React.JSX;

declare module '*.svg' {
  const content: string;
  export default content;
}

declare module '*.png' {
  const content: string;
  export default content;
}

declare module '*.jpg' {
  const content: string;
  export default content;
}

declare module '*.scss' {
  const content: string;
  export default content;
}

declare module '*.webm' {
  const content: string;
  export default content;
}

// 100: the fork's square capsule, kept by the plugin beside Steam's own (vertical) capsule.
type eAssetType = 0 | 1 | 2 | 3 | 4 | 100;

type SGDBAssetType = 'grid_p' | 'grid_s' | 'grid_l' | 'hero' | 'logo' | 'icon';

type LogoPinPositions = 'BottomLeft' | 'UpperLeft' | 'CenterCenter' | 'UpperCenter' | 'BottomCenter';

interface LogoPosition {
  pinnedPosition: LogoPinPositions;
  nWidthPct: number;
  nHeightPct: number;
}
