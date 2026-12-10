import { describe, expect, it } from "vitest";
import { modeName } from "../plugins/scoreboard/src/mode";
import { createHarness, firstPartyPackage } from "./fakes/harness";

const PAGE = "plg.scoreboard.scoreboard";
const UPDATE = "plg.scoreboard.scoreboard-update";

async function start(config: Record<string, unknown> = {}) {
  const h = await createHarness({
    connect: false,
    packages: [{ bytes: await firstPartyPackage("scoreboard"), config }],
    configure: (session) => {
      session.respond("GetMaxPlayers", { CurrentValue: 32, NextValue: 32 });
      session.respond("GetMaxSpectators", { CurrentValue: 8, NextValue: 8 });
    },
  });
  await h.runtime.start();
  return h;
}

const page = (h: Awaited<ReturnType<typeof start>>) =>
  h.session.lastManialink(PAGE) ?? "";
const update = (h: Awaited<ReturnType<typeof start>>) =>
  h.session.lastManialink(UPDATE) ?? "";

describe("scoreboard", () => {
  it("renders on the ScoresTable layer with flags and two row sets", async () => {
    const h = await start();
    const xml = page(h);
    expect(xml).toContain('layer="ScoresTable"');
    expect(xml).toContain('class="tmcp-flag"');
    expect(xml.match(/<frameinstance\b/g)).toHaveLength(80);
  });

  it("keeps the best time clear of a five-digit negative score", async () => {
    const xml = page(await start());
    const x = (id: string) =>
      Number(
        xml
          .match(new RegExp(`<label[^>]*\\bid="${id}"[^>]*>`))?.[0]
          .match(/\bpos="(-?[\d.]+)/)?.[1],
      );
    // "-10000" is about 12.5 units wide
    expect(x("score") - x("best")).toBeGreaterThanOrEqual(15);
    expect(x("sb_legend_score_0") - x("sb_legend_best_0")).toBe(
      x("score") - x("best"),
    );
  });

  it("draws club tags with a shadow", async () => {
    const xml = page(await start());
    expect(xml.indexOf('id="club_shadow"')).toBeGreaterThan(-1);
    expect(xml.indexOf('id="club_shadow"')).toBeLessThan(
      xml.indexOf('id="club"'),
    );
  });

  it("names the game mode on the update page", async () => {
    const h = await start();
    expect(update(h)).toMatch(/TmcpSb_Mode = "[A-Za-z0-9 ]*";/);
  });

  it("uses the configured width and height", async () => {
    const h = await start({ width: 300, height: 50 });
    const xml = page(h);
    expect(xml).toContain('size="300 14"');
    expect(xml).toContain('size="300 36"');
  });

  it("publishes warm-up and round metadata on the update page", async () => {
    const h = await start();
    await h.script("Trackmania.WarmUp.StartRound", { current: 2, total: 3 });
    await h.clock.advance(100);
    expect(update(h)).toContain("TmcpSb_WarmUp = True;");
    expect(update(h)).toContain("TmcpSb_WarmUpRound = 2;");
    expect(update(h)).toContain("TmcpSb_WarmUpTotal = 3;");

    await h.script("Trackmania.WarmUp.End");
    await h.script("Maniaplanet.StartRound_Start");
    await h.clock.advance(100);
    expect(update(h)).toContain("TmcpSb_WarmUp = False;");
    expect(update(h)).toContain("TmcpSb_Round = 1;");
  });

  it("tells the scoreboard when the mode is reverse cup", async () => {
    const h = await start();
    expect(update(h)).toContain("TmcpSb_ReverseCup = False;");

    h.runtime.state.liveInfo.type = "reversecup";
    await h.script("Maniaplanet.StartRound_Start");
    await h.clock.advance(100);
    expect(update(h)).toContain("TmcpSb_ReverseCup = True;");
  });

  it("does not resend the main page for an unchanged map layout", async () => {
    const h = await start();
    const sentBefore = h.session.sentManialinkIds().filter((id) => id === PAGE);
    await h.callback("ManiaPlanet.BeginMap", [h.world.currentMap]);
    const sentAfter = h.session.sentManialinkIds().filter((id) => id === PAGE);
    expect(sentAfter).toHaveLength(sentBefore.length);
  });

  it("resends the main page when its size changes", async () => {
    const h = await start();
    const sentBefore = h.session.sentManialinkIds().filter((id) => id === PAGE);
    const records = await h.servers.findPlugins("server-1");
    records[0].config = { width: 200 };
    await h.runtime.plugins.sync(records, "");
    expect(
      h.session.sentManialinkIds().filter((id) => id === PAGE).length,
    ).toBeGreaterThan(sentBefore.length);
  });
});

describe("modeName", () => {
  it("uses the label of a known mode script", () => {
    expect(modeName("Trackmania/TM_Rounds_Online.Script.txt")).toBe("Rounds");
    expect(modeName("Trackmania/TM_TimeAttack_Online.Script.txt")).toBe(
      "Time Attack",
    );
  });

  it("cleans up an unknown script name", () => {
    expect(modeName("Custom/TM_My_Mode_Online.Script.txt")).toBe("My Mode");
    expect(modeName('Evil/"$<x>.Script.txt')).toBe("x");
    expect(modeName("")).toBe("");
  });
});
