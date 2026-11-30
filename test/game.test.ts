import { describe, expect, it } from "vitest";
import { createHarness, firstPartyPackage, player } from "./fakes/harness";

const maps = Array.from({ length: 12 }, (_, i) => ({
  UId: `uid-${i}`,
  Name: `Map ${i}`,
  Author: `author${i}`,
  AuthorNickname: `Author ${i}`,
  FileName: `Campaign/Map${i}.Map.Gbx`,
}));
const params = [
  {
    Name: "S_PointsLimit",
    Desc: "Points limit",
    Type: "int",
    Default: 100,
  },
  { Name: "S_Ratio", Desc: "Ratio", Type: "float", Default: 1.5 },
  { Name: "S_UseClans", Desc: "Use clans", Type: "boolean", Default: false },
  { Name: "S_Title", Desc: "Title", Type: "text", Default: "" },
  ...Array.from({ length: 6 }, (_, i) => ({
    Name: `S_Extra${i}`,
    Desc: `Extra ${i}`,
    Type: "int",
    Default: 0,
  })),
  { Name: "S_Late", Desc: "Late setting", Type: "int", Default: 0 },
].slice(0, 10);
const settings: Record<string, unknown> = {
  S_PointsLimit: 100,
  S_Ratio: 1.5,
  S_UseClans: false,
  S_Title: "Hello",
  S_Extra0: 0,
  S_Extra1: 0,
  S_Extra2: 0,
  S_Extra3: 0,
  S_Extra4: 0,
  S_Extra5: 0,
};
// Indexes in the fixture
const LIMIT = 0;
const CLANS = 2;
const SCRIPT = "Trackmania/TM_Cup_Online.Script.txt";

async function setup() {
  return createHarness({
    players: [player("admin"), player("p1")],
    configure: (session) =>
      session
        .respond("GetMapList", maps)
        .respond("GetCurrentMapIndex", 0)
        .respond("GetNextMapIndex", 1)
        .respond("GetScriptName", {
          CurrentValue: "Trackmania/TM_Rounds_Online.Script.txt",
          NextValue: "Trackmania/TM_Rounds_Online.Script.txt",
        })
        .respond("GetModeScriptInfo", {
          Name: "Rounds",
          Description: "Rounds mode",
          ParamDescs: params,
        })
        .respond("GetModeScriptSettings", settings),
    packages: [{ bytes: await firstPartyPackage("game") }],
    systemCommands: {
      isAdmin: async (_serverId: string, login: string) => login === "admin",
      checkDatabase: async () => {},
      checkRedis: async () => {},
    },
  });
}
type H = Awaited<ReturnType<typeof setup>>;

const calls = (h: H, method: string) => h.session.callsTo(method);
const windowXml = (h: H) => h.session.lastManialink("plg.game.game");
const entry = (name: string, value: string) => ({ Name: name, Value: value });

async function openScriptTab(h: H) {
  await h.chat("admin", "/game");
  await h.click("admin", "game:tab-script");
}

