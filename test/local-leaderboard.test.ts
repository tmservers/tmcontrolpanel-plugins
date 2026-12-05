import { describe, expect, it } from "vitest";
import {
  createHarness,
  firstPartyPackage,
  player,
  type HarnessOptions,
} from "./fakes/harness";

const WIDGET = "plg.local-leaderboard.local-leaderboard-widget";
const UPDATE = "plg.local-leaderboard.local-leaderboard-widget-update";

function finish(login: string, racetime: number) {
  return {
    time: 0,
    login,
    accountid: `acc-${login}`,
    racetime,
    laptime: racetime,
    stuntsscore: 0,
    checkpointinrace: 2,
    checkpointinlap: 2,
    isendrace: true,
    isendlap: true,
    curracecheckpoints: [racetime / 2, racetime],
    curlapcheckpoints: [],
    blockid: "",
    speed: 0,
  };
}

type Stored = { login: string | null; time: number; nickName: string };

const stored: Stored[] = [
  { login: "p2", time: 42000, nickName: "Second" },
  { login: "p1", time: 41000, nickName: "First" },
  { login: "p3", time: 43000, nickName: "Third" },
];

// Starts after the stored records are in place, so the initial load sees them
async function start(
  records: Stored[],
  options: HarnessOptions & { config?: unknown } = {},
) {
  const { config, ...rest } = options;
  const h = await createHarness({
    ...rest,
    connect: false,
    packages: [{ bytes: await firstPartyPackage("local-leaderboard"), config }],
  });
  h.records.playerRecords = [...records];
  await h.runtime.start();
  await new Promise((r) => setImmediate(r));
  await h.clock.advance(100);
  return h;
}

type Pack = Awaited<ReturnType<typeof start>>;

const update = (h: Pack) => h.session.lastManialink(UPDATE) ?? "";
// Logins in the order the widget lists them
const order = (h: Pack) =>
  [...update(h).matchAll(/login = "([^"]*)"/g)].map((m) => m[1]);

describe("local-leaderboard", () => {
  it("hides to the side while driving", async () => {
    const h = await start(stored);
    const xml = h.session.lastManialink(WIDGET) ?? "";
    expect(xml).toContain("hidescript();");
    expect(xml).toContain(
      "x = (HS_Target.Size[0] * -HS_Target.RelativeScale) - 322.0;",
    );
  });

  it("shows flags through the SDK's CountryFlag", async () => {
    const h = await start(stored);
    const xml = h.session.lastManialink(WIDGET) ?? "";
    expect(xml).toContain('class="tmcp-flag"');
    expect(xml).toContain("RetrieveUserZoneList");
    expect(xml).toContain('DataAttributeSet("login", record.login)');
    expect(update(h)).not.toContain("accountId");
  });

  it("lists the stored records fastest first", async () => {
    const h = await start(stored);
    expect(order(h)).toEqual(["p1", "p2", "p3"]);
    expect(update(h)).toContain('name = "First"');
    expect(update(h)).toContain('timeText = "41.000"');
    expect(update(h)).toContain("rank = 1");
    expect(update(h)).toContain('title = "Local Records"');
  });

  it("shows a missing login as a dash", async () => {
    const h = await start([{ login: null, time: 40000, nickName: "Ghost" }]);
    expect(order(h)).toEqual(["-"]);
  });

  it("updates an improved time and re-ranks", async () => {
    const h = await start(stored, { players: [player("p3")] });
    await h.script("Trackmania.Event.WayPoint", finish("p3", 40000));
    await h.clock.advance(100);
    expect(order(h)).toEqual(["p3", "p1", "p2"]);
    expect(update(h)).toContain('timeText = "40.000"');
  });

  it("inserts a new player who beats the list", async () => {
    const h = await start(stored, { players: [player("p4")] });
    await h.script("Trackmania.Event.WayPoint", finish("p4", 41500));
    await h.clock.advance(100);
    expect(order(h)).toEqual(["p1", "p4", "p2", "p3"]);
    expect(update(h)).toContain('name = "Nick p4"');
  });

  it("ignores a slower finish", async () => {
    const h = await start(stored, { players: [player("p1"), player("p4")] });
    const before = update(h);
    await h.script("Trackmania.Event.WayPoint", finish("p1", 45000));
    await h.clock.advance(100);
    expect(update(h)).toBe(before);
    expect(order(h)).toEqual(["p1", "p2", "p3"]);
  });

  it("trims the list to the limit", async () => {
    const h = await start(stored, {
      config: { limit: 2 },
      players: [player("p4")],
    });
    expect(order(h)).toEqual(["p1", "p2"]);

    // Too slow for a full list
    await h.script("Trackmania.Event.WayPoint", finish("p4", 50000));
    await h.clock.advance(100);
    expect(order(h)).toEqual(["p1", "p2"]);

    // Fast enough: the slowest entry drops off
    await h.script("Trackmania.Event.WayPoint", finish("p4", 41500));
    await h.clock.advance(100);
    expect(order(h)).toEqual(["p1", "p4"]);
  });

  it("reloads on the next map", async () => {
    const h = await start(stored);
    h.records.playerRecords = [{ login: "p9", time: 39000, nickName: "New" }];
    h.world.currentMap = { ...h.world.currentMap, UId: "map-b-uid" };
    await h.callback("ManiaPlanet.BeginMap", [h.world.currentMap]);
    await h.clock.advance(100);
    expect(order(h)).toEqual(["p9"]);
  });

  it("ignores finishes during warm-up", async () => {
    const h = await start(stored, { players: [player("p4")] });
    await h.script("Trackmania.WarmUp.Start");
    await h.script("Trackmania.Event.WayPoint", finish("p4", 30000));
    await h.clock.advance(100);
    expect(order(h)).toEqual(["p1", "p2", "p3"]);

    await h.script("Trackmania.WarmUp.End");
    await h.script("Trackmania.Event.WayPoint", finish("p4", 30000));
    await h.clock.advance(100);
    expect(order(h)).toEqual(["p4", "p1", "p2", "p3"]);
  });
});
