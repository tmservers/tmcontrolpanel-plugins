import type { WidgetRenderProps } from "@tmcontrolpanel/plugin-sdk";
import {
  CountryFlag,
  Label,
  Panel,
  WidgetFrame,
} from "@tmcontrolpanel/plugin-sdk/ui";
import { slot } from "maniatsx/theme";
import { Manialink } from "maniatsx";
import { client, ml, Publish, type Integer, type Real } from "maniatsx/client";
import {
  CAnimManager,
  CMlFrame,
  CMlLabel,
  CMlQuad,
  MathLib,
  TextLib,
  vec2,
} from "maniatsx/maniascript";
import type { BoardData } from "./types";

interface ClientRecord {
  rank: Integer;
  login: string;
  name: string;
  time: Integer;
  timeText: string;
}

const EMPTY_RECORDS: ClientRecord[] = [];
const records = client.shared<ClientRecord[]>("records", EMPTY_RECORDS);
const title = client.shared<string>("title", "Local Records");
const previousRecords = client.state<ClientRecord[]>([]);
const recordsFrameRef = client.ref<CMlFrame>();

const formatClientTime = client.fn((time: Integer): string => {
  if (time <= 0) return "--:--.---";
  let seconds: Integer = time / 1000;
  const minutes: Integer = seconds / 60;
  const milliseconds: Integer = time - seconds * 1000;
  seconds = seconds - minutes * 60;
  let secondText = TextLib.ToText(seconds);
  let msText = TextLib.ToText(milliseconds);
  if (seconds < 10) secondText = "0" + secondText;
  if (milliseconds < 10) msText = "00" + msText;
  else if (milliseconds < 100) msText = "0" + msText;
  if (minutes > 0)
    return TextLib.ToText(minutes) + ":" + secondText + "." + msText;
  return secondText + "." + msText;
});

function ClientBehavior({ rowStep = 5.25 }: { rowStep?: Real } = {}) {
  client.onInit(() => {
    const frame = recordsFrameRef.control;
    frame.ScrollActive = true;
    frame.ScrollMin = vec2(0.0, 0.0);
    frame.ScrollMax = vec2(0.0, 0.0);
  });

  client.watch(records, () => {
    const frame = recordsFrameRef.control;
    let localLogin = "";
    if (ml.LocalUser !== null) localLogin = ml.LocalUser.Login;
    let index: Integer = 0;
    for (const record of records.value) {
      if (index >= 100) break;
      const row = frame.Controls[index + 1] as CMlFrame;
      const highlight = row.Controls[2] as CMlQuad;
      if (record.login === localLogin) highlight.Show();
      else highlight.Hide();
      (row.Controls[3] as CMlLabel).SetText(TextLib.ToText(record.rank));
      (row.Controls[4] as CMlQuad).DataAttributeSet("login", record.login);
      (row.Controls[5] as CMlLabel).SetText(record.name);
      (row.Controls[6] as CMlLabel).SetText(record.timeText);
      row.Show();
      index = index + 1;
    }
    while (index < 100) {
      const row = frame.Controls[index + 1] as CMlFrame;
      (row.Controls[4] as CMlQuad).DataAttributeSet("login", "");
      row.Hide();
      index = index + 1;
    }
    let maxY = MathLib.ToReal(records.value.length) * rowStep - 42.0;
    if (maxY < 0.0) maxY = 0.0;
    frame.ScrollMax = vec2(0.0, maxY);

    for (const previous of previousRecords.value) {
      // keyof can't search an array of structs, so count the row instead
      let rowIndex: Integer = 0;
      for (const current of records.value) {
        if (
          current.login === previous.login &&
          current.login !== "-" &&
          current.time > 0 &&
          current.time < previous.time
        ) {
          const row = frame.Controls[rowIndex + 1] as CMlFrame;
          const box = row.Controls[7] as CMlFrame;
          (box.Controls[1] as CMlLabel).SetText(
            "-" + formatClientTime(previous.time - current.time),
          );
          if (ml.AnimMgr !== null) {
            ml.AnimMgr.Flush(box);
            ml.AnimMgr.Add(
              box,
              "<frame pos='40.5 0' />",
              600,
              CAnimManager.EAnimManagerEasing.ExpInOut,
            );
            ml.AnimMgr.AddChain(
              box,
              "<frame pos='40.5 0' />",
              3000,
              CAnimManager.EAnimManagerEasing.ExpInOut,
            );
            ml.AnimMgr.AddChain(
              box,
              "<frame pos='56 0' />",
              600,
              CAnimManager.EAnimManagerEasing.ExpInOut,
            );
          }
          break;
        }
        rowIndex = rowIndex + 1;
      }
    }
    previousRecords.value = records.value;
  });

  return null;
}

