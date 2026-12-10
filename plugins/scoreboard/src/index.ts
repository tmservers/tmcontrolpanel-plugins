import {
  definePlugin,
  throttle,
  type PluginContext,
  type Widget,
} from "@tmcontrolpanel/plugin-sdk";
import type { Config, ScoreboardData, ScoreboardMeta } from "./types";
import { modeName } from "./mode";
import { ScoreboardPage, ScoreboardUpdate } from "./ui";

const MAX_ROWS = 100;
const DEFAULT_ROWS = 64;

type CurrentNext = { CurrentValue: number; NextValue: number };

function clamp(value: unknown, min: number, max: number, fallback: number) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

class ScoreboardPlugin {
  private readonly widget: Widget;
  private readonly sendMeta: () => void;
  private rows = 0;
  private shown = "";

  constructor(private readonly ctx: PluginContext<Config>) {
    this.widget = ctx.ui.widget({
      id: "scoreboard",
      component: ScoreboardPage,
      updateComponent: ScoreboardUpdate,
      position: { x: 0, y: 0 },
    });
    this.sendMeta = throttle(ctx, () => this.update(), 100);
    // Slot counts can change between maps, the rest only moves the header
    ctx.on("beginMap", () => this.refresh());
    for (const event of [
      "startRound",
      "live-endRound",
      "warmUpStart",
      "warmUpEnd",
      "warmUpStartRound",
      "updatedSettings",
    ] as const) {
      ctx.on(event, () => this.sendMeta());
    }
  }

  async start() {
    await this.refresh();
  }

  async onConfigUpdate() {
    await this.refresh();
  }

  // Re-sends the main page only when its layout changed, so open scoreboards keep their scroll
  private async refresh() {
    this.rows = await this.slotCount();
    const data = this.data();
    const layout = JSON.stringify([data.width, data.height, data.rows]);
    this.widget.setData(data);
    if (layout === this.shown) {
      this.widget.update();
      return;
    }
    this.shown = layout;
    this.widget.display();
  }

  private update() {
    this.widget.setData(this.data());
    this.widget.update();
  }

  private async slotCount() {
    try {
      const [players, spectators] = await Promise.all([
        this.ctx.gbx.call<CurrentNext>("GetMaxPlayers"),
        this.ctx.gbx.call<CurrentNext>("GetMaxSpectators"),
      ]);
      const total =
        (players?.CurrentValue ?? 0) + (spectators?.CurrentValue ?? 0);
      return clamp(total, 1, MAX_ROWS, DEFAULT_ROWS);
    } catch (error) {
      this.ctx.log.warn("Could not read the slot count", error);
      return this.rows || DEFAULT_ROWS;
    }
  }

  private data(): ScoreboardData {
    const config = this.ctx.config();
    return {
      width: clamp(config.width, 140, 300, 180),
      height: clamp(config.height, 50, 170, 90),
      rows: this.rows || DEFAULT_ROWS,
      meta: this.meta(),
    };
  }

  private meta(): ScoreboardMeta {
    const { liveInfo, roundNumber } = this.ctx.live;
    const positive = (n: number | undefined) => (n && n > 0 ? n : -1);
    return {
      round: positive(roundNumber),
      roundsLimit: positive(liveInfo.roundsLimit),
      pointsLimit: positive(liveInfo.pointsLimit),
      warmUp: liveInfo.isWarmUp,
      warmUpRound: positive(liveInfo.warmUpRound),
      warmUpTotal: positive(liveInfo.warmUpTotalRounds),
      reverseCup: this.ctx.live.isReverseCup,
      mode: modeName(liveInfo.mode),
    };
  }
}

export default definePlugin({ create: (ctx) => new ScoreboardPlugin(ctx) });
