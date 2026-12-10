import type { WidgetRenderProps } from "@tmcontrolpanel/plugin-sdk";
import {
  CountryFlag,
  kit,
  Label,
  Panel,
  ScriptPrelude,
} from "@tmcontrolpanel/plugin-sdk/ui";
import { Manialink, Script } from "maniatsx";
import { slot } from "maniatsx/theme";
import type { ScoreboardData, ScoreboardMeta } from "./types";

const HEADER_H = 14;
const PAD = 2.5;
const COLUMN_GAP = 3;
const LEGEND_H = 4.5;
const ROW_H = 7;
const ROW_GAP = 0.8;
const STEP = ROW_H + ROW_GAP;
// Rows start below the header, a small gap and the column headings
const LIST_Y = -(HEADER_H + 1.5 + LEGEND_H);
const RANK_X = 4;
const FLAG_X = 8;
const CLUB_X = 15;
// Score column right edge, and the column widths for times and for points
const SCORE_X = -2;
const TIME_W = 15;
// Fits five digits and a minus sign, e.g. -10000
const POINTS_W = 13;
const BEST_W = 14;
const SCORE_GAP = 3;

const SPECTATOR_ICON = "";
const DISCONNECTED_ICON = "";
const ELIMINATED_ICON = "";
const LAST_CHANCE_ICON = "";

// Medal colors of the top three, a fixed convention rather than a theme color
const MEDALS = ["DB4", "BBC", "C85"];

const DEFAULT_META: ScoreboardMeta = {
  round: -1,
  roundsLimit: -1,
  pointsLimit: -1,
  warmUp: false,
  warmUpRound: -1,
  warmUpTotal: -1,
  reverseCup: false,
  mode: "",
};

const real = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

function readData(props: WidgetRenderProps): ScoreboardData {
  const data = (props.data ?? {}) as Partial<ScoreboardData>;
  return {
    width: data.width ?? 180,
    height: data.height ?? 90,
    rows: data.rows ?? 64,
    meta: { ...DEFAULT_META, ...data.meta },
  };
}

const columnWidth = (width: number) => (width - 2 * PAD - COLUMN_GAP) / 2;

// Round progress written by the update page and read by the scoreboard (shared through `for UI`)
const META_DECLARES = `
declare Integer TmcpSb_Round for UI = -1;
declare Integer TmcpSb_RoundsLimit for UI = -1;
declare Integer TmcpSb_PointsLimit for UI = -1;
declare Boolean TmcpSb_WarmUp for UI = False;
declare Integer TmcpSb_WarmUpRound for UI = -1;
declare Integer TmcpSb_WarmUpTotal for UI = -1;
declare Boolean TmcpSb_ReverseCup for UI = False;
declare Text TmcpSb_Mode for UI = "";
`;