function DefaultLocalLeaderboardWidget(props: WidgetRenderProps) {
  return (
    <WidgetFrame {...props}>
      <ClientBehavior />
      <Panel tone="surface" size={[55, 5]} />
      <Label
        tone="text"
        font="title"
        pos={[27.5, -2.25]}
        size={[55, 5]}
        text={client.bind(() => title.value)}
        halign="center"
        valign="center"
        textsize={1}
      />
      <framemodel id="record-row">
        <Panel tone="surface" size={[5, 5]} />
        <Panel tone="content" pos={[5, 0]} size={[50, 5]} />
        <Panel
          tone="contentAlt"
          class="own-row"
          pos={[5, 0]}
          size={[50, 5]}
          hidden
        />
        <Label
          tone="text"
          font="title"
          pos={[2.4, -2.25]}
          size={[5, 5]}
          text="0"
          halign="center"
          valign="center"
          textsize={1.25}
        />
        <CountryFlag pos={[6.25, -1]} size={[4.5, 3]} />
        <Label
          tone="contentText"
          font="body"
          pos={[12, -2.25]}
          size={[27, 5]}
          text="-"
          valign="center"
          textsize={1.2}
        />
        <Label
          tone="contentText"
          font="title"
          pos={[53, -2.25]}
          size={[12.5, 5]}
          text="--:--.---"
          valign="center"
          halign="right"
          textsize={1}
        />
        <frame pos={[56, 0]} size={[14.5, 5]} z-index={1}>
          <Panel tone="surfaceAlt" size={[14.5, 5]} />
          <Label
            tone="text"
            font="title"
            pos={[7.25, -2.25]}
            size={[14.5, 5]}
            text="-00.000"
            halign="center"
            valign="center"
            textsize={1}
          />
        </frame>
      </framemodel>
      <frame
        id="records"
        ref={recordsFrameRef}
        pos={[0, -5.25]}
        size={[55, 42]}
      >
        <Panel tone="content" size={[55, 525]} opacity={0} scriptevents />
        {Array.from({ length: 100 }, (_, index) => (
          <frameinstance modelid="record-row" pos={[0, -index * 5.25]} />
        ))}
      </frame>
    </WidgetFrame>
  );
}

function BroadcastLocalLeaderboardWidget(props: WidgetRenderProps) {
  return (
    <WidgetFrame {...props}>
      <ClientBehavior rowStep={5} />
      <Panel tone="surface" size={[55, 5]} />
      <Label
        tone="text"
        font="title"
        pos={[1.5, -2.25]}
        size={[53.5, 5]}
        text={client.bind(() => title.value)}
        textprefix="$t"
        valign="center"
        textsize={0.9}
      />
      <framemodel id="record-row">
        <Panel tone="surface" size={[5, 5]} />
        <Panel tone="content" pos={[5, 0]} size={[50, 5]} />
        <Panel
          tone="contentAlt"
          class="own-row"
          pos={[5, 0]}
          size={[50, 5]}
          hidden
        />
        <Label
          tone="text"
          font="title"
          pos={[2.4, -2.25]}
          size={[5, 5]}
          text="0"
          halign="center"
          valign="center"
          textsize={1.25}
        />
        <CountryFlag pos={[6.25, -1]} size={[4.5, 3]} />
        <Label
          tone="contentText"
          font="body"
          pos={[12, -2.25]}
          size={[27, 5]}
          text="-"
          valign="center"
          textsize={1.2}
        />
        <Label
          tone="contentText"
          font="title"
          pos={[53, -2.25]}
          size={[12.5, 5]}
          text="--:--.---"
          valign="center"
          halign="right"
          textsize={1}
        />
        <frame pos={[56, 0]} size={[14.5, 5]} z-index={1}>
          <Panel tone="surfaceAlt" size={[14.5, 5]} />
          <Label
            tone="text"
            font="title"
            pos={[7.25, -2.25]}
            size={[14.5, 5]}
            text="-00.000"
            halign="center"
            valign="center"
            textsize={1}
          />
        </frame>
      </framemodel>
      <frame id="records" ref={recordsFrameRef} pos={[0, -5]} size={[55, 42]}>
        <Panel tone="content" size={[55, 525]} opacity={0} scriptevents />
        {Array.from({ length: 100 }, (_, index) => (
          <frameinstance modelid="record-row" pos={[0, -index * 5]} />
        ))}
      </frame>
    </WidgetFrame>
  );
}

export const LocalLeaderboardWidget = slot<WidgetRenderProps>(
  "local-leaderboard/widget",
  DefaultLocalLeaderboardWidget,
  { broadcast: BroadcastLocalLeaderboardWidget },
);

export function LocalLeaderboardUpdate(props: WidgetRenderProps) {
  const data = props.data as BoardData | undefined;
  const published: ClientRecord[] = (data?.records ?? [])
    .slice(0, 100)
    .map((record, index) => ({
      rank: index + 1,
      login: record.login ?? "-",
      name: record.nickName,
      time: record.time,
      timeText: formatTime(record.time),
    }));
  return (
    <Manialink id={props.id}>
      <Publish to={records} value={published} />
      <Publish to={title} value={data?.title ?? "Local Records"} />
    </Manialink>
  );
}

function formatTime(time: number): string {
  if (time <= 0) return "--:--.---";
  const totalSeconds = Math.floor(time / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  const milliseconds = time - totalSeconds * 1000;
  return `${minutes > 0 ? `${minutes}:` : ""}${String(seconds).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
}
