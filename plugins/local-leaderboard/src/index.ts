import {
  definePlugin,
  throttle,
  type PluginContext,
  type SMapInfo,
  type Waypoint,
  type Widget,
} from "@tmcontrolpanel/plugin-sdk";
import type { BoardData, BoardRecord, Config } from "./types";
import { LocalLeaderboardUpdate, LocalLeaderboardWidget } from "./ui";

const DEFAULT_LIMIT = 25;
const DEFAULT_TITLE = "Local Records";

class LocalLeaderboardPlugin {
  private readonly widget: Widget;
  private records: BoardRecord[] = [];
  private readonly render: () => void;
  // Bumped on every reload so slow lookups from an earlier map are dropped
  private generation = 0;

  constructor(private readonly ctx: PluginContext<Config>) {
    this.widget = ctx.ui.widget({
      id: "local-leaderboard-widget",
      component: LocalLeaderboardWidget,
      updateComponent: LocalLeaderboardUpdate,
      position: { x: -156, y: 20 },
      hideWhileDriving: true,
    });
    this.render = throttle(ctx, () => this.send(), 100);
    ctx.on("beginMap", () => this.reload());
    ctx.on("finish", (waypoint) => this.onFinish(waypoint));
  }

  async start() {
    this.widget.display();
    await this.reload();
  }

  async onConfigUpdate() {
    await this.reload();
  }

  private get limit() {
    const limit = Math.floor(Number(this.ctx.config().limit));
    if (!Number.isFinite(limit)) return DEFAULT_LIMIT;
    return Math.min(100, Math.max(1, limit));
  }

  private async reload() {
    const generation = ++this.generation;
    this.records = [];
    this.render();
    const map = await this.ctx.gbx.call<SMapInfo>("GetCurrentMapInfo");
    if (generation !== this.generation) return;
    if (!map) return;
    const top = await this.ctx.records.top(map.UId, this.limit);
    if (generation !== this.generation) return;
    this.records = top.map((record) => ({
      login: record.login,
      nickName: record.nickName || record.login || "-",
      time: record.time,
    }));
    this.rank();
    this.render();
  }

  private async onFinish(waypoint: Waypoint) {
    const { liveInfo } = this.ctx.live;
    if (liveInfo.isWarmUp || liveInfo.isPaused) return;
    if (waypoint.racetime === 0) return;
    if (!this.improves(waypoint.login, waypoint.racetime)) return;

    const generation = this.generation;
    const player = await this.ctx.players.get(waypoint.login).catch(() => null);
    // The map or settings changed while the nickname was loading
    if (generation !== this.generation) return;
    // Re-check, a faster finish may have landed meanwhile
    if (!this.improves(waypoint.login, waypoint.racetime)) return;

    const entry: BoardRecord = {
      login: waypoint.login,
      nickName: player?.nickName || waypoint.login || "-",
      time: waypoint.racetime,
    };
    const index = this.records.findIndex((r) => r.login === waypoint.login);
    if (index >= 0) this.records[index] = entry;
    else this.records.push(entry);
    this.rank();
    this.render();
  }

  private improves(login: string, time: number) {
    const existing = this.records.find((r) => r.login === login);
    if (existing) return time < existing.time;
    if (this.records.length < this.limit) return true;
    const last = this.records[this.records.length - 1];
    return !last || time < last.time;
  }

  // Fastest first, trimmed to the configured limit
  private rank() {
    this.records.sort((a, b) => a.time - b.time);
    this.records = this.records.slice(0, this.limit);
  }

  private send() {
    const data: BoardData = {
      title: this.ctx.config().title || DEFAULT_TITLE,
      records: this.records,
    };
    this.widget.setData(data);
    this.widget.update();
  }
}

export default definePlugin<Config>({
  create: (ctx) => new LocalLeaderboardPlugin(ctx),
});
