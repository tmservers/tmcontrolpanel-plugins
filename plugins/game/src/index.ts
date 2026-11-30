import {
  GAME_MODE_SCRIPTS,
  definePlugin,
  type ManialinkAnswer,
  type PluginContext,
  type Window,
} from "@tmcontrolpanel/plugin-sdk";
import { gameWindowComponent } from "./ui";
import type {
  GameTab,
  MapsView,
  GameWindowData,
  Pager,
  ScriptOption,
  SettingType,
} from "./types";

interface MapEntry {
  uid: string;
  name: string;
  author: string;
  fileName: string;
}
interface ParamDesc {
  name: string;
  description: string;
  type: SettingType;
}
interface Snapshot {
  maps: MapEntry[];
  currentIndex: number;
  nextIndex: number;
  scriptName: string;
  modeName: string;
  modeDescription: string;
  params: ParamDesc[];
  // Server values as strings, keyed by setting name
  settings: Record<string, string>;
}
interface Session {
  window: Window;
  tab: GameTab;
  // The maps tab shows the rotation or the server's map files
  view: MapsView;
  pages: Record<GameTab | "add", number>;
  filter: string;
  // Rotation index waiting for a second Remove click
  confirmRemove: number | null;
  // Unsaved script setting edits, keyed by setting name
  draft: Map<string, string>;
  status: { text: string; error: boolean } | null;
}

const ICON = "";
const MAP_PAGE_SIZE = 10;
const SETTING_PAGE_SIZE = 8;
const MAX_MAPS = 5000;
const SCRIPT_ENTRY = "script-name";
const FILTER_ENTRY = "map-filter";
const ADD_PAGE_SIZE = 9;
// ParamDescs report ManiaScript type names (int, float, boolean, text)
const SETTING_TYPES: Record<string, SettingType> = {
  boolean: "boolean",
  int: "integer",
  integer: "integer",
  float: "real",
  real: "real",
};

const settingEntry = (index: number) => `setting-${index}`;

function settingType(value: unknown): SettingType {
  return SETTING_TYPES[String(value).toLowerCase()] ?? "text";
}

function asText(value: unknown): string {
  if (typeof value === "boolean") return value ? "true" : "false";
  return value === null || value === undefined ? "" : String(value);
}

// Converts an edited value to the setting's type; undefined when it doesn't parse
export function parseSetting(type: SettingType, raw: string): unknown {
  const value = raw.trim();
  switch (type) {
    case "boolean":
      if (/^(true|1)$/i.test(value)) return true;
      if (/^(false|0)$/i.test(value)) return false;
      return undefined;
    case "integer":
      return /^-?\d+$/.test(value) ? Number.parseInt(value, 10) : undefined;
    case "real": {
      const number = Number(value);
      return value !== "" && Number.isFinite(number) ? number : undefined;
    }
    default:
      return raw;
  }
}

function pager(total: number, page: number, pageSize: number): Pager {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1;
  return {
    page: current,
    pages,
    from,
    to: Math.min(total, current * pageSize),
    total,
    hasPrev: current > 1,
    hasNext: current < pages,
  };
}

// "Trackmania/TM_Rounds_Online.Script.txt" -> "TM_Rounds_Online"
export function shortScriptName(file: string): string {
  return (file.split("/").pop() ?? file).replace(/\.Script\.txt$/i, "");
}

// Built-in scripts first, then the server's own from the file manager
export function scriptOptions(serverScripts: string[]): ScriptOption[] {
  const known = new Set(
    GAME_MODE_SCRIPTS.map((script) => script.file.toLowerCase()),
  );
  const builtIn = GAME_MODE_SCRIPTS.map((script) => ({
    value: script.file,
    label: script.label,
    detail: shortScriptName(script.file),
  }));
  const custom = serverScripts
    .filter((file) => !known.has(file.toLowerCase()))
    .sort((a, b) => a.localeCompare(b))
    .map((file) => ({
      value: file,
      label: shortScriptName(file),
      detail: "Server",
    }));
  return [...builtIn, ...custom];
}

// Map paths from GetMapList and the file manager, compared case- and slash-insensitively
export function mapKey(path: string): string {
  return path.replace(/\\/g, "/").toLowerCase();
}