function ScoreboardScript({ width, rows }: { width: number; rows: number }) {
  const { color } = kit.useTokens();
  const colW = columnWidth(width);
  return (
    <>
      <Script.Include
        lib="Libs/Nadeo/TMGame/Modes/Base/UIModules/ScoresTable_Common.Script.txt"
        as="ScoresTable_Common"
      />
      <Script.Globals id="scoreboard">{`
declare CMlFrame SB_Rows;
declare CMlLabel SB_Author;
declare CMlLabel SB_Mode;
declare CMlLabel SB_Map;
declare CMlLabel SB_MapSmall;
declare CMlLabel SB_TeamScore;
declare CMlLabel[] SB_LegendNames;
declare CMlLabel[] SB_LegendScores;
declare CMlLabel[] SB_LegendBests;
declare Integer SB_ScoreMode;
declare Boolean SB_Clans;
declare Real SB_ScoreW;
declare Boolean SB_ShowBest;
declare Integer SB_LastUpdate;
declare Integer SB_LastHeader;
`}</Script.Globals>
      <Script.Functions id="scoreboard">{`
Text SB_Muted() { return "$${color.contentTextMuted}"; }
Text SB_Primary() { return "$${color.contentText}"; }

Real SB_Luminance(Vec3 _Color) {
  return 0.2126 * _Color.X * _Color.X + 0.7152 * _Color.Y * _Color.Y + 0.0722 * _Color.Z * _Color.Z;
}

// Shifts a color toward the row's text color until it is readable on the row (4.5:1)
Vec3 SB_Readable(Vec3 _Color) {
  declare Vec3 Target = CL::HexToRgb("${color.contentText}");
  declare Real Back = SB_Luminance(CL::HexToRgb("${color.content}"));
  declare Vec3 Result = _Color;
  for (I, 1, 10) {
    declare Real Front = SB_Luminance(Result);
    declare Real Contrast = (ML::Max(Front, Back) + 0.05) / (ML::Min(Front, Back) + 0.05);
    declare Real Mix = ML::ToReal(I) / 10.0;
    if (Contrast < 4.5) Result = _Color * (1.0 - Mix) + Target * Mix;
  }
  return Result;
}

Boolean SB_ShowsPoints() {
  return UseClans
    || SB_ScoreMode == ScoresTable_Common::C_Mode_Points
    || SB_ScoreMode == ScoresTable_Common::C_Mode_LapTime
    || SB_ScoreMode == ScoresTable_Common::C_Mode_Laps;
}

// Leading zeros muted, so times line up and the significant digits stand out
Text SB_StyleTime(Integer _Time) {
  if (_Time <= 0) return SB_Muted() ^ "0:00.000";
  declare Text Full = TL::TimeToText(_Time, True, True);
  declare Text Tail = TL::RegexReplace("^[0.:]+", Full, "", "");
  declare Text Head = TL::SubText(Full, 0, TL::Length(Full) - TL::Length(Tail));
  return SB_Muted() ^ Head ^ SB_Primary() ^ Tail;
}

Text SB_Alert() {
  return "$" ^ TL::ColorToText(SB_Readable(CL::HexToRgb("D22")));
}

// Reverse cup thresholds: -10000 spectator, -2000 eliminated, -1000 last chance
Text SB_ReverseCupIcon(Integer _Points) {
  declare Boolean TmcpSb_ReverseCup for UI = False;
  if (!TmcpSb_ReverseCup || _Points > -1000) return "";
  if (_Points <= -10000) return "${SPECTATOR_ICON}";
  if (_Points <= -2000) return SB_Alert() ^ "${ELIMINATED_ICON}";
  return SB_Alert() ^ "${LAST_CHANCE_ICON}";
}

Text SB_StylePoints(Integer _Points) {
  declare Boolean TmcpSb_ReverseCup for UI = False;
  if (TmcpSb_ReverseCup && _Points <= -1000) {
    if (_Points <= -10000) return SB_Muted() ^ "-";
    if (_Points <= -2000) return SB_Alert() ^ "E";
    return SB_Alert() ^ "LC";
  }
  declare Text Points = TL::ToText(_Points);
  if (_Points < 0) return SB_Primary() ^ Points;
  declare Text Pad = "";
  for (I, 1, 3 - TL::Length(Points)) {
    Pad ^= "0";
  }
  if (_Points == 0) return SB_Muted() ^ Pad ^ Points;
  return SB_Muted() ^ Pad ^ SB_Primary() ^ Points;
}

Integer SB_LastTime(Integer[] _Times) {
  if (_Times.count == 0) return 0;
  return _Times[_Times.count - 1];
}

// Left edge of the score columns; the nickname and extras stay left of it
Real SB_ColumnsLeft() {
  declare Real X = ${real(SCORE_X)} - SB_ScoreW;
  if (SB_ShowBest) X -= ${real(BEST_W)} + ${real(SCORE_GAP)};
  return X;
}

// Score columns sized for the mode, so every row lines up; points modes add the best time
Void SB_Layout() {
  SB_ShowBest = SB_ShowsPoints() && !UseClans;
  SB_ScoreW = ${real(TIME_W)};
  if (SB_ShowsPoints()) SB_ScoreW = ${real(POINTS_W)};
  declare Real BestX = ${real(SCORE_X)} - SB_ScoreW - ${real(SCORE_GAP)};

  foreach (Control in SB_Rows.Controls) {
    declare CMlFrame Row = (Control as CMlFrame);
    declare CMlLabel Best = (Row.GetFirstChild("best") as CMlLabel);
    Best.Visible = SB_ShowBest;
    Best.RelativePosition_V3.X = BestX;
  }
  foreach (Column => Legend in SB_LegendScores) {
    if (SB_ShowsPoints()) Legend.Value = "POINTS";
    else Legend.Value = "TIME";
    SB_LegendBests[Column].Visible = SB_ShowBest;
    SB_LegendBests[Column].RelativePosition_V3.X = ${real(colW)} + BestX;
  }
  SB_Clans = UseClans;
}

Void SB_FillScore(CMlFrame _Row, CSmScore _Score, Integer _Rank) {
  declare netread Text[][Text] Net_TMGame_ScoresTable_CustomPoints for Teams[0];
  declare CMlLabel ScoreLabel = (_Row.GetFirstChild("score") as CMlLabel);
  declare CMlLabel BestLabel = (_Row.GetFirstChild("best") as CMlLabel);
  declare CMlLabel RoundLabel = (_Row.GetFirstChild("round") as CMlLabel);
  declare CMlLabel CustomLabel = (_Row.GetFirstChild("custom") as CMlLabel);
  declare Text AccountId = _Score.User.WebServicesUserId;
  declare Boolean Scored = False;
  ScoreLabel.Value = "";
  BestLabel.Value = "";
  RoundLabel.Value = "";
  CustomLabel.Value = "";
  // Rows are reused, so a previous player's custom color must not stick
  declare Vec3 SB_DefaultColor for CustomLabel = CustomLabel.TextColor;
  CustomLabel.TextColor = SB_DefaultColor;

  // The status icon replaces the mode's own "Spectator", "Eliminated" and "Last Chance" labels
  if (SB_ReverseCupIcon(_Score.Points) == "" && Net_TMGame_ScoresTable_CustomPoints.existskey(AccountId) && SB_ScoreMode != ScoresTable_Common::C_Mode_Trophy) {
    declare Text[] Custom = Net_TMGame_ScoresTable_CustomPoints[AccountId];
    if (Custom.existskey(0)) CustomLabel.Value = Custom[0];
    if (Custom.existskey(1) && Custom[1] != "") CustomLabel.TextColor = SB_Readable(CL::HexToRgb(Custom[1]));
  }

  if (SB_ShowsPoints()) {
    ScoreLabel.Value = SB_StylePoints(_Score.Points);
    BestLabel.Value = SB_StyleTime(SB_LastTime(_Score.BestRaceTimes));
    declare Boolean TmcpSb_ReverseCup for UI = False;
    Scored = _Score.Points > 0 || (TmcpSb_ReverseCup && _Score.Points > -2000);
    if (_Score.RoundPoints > 0) RoundLabel.Value = "+" ^ _Score.RoundPoints;
    if (_Score.RoundPoints < 0) RoundLabel.Value = "" ^ _Score.RoundPoints;
  } else if (SB_ScoreMode == ScoresTable_Common::C_Mode_PrevTime) {
    declare Integer Time = SB_LastTime(_Score.PrevRaceTimes);
    ScoreLabel.Value = SB_StyleTime(Time);
    Scored = Time > 0;
  } else if (SB_ScoreMode == ScoresTable_Common::C_Mode_RaceProgression) {
    declare netread Int2 Net_TMxSM_ScoresTable_RaceProgression for _Score;
    ScoreLabel.Value = SB_StyleTime(Net_TMxSM_ScoresTable_RaceProgression.Y);
    Scored = Net_TMxSM_ScoresTable_RaceProgression.Y > 0;
  } else {
    declare Integer Time = SB_LastTime(_Score.BestRaceTimes);
    ScoreLabel.Value = SB_StyleTime(Time);
    Scored = Time > 0;
  }

  // Accent bar: team color in teams mode, medal for the top three once they scored
  declare CMlQuad Accent = (_Row.GetFirstChild("accent") as CMlQuad);
  declare Text[] Medals = ["${MEDALS.join('", "')}"];
  if (UseClans && Teams.existskey(_Score.TeamNum - 1)) {
    Accent.BgColor = Teams[_Score.TeamNum - 1].ColorPrimary;
    Accent.Visible = True;
  } else if (Scored && _Rank >= 1 && _Rank <= 3) {
    Accent.BgColor = CL::HexToRgb(Medals[_Rank - 1]);
    Accent.Visible = True;
  } else {
    Accent.Visible = False;
  }
}

// Extras right to left in front of the score columns: custom label, round points, status icon
Real SB_AlignExtras(CMlFrame _Row) {
  declare Real X = SB_ColumnsLeft() - 1.5;
  foreach (Id in ["custom", "round", "status"]) {
    declare CMlLabel Extra = (_Row.GetFirstChild(Id) as CMlLabel);
    Extra.RelativePosition_V3.X = X;
    if (Extra.Value != "") X -= Extra.ComputeWidth(Extra.Value) + 1.5;
  }
  return X;
}

Void SB_FillRow(CMlFrame _Row, CSmScore _Score, Integer _Rank, Boolean _Online, Boolean _Spectator) {
  declare Text SB_Login for _Row;
  SB_Login = _Score.User.Login;
  declare CMlLabel Rank = (_Row.GetFirstChild("rank") as CMlLabel);
  declare CMlLabel Club = (_Row.GetFirstChild("club") as CMlLabel);
  declare CMlLabel ClubShadow = (_Row.GetFirstChild("club_shadow") as CMlLabel);
  declare CMlLabel Name = (_Row.GetFirstChild("name") as CMlLabel);
  declare CMlLabel Status = (_Row.GetFirstChild("status") as CMlLabel);
  declare CMlQuad Flag = (_Row.GetFirstChild("flag") as CMlQuad);
  Rank.Value = TL::ToText(_Rank);
  if (Flag.DataAttributeGet("login") != SB_Login) Flag.DataAttributeSet("login", SB_Login);
  Club.Value = _Score.User.ClubTag;
  // Same tag without its colors, so bold or wide letters still line up
  ClubShadow.Value = TL::RegexReplace("[$]([0-9a-fA-F]{1,3}|[gG])", _Score.User.ClubTag, "g", "");
  Name.Value = _Score.User.Name;
  if (!_Online) Status.Value = "${DISCONNECTED_ICON}";
  else if (_Spectator) Status.Value = "${SPECTATOR_ICON}";
  else Status.Value = SB_ReverseCupIcon(_Score.Points);
  SB_FillScore(_Row, _Score, _Rank);

  // The club tag only takes room when there is one; the name fills up to the extras
  declare Real NameX = ${real(CLUB_X)};
  if (Club.Value != "") NameX += Club.ComputeWidth(Club.Value) + 1.2;
  Name.RelativePosition_V3.X = NameX;
  Name.Size.X = ML::Max(4.0, ${real(colW)} + SB_AlignExtras(_Row) - NameX);
  // Frames have no Opacity, so only the name dims for a disconnected player
  Name.Opacity = 1.0;
  if (!_Online) Name.Opacity = 0.5;
  _Row.Show();
}

Void SB_UpdateRows() {
  // Login -> spectating, for players still on the server
  declare Boolean[Text] Online;
  foreach (Player in Players) {
    if (Player.User == Null) continue;
    Online[Player.User.Login] = Player.RequestsSpectate;
  }

  // Connected players keep the mode's order, disconnected ones follow it
  declare CSmScore[] Ordered;
  foreach (Score in Scores) {
    if (Score.User != Null && Online.existskey(Score.User.Login)) Ordered.add(Score);
  }
  foreach (Score in Scores) {
    if (Score.User != Null && !Online.existskey(Score.User.Login)) Ordered.add(Score);
  }

  // Teams get a column each; otherwise ranks alternate, odd left and even right
  declare Integer[Integer] Filled = [0 => 0, 1 => 0];
  declare Integer Position = 0;
  foreach (Score in Ordered) {
    declare Integer Column = 0;
    if (UseClans) {
      if (Score.TeamNum == 2) Column = 1;
    } else {
      Column = Position % 2;
    }
    Position += 1;
    if (Filled[Column] >= ${rows}) continue;
    declare Integer Index = Column * ${rows} + Filled[Column];
    Filled[Column] += 1;
    if (!SB_Rows.Controls.existskey(Index)) continue;
    declare Integer Rank = Filled[Column];
    if (!UseClans) Rank = Position;
    declare Text Login = Score.User.Login;
    declare Boolean IsOnline = Online.existskey(Login);
    declare Boolean IsSpectator = IsOnline && Online[Login];
    SB_FillRow((SB_Rows.Controls[Index] as CMlFrame), Score, Rank, IsOnline, IsSpectator);
  }

  foreach (Index => Control in SB_Rows.Controls) {
    declare Integer Column = 0;
    declare Integer Line = Index;
    if (Index >= ${rows}) {
      Column = 1;
      Line = Index - ${rows};
    }
    if (Line < Filled[Column]) continue;
    declare Text SB_Login for Control;
    SB_Login = "";
    Control.Hide();
  }

  declare Integer Longest = ML::Max(Filled[0], Filled[1]);
  declare Real Overflow = ${real(STEP)} * ML::ToReal(Longest) - SB_Rows.Size.Y;
  SB_Rows.ScrollMax = <0.0, ML::Max(0.0, Overflow)>;
}

Text SB_PlayerCount() {
  if (Players.count == 1) return "1 PLAYER";
  return TL::ToText(Players.count) ^ " PLAYERS";
}

Void SB_UpdateHeader() {
  ${META_DECLARES}
  declare netread Text Net_TMGame_ScoresTable_FooterInfo for Teams[0];

  SB_Map.Value = TL::StripFormatting(TL::Trim(Map.MapName));
  if (Map.AuthorNickName != "") SB_Author.Value = "BY " ^ TL::ToUpperCase(TL::StripFormatting(Map.AuthorNickName));
  else SB_Author.Value = "";
  if (TmcpSb_Mode != "") SB_Mode.Value = TL::ToUpperCase(TmcpSb_Mode);
  else SB_Mode.Value = TL::ToUpperCase(TL::StripFormatting(CurrentServerModeName));

  declare Text Progress = "";


  if (TmcpSb_WarmUp) {
    SB_MapSmall.TextColor = CL::HexToRgb("${color.accent}");
    if (TmcpSb_WarmUpRound > 0 && TmcpSb_WarmUpTotal > 0) Progress = "WARM-UP " ^ TmcpSb_WarmUpRound ^ " OF " ^ TmcpSb_WarmUpTotal;
    else Progress = "WARM-UP";
  } else {
    SB_MapSmall.TextColor = CL::HexToRgb("${color.textMuted}");
    if (TmcpSb_Round > 0 && TmcpSb_RoundsLimit > 0) Progress = "ROUND " ^ TmcpSb_Round ^ " OF " ^ TmcpSb_RoundsLimit;
    else if (TmcpSb_Round > 0) Progress = "ROUND " ^ TmcpSb_Round;
    else Progress = TL::ToUpperCase(Net_TMGame_ScoresTable_FooterInfo);
  }
  if (TmcpSb_PointsLimit > 0 && !TmcpSb_WarmUp) Progress ^= "  |  " ^ TmcpSb_PointsLimit ^ " POINTS";
  if (Progress != "") Progress ^= "  |  ";
  SB_MapSmall.Value = Progress ^ SB_PlayerCount();

  // Teams mode: team names head their columns, the header shows the team score
  declare Boolean ShowTeams = UseClans && Teams.count >= 2 && ClanScores.count >= 3;
  SB_TeamScore.Visible = ShowTeams;
  foreach (Column => Legend in SB_LegendNames) {
    if (ShowTeams) {
      Legend.Value = "$<$" ^ TL::ColorToText(Teams[Column].ColorPrimary) ^ TL::ToUpperCase(TL::StripFormatting(Teams[Column].Name)) ^ "$>";
    } else {
      Legend.Value = "PLAYER";
    }
  }
  if (ShowTeams) {
    SB_TeamScore.Value = "$<$" ^ TL::ColorToText(Teams[0].ColorPrimary) ^ ClanScores[1] ^ "$>  -  $<$" ^ TL::ColorToText(Teams[1].ColorPrimary) ^ ClanScores[2] ^ "$>";
  }
}
`}</Script.Functions>
      <Script.Main id="scoreboard">{`
SB_Rows <=> (Page.MainFrame.GetFirstChild("sb_rows") as CMlFrame);
SB_Author <=> (Page.MainFrame.GetFirstChild("sb_author") as CMlLabel);
SB_Mode <=> (Page.MainFrame.GetFirstChild("sb_mode") as CMlLabel);
SB_Map <=> (Page.MainFrame.GetFirstChild("sb_map") as CMlLabel);
SB_MapSmall <=> (Page.MainFrame.GetFirstChild("sb_map_small") as CMlLabel);
SB_TeamScore <=> (Page.MainFrame.GetFirstChild("sb_team_score") as CMlLabel);
for (Column, 0, 1) {
  SB_LegendNames.add((Page.MainFrame.GetFirstChild("sb_legend_name_" ^ Column) as CMlLabel));
  SB_LegendScores.add((Page.MainFrame.GetFirstChild("sb_legend_score_" ^ Column) as CMlLabel));
  SB_LegendBests.add((Page.MainFrame.GetFirstChild("sb_legend_best_" ^ Column) as CMlLabel));
}
SB_Rows.ScrollActive = True;
SB_Rows.ScrollGridSnap = True;
SB_Rows.ScrollMin = <0.0, 0.0>;
SB_Rows.ScrollMax = <0.0, 0.0>;
SB_Rows.ScrollGrid = <0.0, ${real(STEP)}>;
SB_ScoreMode = -1;
SB_ScoreW = ${real(TIME_W)};
SB_ShowBest = False;
SB_LastUpdate = 0;
SB_LastHeader = 0;
`}</Script.Main>
      <Script.Events id="scoreboard">{`
if (Event.Type == CMlScriptEvent::Type::MouseClick && Event.Control.ControlId == "bg") {
  declare CMlFrame Row = Event.Control.Parent;
  declare Text SB_Login for Row;
  if (SB_Login != "") SetSpectateTarget(SB_Login);
}
`}</Script.Events>
      <Script.Loop id="scoreboard">{`
declare netread Integer Net_TMGame_ScoresTable_ScoreMode for Teams[0];
if (SB_ScoreMode != Net_TMGame_ScoresTable_ScoreMode || SB_Clans != UseClans) {
  SB_ScoreMode = Net_TMGame_ScoresTable_ScoreMode;
  SB_Layout();
  SB_LastUpdate = 0;
}
if (Now - SB_LastUpdate >= 333) {
  SB_LastUpdate = Now;
  SB_UpdateRows();
}
if (Now - SB_LastHeader >= 750) {
  SB_LastHeader = Now;
  SB_UpdateHeader();
}
`}</Script.Loop>
    </>
  );
}