describe("Game plugin", () => {
  it("adds an admin-only button and opens /game for admins only", async () => {
    const h = await setup();
    expect(h.session.lastManialink("action-group-widget")).toContain(
      'action="game:open"',
    );
    await h.chat("p1", "/game");
    expect(windowXml(h)).toBeNull();
    await h.chat("admin", "/game");
    expect(windowXml(h)).toContain("Map 0");

    await h.click("p1", "game:jump-0");
    expect(calls(h, "JumpToMapIdent")).toHaveLength(0);
  });

  it("ignores admin actions from a non-admin who has no window", async () => {
    const h = await setup();
    await h.click("p1", "game:open");
    expect(windowXml(h)).toBeNull();
    await h.click("p1", "game:skip");
    expect(calls(h, "NextMap")).toHaveLength(0);
  });

  it("jumps to and queues the map of the clicked row", async () => {
    const h = await setup();
    await h.chat("admin", "/game");
    await h.click("admin", "game:jump-3");
    expect(calls(h, "JumpToMapIdent").map((c) => c.params)).toEqual([
      ["uid-3"],
    ]);
    await h.click("admin", "game:next-5");
    expect(calls(h, "SetNextMapIdent").map((c) => c.params)).toEqual([
      ["uid-5"],
    ]);
  });

  it("skips and restarts the map", async () => {
    const h = await setup();
    await h.chat("admin", "/game");
    await h.click("admin", "game:skip");
    await h.click("admin", "game:restart");
    expect(calls(h, "NextMap")).toHaveLength(1);
    expect(calls(h, "RestartMap")).toHaveLength(1);
  });

  it("sets the mode script from the select and ignores an empty value", async () => {
    const h = await setup();
    await h.chat("admin", "/game");
    await h.click("admin", "game:set-script", [entry("script-name", SCRIPT)]);
    expect(calls(h, "SetScriptName").map((c) => c.params)).toEqual([[SCRIPT]]);

    await h.click("admin", "game:set-script", [entry("script-name", "")]);
    expect(calls(h, "SetScriptName")).toHaveLength(1);
  });

  it("saves only changed settings with typed values", async () => {
    const h = await setup();
    await openScriptTab(h);
    expect(windowXml(h)).toContain("S_PointsLimit");
    await h.click("admin", `game:toggle-${CLANS}`);
    await h.click("admin", "game:save", [entry(`setting-${LIMIT}`, "150")]);
    const saves = calls(h, "SetModeScriptSettings");
    expect(saves).toHaveLength(1);
    expect(saves[0].params).toEqual([{ S_PointsLimit: 150, S_UseClans: true }]);
  });

  it("marks an edit unsaved when the client sends the draft", async () => {
    const h = await setup();
    await openScriptTab(h);
    expect(windowXml(h)).toContain("game-setting");
    await h.click("admin", "game:draft", [entry(`setting-${LIMIT}`, "150")]);
    expect(windowXml(h)).toContain("1 change");
    expect(calls(h, "SetModeScriptSettings")).toHaveLength(0);
  });

  it("rejects a non-integer value without saving", async () => {
    const h = await setup();
    await openScriptTab(h);
    await h.click("admin", "game:save", [entry(`setting-${LIMIT}`, "1.5")]);
    expect(calls(h, "SetModeScriptSettings")).toHaveLength(0);
    expect(windowXml(h)).toContain("must be a whole number");
  });

  it("discards the draft so a later save sends nothing", async () => {
    const h = await setup();
    await openScriptTab(h);
    await h.click("admin", `game:toggle-${CLANS}`);
    await h.click("admin", "game:discard");
    await h.click("admin", "game:save");
    expect(calls(h, "SetModeScriptSettings")).toHaveLength(0);
  });

  it("keeps a draft across settings pages", async () => {
    const h = await setup();
    await openScriptTab(h);
    await h.click("admin", "game:page-next", [
      entry(`setting-${LIMIT}`, "150"),
    ]);
    expect(windowXml(h)).toContain("9-10 of 10");
    await h.click("admin", "game:page-prev");
    await h.click("admin", "game:save");
    expect(calls(h, "SetModeScriptSettings").map((c) => c.params)).toEqual([
      [{ S_PointsLimit: 150 }],
    ]);
  });

  it("drops the window when the player disconnects", async () => {
    const h = await setup();
    await h.chat("admin", "/game");
    expect(windowXml(h)).not.toBeNull();
    await h.callback("ManiaPlanet.PlayerDisconnect", ["admin"]);
    // The window is hidden with an empty page for its id
    const last = [...h.session.sent]
      .reverse()
      .map(({ params }) => String(params[1] ?? params[0]))
      .find((xml) => xml.includes('id="plg.game.game"'));
    expect(last).not.toContain("<label");
    await h.click("admin", "game:jump-0");
    expect(calls(h, "JumpToMapIdent")).toHaveLength(0);
  });

  it("offers the server's own scripts from the file manager", async () => {
    const h = await setup();
    h.files.scripts = ["MyScripts/Speedrun.Script.txt", SCRIPT];
    await h.chat("admin", "/game");
    const xml = windowXml(h)!;
    expect(xml).toContain('text="Speedrun"');
    expect(xml).toContain('text="MyScripts/Speedrun.Script.txt"');
    // A built-in the file manager also lists appears once
    expect(
      xml.match(/text="Trackmania\/TM_Cup_Online.Script.txt"/g),
    ).toHaveLength(1);
    expect(h.files.calls).toHaveLength(1);
  });

  it("falls back to the built-in scripts without a file manager", async () => {
    const h = await setup();
    h.files.fail = true;
    await h.chat("admin", "/game");
    const xml = windowXml(h)!;
    expect(xml).toContain('text="Rounds"');
    expect(xml).not.toContain('text="Server"');
    expect(xml).toMatch(/<entry[^>]*name="script-name"/);
  });

  it("adds server map files to the rotation and marks the ones already in it", async () => {
    const h = await setup();
    h.files.maps = [
      "Campaign/Map0.Map.Gbx",
      "TMX/Lava.Map.Gbx",
      "TMX/Ice.Map.Gbx",
    ];
    await h.chat("admin", "/game");
    expect(windowXml(h)).toContain('action="game:add-maps"');

    await h.click("admin", "game:add-maps");
    const xml = windowXml(h)!;
    expect(xml).toContain('text="Lava.Map.Gbx"');
    expect(xml).toContain('text="In rotation"');
    // Map0 is in the rotation, so its buttons have no action
    expect(xml).not.toContain('action="game:add-0"');

    await h.click("admin", "game:add-1");
    expect(calls(h, "AddMap").at(-1)?.params).toEqual(["TMX/Lava.Map.Gbx"]);
    await h.click("admin", "game:insert-2");
    expect(calls(h, "InsertMap").at(-1)?.params).toEqual(["TMX/Ice.Map.Gbx"]);
  });

  it("filters the server map files", async () => {
    const h = await setup();
    h.files.maps = [
      "Campaign/Map0.Map.Gbx",
      "TMX/Lava.Map.Gbx",
      "TMX/Ice.Map.Gbx",
    ];
    await h.chat("admin", "/game");
    await h.click("admin", "game:add-maps");
    await h.click("admin", "game:filter", [entry("map-filter", "lava")]);
    const xml = windowXml(h)!;
    expect(xml).toContain('text="Lava.Map.Gbx"');
    expect(xml).not.toContain('text="Ice.Map.Gbx"');
  });

  it("hides Add maps without a file manager", async () => {
    const h = await setup();
    h.files.fail = true;
    await h.chat("admin", "/game");
    expect(windowXml(h)).not.toContain('action="game:add-maps"');
  });

  it("removes a map only after a second click, and never the current one", async () => {
    const h = await setup();
    await h.chat("admin", "/game");
    await h.click("admin", "game:remove-3");
    expect(calls(h, "RemoveMap")).toHaveLength(0);
    expect(windowXml(h)).toContain('text="Confirm"');

    // Any other action cancels the pending removal
    await h.click("admin", "game:refresh");
    await h.click("admin", "game:remove-3");
    expect(calls(h, "RemoveMap")).toHaveLength(0);
    await h.click("admin", "game:remove-3");
    expect(calls(h, "RemoveMap").at(-1)?.params).toEqual([
      "Campaign/Map3.Map.Gbx",
    ]);

    await h.click("admin", "game:remove-0");
    await h.click("admin", "game:remove-0");
    expect(calls(h, "RemoveMap")).toHaveLength(1);
    expect(windowXml(h)).toContain("be removed. Skip it first.");
  });
});