export function splitMapPath(path: string): { folder: string; file: string } {
  const parts = path.replace(/\\/g, "/").split("/");
  const file = parts.pop() ?? path;
  return { folder: parts.join("/"), file };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class GamePlugin {
  private readonly sessions = new Map<string, Session>();
  private snapshot: Snapshot | null = null;
  // File manager scripts; refreshed at most every 30 s to stay under the rate limit
  private serverScripts: string[] = [];
  private scriptsLoadedAt = -Infinity;
  // Whether the last file manager call worked; hides Add maps without one
  private fileManager = false;
  private serverMaps: string[] = [];

  constructor(private readonly ctx: PluginContext) {
    ctx.command("game", (_args, login) => this.open(login));
    this.admin("open", (login) => this.open(login));
    this.handle("tab-maps", (session) => this.setTab(session, "maps"));
    this.handle("tab-script", (session) => this.setTab(session, "script"));
    this.handle("page-prev", (session) => this.turnPage(session, -1));
    this.handle("page-next", (session) => this.turnPage(session, 1));
    // handle() already keeps the typed entries and redraws
    this.handle("draft", () => {});
    this.handle("refresh", async (session) => {
      await this.load();
      if (session.tab === "maps" && session.view === "add")
        await this.loadServerMaps();
      else await this.loadScripts(true);
      session.status = null;
    });
    this.handle("add-maps", async (session) => {
      await this.loadServerMaps();
      session.view = "add";
      session.pages.add = 1;
      session.status = null;
    });
    this.handle("rotation", (session) => {
      session.view = "rotation";
      session.status = null;
    });
    this.handle("filter", (session, _params, answer) => {
      session.filter = (answer.entries?.[FILTER_ENTRY] ?? "").trim();
      session.pages.add = 1;
      session.status = null;
    });
    this.handle("add-{index}", (session, params) =>
      this.addMap(session, params.index, false),
    );
    this.handle("insert-{index}", (session, params) =>
      this.addMap(session, params.index, true),
    );
    this.handle("remove-{index}", (session, params, _answer, confirm) =>
      this.removeMap(session, params.index, confirm),
    );
    this.handle("skip", (session) =>
      this.run(session, "Skipped to the next map", () =>
        ctx.gbx.call("NextMap"),
      ),
    );
    this.handle("restart", (session) =>
      this.run(session, "Restarting the map", () => ctx.gbx.call("RestartMap")),
    );
    this.handle("jump-{index}", (session, params) =>
      this.jump(session, params.index),
    );
    this.handle("next-{index}", (session, params) =>
      this.setNext(session, params.index),
    );
    this.handle("set-script", (session, _params, answer) =>
      this.setScript(session, answer),
    );
    this.handle("toggle-{index}", (session, params) =>
      this.toggle(session, params.index),
    );
    this.handle("save", (session) => this.save(session));
    this.handle("discard", (session) => {
      session.draft.clear();
      session.status = { text: "Changes discarded", error: false };
    });

    ctx.on("beginMap", () => this.refreshAll());
    ctx.on("modeChange", () => this.refreshAll());
    ctx.on("playerDisconnect", (login) => this.close(login));
  }

  start() {
    this.ctx.ui.addButton({
      name: "game",
      icon: ICON,
      type: "text",
      action: "open",
      adminOnly: true,
    });
  }

  // Every action re-checks admin rights: anyone can send any action
  private admin(
    action: string,
    run: (login: string, params: Record<string, string>) => unknown,
  ) {
    this.ctx.action(action, async (answer, params) => {
      if (!(await this.ctx.players.isAdmin(answer.login))) return;
      await run(answer.login, params ?? {});
    });
  }

  // Window actions: keep the admin's typed values, run the action, then redraw
  private handle(
    action: string,
    run: (
      session: Session,
      params: Record<string, string>,
      answer: ManialinkAnswer,
      // Rotation index of a Remove awaiting confirmation; any action clears it
      confirm: number | null,
    ) => unknown,
  ) {
    this.ctx.action(action, async (answer, params) => {
      const session = this.sessions.get(answer.login);
      if (!session || !(await this.ctx.players.isAdmin(answer.login))) return;
      this.keepEntries(session, answer.entries ?? {});
      const confirm = session.confirmRemove;
      session.confirmRemove = null;
      try {
        await run(session, params ?? {}, answer, confirm);
      } catch (error) {
        session.status = { text: errorText(error), error: true };
      }
      this.render(answer.login);
    });
  }

  private async open(login: string) {
    if (!(await this.ctx.players.isAdmin(login))) return;
    if (this.sessions.has(login)) return;
    await this.load();
    await this.loadScripts();
    const window = this.ctx.ui.window({
      id: "game",
      component: gameWindowComponent,
      title: "Game",
      login,
      size: { x: 140, y: 81 },
      data: null,
      onClose: () => this.sessions.delete(login),
    });
    // Start on the page that holds the current map
    const current = Math.max(0, this.snapshot?.currentIndex ?? 0);
    this.sessions.set(login, {
      window,
      tab: "maps",
      view: "rotation",
      pages: {
        maps: Math.floor(current / MAP_PAGE_SIZE) + 1,
        script: 1,
        add: 1,
      },
      filter: "",
      confirmRemove: null,
      draft: new Map(),
      status: null,
    });
    this.render(login);
  }

  private close(login: string) {
    this.sessions.get(login)?.window.destroy();
    this.sessions.delete(login);
  }

  // Servers without a file manager just get the built-in list
  private async loadScripts(force = false) {
    const now = Date.now();
    if (!force && now - this.scriptsLoadedAt < 30_000) return;
    this.scriptsLoadedAt = now;
    try {
      this.serverScripts = await this.ctx.files.scripts();
      this.fileManager = true;
    } catch {
      this.serverScripts = [];
      this.fileManager = false;
    }
  }

  private async loadServerMaps() {
    try {
      this.serverMaps = await this.ctx.files.maps();
      this.fileManager = true;
    } catch (error) {
      this.fileManager = false;
      throw error;
    }
  }

  private async load() {
    const gbx = this.ctx.gbx;
    const [maps, currentIndex, nextIndex, script, info, settings] =
      await Promise.all([
        gbx
          .call<Record<string, unknown>[]>("GetMapList", MAX_MAPS, 0)
          .catch(() => []),
        gbx.call<number>("GetCurrentMapIndex").catch(() => -1),
        gbx.call<number>("GetNextMapIndex").catch(() => -1),
        gbx
          .call<{ CurrentValue?: string; NextValue?: string }>("GetScriptName")
          .catch(() => null),
        gbx
          .call<Record<string, unknown>>("GetModeScriptInfo")
          .catch(() => null),
        gbx
          .call<Record<string, unknown>>("GetModeScriptSettings")
          .catch(() => ({})),
      ]);
    const params = Array.isArray(info?.ParamDescs)
      ? (info.ParamDescs as Record<string, unknown>[])
      : [];
    this.snapshot = {
      maps: maps.map((map) => ({
        uid: String(map.UId ?? ""),
        name: String(map.Name ?? ""),
        author: String(map.AuthorNickname || map.Author || ""),
        fileName: String(map.FileName ?? ""),
      })),
      currentIndex,
      nextIndex,
      scriptName: script?.NextValue || script?.CurrentValue || "",
      modeName: String(info?.Name ?? ""),
      modeDescription: String(info?.Description ?? ""),
      params: params.map((param) => ({
        name: String(param.Name ?? ""),
        description: String(param.Desc ?? ""),
        type: settingType(param.Type),
      })),
      settings: Object.fromEntries(
        Object.entries(settings ?? {}).map(([name, value]) => [
          name,
          asText(value),
        ]),
      ),
    };
  }

  private async refreshAll() {
    if (this.sessions.size === 0) return;
    await this.load();
    const names = new Set(this.snapshot!.params.map((param) => param.name));
    for (const [login, session] of this.sessions) {
      // A new mode can drop settings that are still in a draft
      for (const name of session.draft.keys())
        if (!names.has(name)) session.draft.delete(name);
      this.render(login);
    }
  }

  // Entries come back with every action; remember edits so a redraw doesn't lose them
  private keepEntries(session: Session, entries: Record<string, string>) {
    const snapshot = this.snapshot;
    if (!snapshot) return;
    snapshot.params.forEach((param, index) => {
      const value = entries[settingEntry(index)];
      if (value === undefined || param.type === "boolean") return;
      if (value === (snapshot.settings[param.name] ?? ""))
        session.draft.delete(param.name);
      else session.draft.set(param.name, value);
    });
  }

  private setTab(session: Session, tab: GameTab) {
    session.tab = tab;
    session.status = null;
  }

  private turnPage(session: Session, delta: number) {
    const key =
      session.tab === "maps" && session.view === "add" ? "add" : session.tab;
    session.pages[key] += delta;
    session.status = null;
  }

  private async run(
    session: Session,
    message: string,
    call: () => Promise<unknown>,
  ) {
    await call();
    session.status = { text: message, error: false };
  }

  private mapAt(index: string): MapEntry {
    const map = this.snapshot?.maps[Number(index)];
    if (!map)
      throw new Error(
        "That map is no longer in the list. Refresh and try again.",
      );
    return map;
  }

  private async jump(session: Session, index: string) {
    const map = this.mapAt(index);
    await this.ctx.gbx.call("JumpToMapIdent", map.uid);
    session.status = { text: `Jumping to ${map.name}`, error: false };
  }

  private async setNext(session: Session, index: string) {
    const map = this.mapAt(index);
    await this.ctx.gbx.call("SetNextMapIdent", map.uid);
    session.status = { text: `Next map set to ${map.name}`, error: false };
    await this.load();
  }

  private async addMap(session: Session, index: string, next: boolean) {
    const file = this.serverMaps[Number(index)];
    if (!file) throw new Error("That file is gone. Refresh and try again.");
    const { file: name } = splitMapPath(file);
    if (next) await this.ctx.gbx.call("InsertMap", file);
    else await this.ctx.gbx.call("AddMap", file);
    session.status = {
      text: next
        ? `${name} plays after the current map`
        : `Added ${name} to the end of the rotation`,
      error: false,
    };
    await this.load();
  }

  // The first click asks for confirmation, the second removes
  private async removeMap(
    session: Session,
    index: string,
    confirm: number | null,
  ) {
    const position = Number(index);
    const map = this.mapAt(index);
    if (position === this.snapshot?.currentIndex)
      throw new Error("The current map can't be removed. Skip it first.");
    if (confirm !== position) {
      session.confirmRemove = position;
      session.status = {
        text: `Click Confirm to remove ${map.name}`,
        error: false,
      };
      return;
    }
    await this.ctx.gbx.call("RemoveMap", map.fileName);
    session.status = { text: `Removed ${map.name}`, error: false };
    await this.load();
  }

  private async setScript(session: Session, answer: ManialinkAnswer) {
    const script = (answer.entries?.[SCRIPT_ENTRY] ?? "").trim();
    if (!script) {
      session.status = { text: "Pick a script first", error: true };
      return;
    }
    await this.ctx.server.setScriptName(script);
    session.status = {
      text: `Script set to ${script}. It loads with the next map.`,
      error: false,
    };
    await this.load();
  }

  private toggle(session: Session, index: string) {
    const param = this.snapshot?.params[Number(index)];
    if (!param || param.type !== "boolean") return;
    const server = this.snapshot!.settings[param.name] ?? "false";
    const current = session.draft.get(param.name) ?? server;
    const next = parseSetting("boolean", current) === true ? "false" : "true";
    if (next === server) session.draft.delete(param.name);
    else session.draft.set(param.name, next);
    session.status = null;
  }

  private async save(session: Session) {
    const snapshot = this.snapshot;
    if (!snapshot || session.draft.size === 0) {
      session.status = { text: "Nothing to save", error: false };
      return;
    }
    const changes: Record<string, unknown> = {};
    for (const param of snapshot.params) {
      const raw = session.draft.get(param.name);
      if (raw === undefined) continue;
      const value = parseSetting(param.type, raw);
      if (value === undefined) {
        const kind =
          param.type === "integer"
            ? "a whole number"
            : param.type === "real"
              ? "a number"
              : "true or false";
        session.status = {
          text: `${param.name} must be ${kind}. Nothing was saved.`,
          error: true,
        };
        return;
      }
      changes[param.name] = value;
    }
    await this.ctx.gbx.call("SetModeScriptSettings", changes);
    const count = Object.keys(changes).length;
    session.draft.clear();
    await this.load();
    session.status = {
      text: `Saved ${count} setting${count === 1 ? "" : "s"}`,
      error: false,
    };
  }

  private render(login: string) {
    const session = this.sessions.get(login);
    if (!session) return;
    session.window.setData(this.windowData(session));
    session.window.display();
  }

  // Public so tests can check the data without parsing manialinks
  windowData(session: Session): GameWindowData {
    const snapshot = this.snapshot ?? {
      maps: [],
      currentIndex: -1,
      nextIndex: -1,
      scriptName: "",
      modeName: "",
      modeDescription: "",
      params: [],
      settings: {},
    };
    const prefix = this.ctx.ui.actionPrefix();
    const action = (name: string) => this.ctx.ui.action(name).name;

    const maps = pager(snapshot.maps.length, session.pages.maps, MAP_PAGE_SIZE);
    const script = pager(
      snapshot.params.length,
      session.pages.script,
      SETTING_PAGE_SIZE,
    );
    const inRotation = new Set(
      snapshot.maps.map((map) => mapKey(map.fileName)),
    );
    const filter = session.filter.toLowerCase();
    const files = this.serverMaps
      .map((path, index) => ({ path, index }))
      .filter(({ path }) => !filter || path.toLowerCase().includes(filter));
    const add = pager(files.length, session.pages.add, ADD_PAGE_SIZE);
    // Remember clamped pages so Prev works after a list shrinks
    session.pages = { maps: maps.page, script: script.page, add: add.page };
    const addStart = (add.page - 1) * ADD_PAGE_SIZE;

    const mapStart = (maps.page - 1) * MAP_PAGE_SIZE;
    const settingStart = (script.page - 1) * SETTING_PAGE_SIZE;

    return {
      tab: session.tab,
      view: session.view,
      fileManager: this.fileManager,
      status: session.status,
      overview: {
        scriptName: snapshot.scriptName,
        scriptOptions: scriptOptions(this.serverScripts),
        currentMap: snapshot.maps[snapshot.currentIndex]?.name ?? "-",
        nextMap: snapshot.maps[snapshot.nextIndex]?.name ?? "-",
      },
      maps: {
        ...maps,
        rows: snapshot.maps
          .slice(mapStart, mapStart + MAP_PAGE_SIZE)
          .map((map, offset) => {
            const index = mapStart + offset;
            return {
              number: index + 1,
              name: map.name,
              author: map.author,
              current: index === snapshot.currentIndex,
              next: index === snapshot.nextIndex,
              jumpAction: `${prefix}jump-${index}`,
              nextAction: `${prefix}next-${index}`,
              removeAction: `${prefix}remove-${index}`,
              removeConfirm: session.confirmRemove === index,
            };
          }),
      },
      addMaps: {
        ...add,
        filter: session.filter,
        rows: files
          .slice(addStart, addStart + ADD_PAGE_SIZE)
          .map(({ path, index }) => ({
            ...splitMapPath(path),
            inRotation: inRotation.has(mapKey(path)),
            addAction: `${prefix}add-${index}`,
            insertAction: `${prefix}insert-${index}`,
          })),
      },
      script: {
        ...script,
        name: snapshot.modeName,
        description: snapshot.modeDescription,
        pending: session.draft.size,
        rows: snapshot.params
          .slice(settingStart, settingStart + SETTING_PAGE_SIZE)
          .map((param, offset) => {
            const index = settingStart + offset;
            const draft = session.draft.get(param.name);
            const value = draft ?? snapshot.settings[param.name] ?? "";
            return {
              name: param.name,
              description: param.description,
              type: param.type,
              value,
              changed: draft !== undefined,
              invalid:
                draft !== undefined &&
                parseSetting(param.type, draft) === undefined,
              entry: settingEntry(index),
              toggleAction:
                param.type === "boolean" ? `${prefix}toggle-${index}` : null,
            };
          }),
      },
      entries: { scriptName: SCRIPT_ENTRY, mapFilter: FILTER_ENTRY },
      actions: {
        mapsTab: action("tab-maps"),
        scriptTab: action("tab-script"),
        prev: action("page-prev"),
        next: action("page-next"),
        refresh: action("refresh"),
        skip: action("skip"),
        restart: action("restart"),
        applyScriptName: action("set-script"),
        save: action("save"),
        discard: action("discard"),
        addMaps: action("add-maps"),
        rotation: action("rotation"),
        filter: action("filter"),
        draft: action("draft"),
      },
    };
  }
}

export default definePlugin({
  create: (ctx) => new GamePlugin(ctx),
});