function RowModel({ colW }: { colW: number }) {
  const { color, font } = kit.useTokens();
  const shadow = 0.25;
  const mid = -ROW_H / 2;
  return (
    <framemodel id="sb-row">
      <Panel
        id="bg"
        tone="content"
        size={[colW, ROW_H]}
        corners="none"
        scriptevents
      />
      <Panel id="accent" tone="surface" size={[0.6, ROW_H]} hidden />
      <Label
        id="rank"
        tone="contentTextMuted"
        font="title"
        pos={[RANK_X, mid]}
        size={[6, ROW_H]}
        halign="center"
        valign="center2"
        textsize={1.3}
        text="0"
      />
      <CountryFlag
        id="flag"
        pos={[FLAG_X, -(ROW_H - 3.6) / 2]}
        size={[5.4, 3.6]}
      />
      {/* Club tags keep their own colors; the dark copy keeps light ones readable */}
      <label
        id="club_shadow"
        textcolor={color.surface}
        textfont={font.title}
        pos={[CLUB_X + shadow, mid - shadow]}
        size={[9, ROW_H]}
        valign="center2"
        textsize={1}
      />
      <label
        id="club"
        textcolor={color.contentTextMuted}
        textfont={font.title}
        pos={[CLUB_X, mid]}
        z-index={1}
        size={[9, ROW_H]}
        valign="center2"
        textsize={1}
      />
      <Label
        id="name"
        tone="contentText"
        font="body"
        pos={[CLUB_X, mid]}
        size={[40, ROW_H]}
        valign="center2"
        textsize={1.5}
      />
      <frame id="right" pos={[colW, 0]}>
        <Label
          id="score"
          tone="contentText"
          font="title"
          pos={[SCORE_X, mid]}
          size={[TIME_W, ROW_H]}
          halign="right"
          valign="center2"
          textsize={1.4}
        />
        <Label
          id="best"
          tone="contentTextMuted"
          font="title"
          pos={[SCORE_X - POINTS_W - SCORE_GAP, mid]}
          size={[BEST_W, ROW_H]}
          halign="right"
          valign="center2"
          textsize={1.1}
          hidden
        />
        <Label
          id="custom"
          tone="contentText"
          font="title"
          pos={[-20, mid]}
          size={[14, ROW_H]}
          halign="right"
          valign="center2"
          textsize={1.1}
        />
        <Label
          id="round"
          tone="contentText"
          font="title"
          pos={[-20, mid]}
          size={[8, ROW_H]}
          halign="right"
          valign="center2"
          textsize={1.1}
        />
        <Label
          id="status"
          tone="contentTextMuted"
          pos={[-20, mid]}
          size={[5, ROW_H]}
          halign="right"
          valign="center2"
          textsize={1.2}
        />
      </frame>
    </framemodel>
  );
}

