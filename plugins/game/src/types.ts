export type GameTab = "maps" | "script";
export type MapsView = "rotation" | "add";

export interface ScriptOption {
  value: string;
  label: string;
  detail: string;
}
export type SettingType = "boolean" | "integer" | "real" | "text";

export interface Pager {
  page: number;
  pages: number;
  from: number;
  to: number;
  total: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export interface GameMapRow {
  // 1-based position in the map list
  number: number;
  name: string;
  author: string;
  current: boolean;
  next: boolean;
  jumpAction: string;
  nextAction: string;
  removeAction: string;
  // The first Remove click was made; the button now reads Confirm
  removeConfirm: boolean;
}

export interface AddMapRow {
  folder: string;
  file: string;
  inRotation: boolean;
  addAction: string;
  insertAction: string;
}

export interface GameSettingRow {
  name: string;
  description: string;
  type: SettingType;
  // Draft value when the admin edited it, else the server's value
  value: string;
  changed: boolean;
  // The draft value doesn't parse as the setting's type
  invalid: boolean;
  // Entry name for text, integer and real settings
  entry: string;
  // Flips a boolean setting in the draft; null for other types
  toggleAction: string | null;
}

export interface GameWindowData {
  tab: GameTab;
  view: MapsView;
  // The server has a working file manager (Add maps is hidden otherwise)
  fileManager: boolean;
  status: { text: string; error: boolean } | null;
  overview: {
    scriptName: string;
    scriptOptions: ScriptOption[];
    currentMap: string;
    nextMap: string;
  };
  maps: Pager & { rows: GameMapRow[] };
  addMaps: Pager & { rows: AddMapRow[]; filter: string };
  script: Pager & {
    name: string;
    description: string;
    rows: GameSettingRow[];
    // Settings changed in the draft and not saved yet
    pending: number;
  };
  // Entry name of the script select
  entries: { scriptName: string; mapFilter: string };
  actions: {
    mapsTab: string;
    scriptTab: string;
    prev: string;
    next: string;
    refresh: string;
    skip: string;
    restart: string;
    applyScriptName: string;
    save: string;
    discard: string;
    addMaps: string;
    rotation: string;
    filter: string;
    // Fired by the client when an edited setting loses focus
    draft: string;
  };
}