// The headings over one column of rows
function ColumnLegend({
  column,
  x,
  colW,
}: {
  column: number;
  x: number;
  colW: number;
}) {
  const y = -HEADER_H - 1.5 - LEGEND_H / 2;
  const common = {
    tone: "textMuted" as const,
    font: "title" as const,
    valign: "center2" as const,
    textsize: 0.8,
  };
  return (
    <frame pos={[x, 0]}>
      <Label
        {...common}
        pos={[RANK_X, y]}
        size={[5, LEGEND_H]}
        halign="center"
        text="#"
      />
      <Label
        {...common}
        id={`sb_legend_name_${column}`}
        pos={[CLUB_X, y]}
        size={[colW / 2, LEGEND_H]}
        text="PLAYER"
      />
      <Label
        {...common}
        id={`sb_legend_score_${column}`}
        pos={[colW + SCORE_X, y]}
        size={[TIME_W, LEGEND_H]}
        halign="right"
        text="TIME"
      />
      <Label
        {...common}
        id={`sb_legend_best_${column}`}
        pos={[colW + SCORE_X - POINTS_W - SCORE_GAP, y]}
        size={[BEST_W, LEGEND_H]}
        halign="right"
        text="BEST"
        hidden
      />
    </frame>
  );
}

function DefaultScoreboard(props: WidgetRenderProps) {
  const { width, height, rows } = readData(props);
  const colW = columnWidth(width);
  const listH = height + LIST_Y - PAD;
  const textW = width / 2 - 24;
  return (
    <Manialink id={props.id} name={`TMCP:${props.id}`} layer="ScoresTable">
      <ScriptPrelude />
      <ScoreboardScript width={width} rows={rows} />
      <RowModel colW={colW} />
      <frame pos={[-width / 2, height / 2]} z-index={10}>
        <Panel tone="surface" size={[width, HEADER_H]} corners="top" />
        <Label
          id="sb_map"
          tone="text"
          font="title"
          pos={[PAD + 1, -5.2]}
          size={[textW, 6]}
          valign="center2"
          textsize={2.4}
        />
        <Label
          id="sb_author"
          tone="textMuted"
          font="title"
          pos={[PAD + 1, -10.2]}
          size={[textW, 4]}
          valign="center2"
          textsize={0.9}
        />
        <Label
          id="sb_team_score"
          tone="text"
          font="title"
          pos={[width / 2, -HEADER_H / 2]}
          size={[40, 8]}
          halign="center"
          valign="center2"
          textsize={2.8}
          hidden
        />
        <Label
          id="sb_mode"
          tone="text"
          font="title"
          pos={[width - PAD - 1, -5.2]}
          size={[textW, 6]}
          halign="right"
          valign="center2"
          textsize={2.4}
        />
        <Label
          id="sb_map_small"
          tone="textMuted"
          font="title"
          pos={[width - PAD - 1, -10.2]}
          size={[textW, 4]}
          halign="right"
          valign="center2"
          textsize={0.9}
        />
        <Panel
          tone="surfaceAlt"
          pos={[0, -HEADER_H]}
          size={[width, height - HEADER_H]}
          corners="bottom"
        />
        <ColumnLegend column={0} x={PAD} colW={colW} />
        <ColumnLegend column={1} x={PAD + colW + COLUMN_GAP} colW={colW} />
        <frame id="sb_rows" pos={[PAD, LIST_Y]} size={[width - 2 * PAD, listH]}>
          {Array.from({ length: rows * 2 }, (_, index) => (
            <frameinstance
              modelid="sb-row"
              pos={[
                index < rows ? 0 : colW + COLUMN_GAP,
                -(index % rows) * STEP,
              ]}
              hidden
            />
          ))}
        </frame>
      </frame>
    </Manialink>
  );
}

export const ScoreboardPage = slot<WidgetRenderProps>(
  "scoreboard/page",
  DefaultScoreboard,
);

// Only refreshes the round progress, so an open scoreboard keeps its scroll position
export function ScoreboardUpdate(props: WidgetRenderProps) {
  const { meta } = readData(props);
  const int = (n: number) => Math.trunc(Number(n) || 0);
  return (
    <Manialink id={props.id}>
      <Script.Main id="meta">{`
${META_DECLARES}
TmcpSb_Round = ${int(meta.round)};
TmcpSb_RoundsLimit = ${int(meta.roundsLimit)};
TmcpSb_PointsLimit = ${int(meta.pointsLimit)};
TmcpSb_WarmUp = ${meta.warmUp ? "True" : "False"};
TmcpSb_WarmUpRound = ${int(meta.warmUpRound)};
TmcpSb_WarmUpTotal = ${int(meta.warmUpTotal)};
TmcpSb_ReverseCup = ${meta.reverseCup ? "True" : "False"};
TmcpSb_Mode = "${String(meta.mode ?? "").replace(/[^A-Za-z0-9 ]/g, "")}";
`}</Script.Main>
    </Manialink>
  );
}
