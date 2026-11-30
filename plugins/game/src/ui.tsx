import {
  Label,
  Page,
  Panel,
  ScriptPrelude,
  Select,
  WindowFrame,
  kit,
} from "@tmcontrolpanel/plugin-sdk/ui";
import type { WidgetRenderProps } from "@tmcontrolpanel/plugin-sdk";
import { Script, ms, type Node } from "maniatsx";
import { slot } from "maniatsx/theme";
import type { GameSettingRow, GameWindowData, Pager } from "./types";

// Inner area of the 140 x 81 window, after 2 units of padding
const WIDTH = 136;
const TABS_H = 5;
const TILES_Y = -6.2;
const TILES_H = 9;
const HEAD_Y = -16.4;
const HEAD_H = 4;
const ROWS_Y = HEAD_Y - HEAD_H;
const MAP_ROW_H = 4.4;
const SETTING_ROW_H = 5.5;
const STATUS_Y = -65.6;
const FOOTER_Y = -73.4;
const BUTTON_H = 3.6;
const OK = "0A4";
const ALERT = "F00";

interface ButtonProps {
  pos: [number, number];
  width: number;
  height?: number;
  label: string;
  action?: string;
  alt?: boolean;
  disabled?: boolean;
}

function Button(props: ButtonProps) {
  const height = props.height ?? BUTTON_H;
  const dim = props.disabled ? 0.3 : undefined;
  return (
    <frame pos={props.pos} size={[props.width, height]}>
      <Panel
        tone={props.alt ? "surfaceAlt" : "surface"}
        size={[props.width, height]}
        opacity={dim}
        action={props.disabled ? undefined : props.action}
      />
      <Label
        tone="text"
        font="title"
        pos={[props.width / 2, -height / 2]}
        size={[props.width - 1, height]}
        text={props.label}
        halign="center"
        valign="center2"
        textsize={0.8}
        opacity={dim}
      />
    </frame>
  );
}

function Tile(props: {
  x: number;
  width: number;
  title: string;
  bar?: "surface" | "surfaceAlt";
  children?: Node;
}) {
  return (
    // Unsized so an open select list isn't clipped
    <frame pos={[props.x, 0]}>
      {props.bar && <Panel tone={props.bar} size={[0.6, TILES_H]} />}
      <Label
        tone="contentTextMuted"
        font="title"
        pos={[1.8, -1.8]}
        size={[props.width - 2.5, 3]}
        text={props.title}
        valign="center2"
        textsize={0.6}
      />
      {props.children}
    </frame>
  );
}

function TileValue(props: { width: number; text: string; muted?: string }) {
  return (
    <>
      <Label
        tone="contentText"
        font="title"
        pos={[1.8, -5.6]}
        size={[props.width - 2.5, 4]}
        text={props.text}
        valign="center2"
        textsize={1.2}
      />
      {props.muted ? (
        <Label
          tone="contentTextMuted"
          font="body"
          pos={[1.8, -8]}
          size={[props.width - 2.5, 2.5]}
          text={props.muted}
          valign="center2"
          textsize={0.6}
        />
      ) : null}
    </>
  );
}

function Header(props: {
  columns: { x: number; width: number; title: string; right?: boolean }[];
}) {
  return (
    <frame pos={[0, HEAD_Y]} size={[WIDTH, HEAD_H]}>
      <Panel tone="surface" size={[WIDTH, HEAD_H]} />
      {props.columns.map((column) => (
        <Label
          tone="text"
          font="title"
          pos={[column.right ? column.x + column.width : column.x, -HEAD_H / 2]}
          size={[column.width, HEAD_H]}
          text={column.title}
          halign={column.right ? "right" : "left"}
          valign="center2"
          textsize={0.8}
        />
      ))}
    </frame>
  );
}

const TAG_W = 7.6;
const TAG_H = 2.6;

function Tag(props: { x: number; text: string; current: boolean }) {
  return (
    <frame pos={[props.x, -(MAP_ROW_H - TAG_H) / 2]}>
      <Panel
        tone={props.current ? "content" : "surfaceAlt"}
        size={[TAG_W, TAG_H]}
      />
      <Label
        tone={props.current ? "contentText" : "text"}
        font="title"
        pos={[TAG_W / 2, -TAG_H / 2]}
        size={[TAG_W - 1.2, TAG_H]}
        text={props.text}
        halign="center"
        valign="center2"
        textsize={0.5}
      />
    </frame>
  );
}

function MapsTab({ data }: { data: GameWindowData }) {
  const { color } = kit.useTokens();
  return (
    <>
      {/* Above the table so the open script list covers the rows */}
      <frame pos={[0, TILES_Y]} z-index={10}>
        <Tile x={0} width={40} title="CURRENT MAP" bar="surface">
          <TileValue width={40} text={data.overview.currentMap} />
        </Tile>
        <Tile x={42} width={40} title="NEXT MAP" bar="surfaceAlt">
          <TileValue width={40} text={data.overview.nextMap} />
        </Tile>
        <Tile x={84} width={52} title="SCRIPT (NEXT MAP)">
          <Select
            name={data.entries.scriptName}
            value={data.overview.scriptName}
            options={data.overview.scriptOptions}
            pos={[1.2, -3.4]}
            width={39}
            custom={{ label: "Custom script…" }}
          />
          <Button
            pos={[41.5, -3.4]}
            width={10.5}
            height={5}
            label="Set"
            action={data.actions.applyScriptName}
          />
        </Tile>
      </frame>
      <Header
        columns={[
          { x: 1, width: 6, title: "#" },
          { x: 8, width: 52, title: "Map" },
          { x: 64, width: 24, title: "Author" },
          { x: 90, width: 44, title: "Actions", right: true },
        ]}
      />
      {data.maps.rows.map((row, index) => {
        const tone = row.current ? "text" : "contentText";
        return (
          <frame
            pos={[0, ROWS_Y - index * MAP_ROW_H]}
            size={[WIDTH, MAP_ROW_H]}
          >
            {row.current ? (
              <Panel tone="surfaceAlt" size={[WIDTH, MAP_ROW_H]} />
            ) : index % 2 === 1 ? (
              <Panel
                tone="contentAlt"
                size={[WIDTH, MAP_ROW_H]}
                opacity={0.6}
              />
            ) : null}
            {row.next ? (
              <quad
                pos={[0, -MAP_ROW_H + 0.35]}
                size={[WIDTH, 0.35]}
                bgcolor={color.surfaceAlt}
              />
            ) : null}
            <Label
              tone={row.current ? "textMuted" : "contentTextMuted"}
              font={row.current || row.next ? "title" : "body"}
              pos={[1, -MAP_ROW_H / 2]}
              size={[6, MAP_ROW_H]}
              text={String(row.number)}
              valign="center2"
              textsize={0.85}
            />
            <Label
              tone={tone}
              font="body"
              pos={[8, -MAP_ROW_H / 2]}
              size={row.current || row.next ? [45, MAP_ROW_H] : [54, MAP_ROW_H]}
              text={row.name}
              valign="center2"
              textsize={0.9}
            />
            {row.current ? <Tag x={54.4} text="NOW" current /> : null}
            {row.next ? <Tag x={54.4} text="NEXT" current={false} /> : null}
            <Label
              tone={row.current ? "textMuted" : "contentTextMuted"}
              font="body"
              pos={[64, -MAP_ROW_H / 2]}
              size={[24, MAP_ROW_H]}
              text={row.author}
              valign="center2"
              textsize={0.85}
            />
            <Button
              pos={[92, -0.4]}
              width={13}
              label="Jump"
              action={row.jumpAction}
              disabled={row.current}
            />
            <Button
              pos={[106.5, -0.4]}
              width={13}
              label="Next"
              action={row.nextAction}
              alt
              disabled={row.current || row.next}
            />
            <Button
              pos={[121, -0.4]}
              width={15}
              label={row.removeConfirm ? "Confirm" : "Remove"}
              action={row.removeAction}
              alt={!row.removeConfirm}
              disabled={row.current}
            />
          </frame>
        );
      })}
    </>
  );
}

function SettingValue({ row }: { row: GameSettingRow }) {
  const { color } = kit.useTokens();
  if (row.type === "boolean") {
    const on = row.value === "true";
    return (
      <>
        <frame pos={[0, -0.75]} size={[7, 4]}>
          <Panel
            tone={on ? "surface" : "contentAlt"}
            size={[7, 4]}
            action={row.toggleAction ?? undefined}
          />
          {on ? null : (
            <quad pos={[0, -3.75]} size={[7, 0.25]} bgcolor={color.surface} />
          )}
          <Label
            tone={on ? "text" : "contentTextMuted"}
            font="title"
            pos={[3.5, -2]}
            size={[7, 4]}
            text={on ? "ON" : "OFF"}
            halign="center"
            valign="center2"
            textsize={0.75}
          />
        </frame>
        {row.changed ? (
          <Label
            tone="contentTextMuted"
            font="body"
            pos={[8.5, -2.75]}
            size={[14, 3]}
            text={`was ${on ? "OFF" : "ON"}`}
            valign="center2"
            textsize={0.6}
          />
        ) : null}
      </>
    );
  }
  // Same look as the eCircuitMania API key entry
  return (
    <frame size={[36, 5.25]}>
      <entry
        id={row.entry}
        class="game-setting"
        name={row.entry}
        default={row.value}
        pos={[0, -2.5]}
        size={[36, 5]}
        textsize={1}
        textfont="GameFontRegular"
        textcolor={color.contentText}
        focusareacolor1={color.contentAlt}
        focusareacolor2={color.contentAlt}
        valuetype="Ml_String"
        valign="center"
      />
      <quad
        pos={[0, -5]}
        size={[36, 0.25]}
        bgcolor={row.invalid ? ALERT : color.surface}
      />
    </frame>
  );
}

// Sends the draft once an edited setting loses focus, so the window marks it unsaved
function DraftWatch({ action }: { action: string }) {
  return (
    <>
      <Script.Globals id="game-draft">{ms`
declare Text[Text] GameDraft_Last;
`}</Script.Globals>
      <Script.Loop id="game-draft">{ms`
Page.GetClassChildren("game-setting", Page.MainFrame, True);
foreach (Control in Page.GetClassChildren_Result) {
  declare CMlEntry Entry <=> (Control as CMlEntry);
  if (!GameDraft_Last.existskey(Entry.ControlId)) GameDraft_Last[Entry.ControlId] = Entry.Value;
  if (!Entry.IsFocused && Entry.Value != GameDraft_Last[Entry.ControlId]) {
    GameDraft_Last[Entry.ControlId] = Entry.Value;
    TriggerPageAction(${action});
  }
}
`}</Script.Loop>
    </>
  );
}

function ScriptTab({ data }: { data: GameWindowData }) {
  const pending = data.script.pending;
  return (
    <>
      <DraftWatch action={data.actions.draft} />
      <frame pos={[0, TILES_Y]} size={[WIDTH, TILES_H]}>
        <Tile x={0} width={104} title="MODE SCRIPT" bar="surface">
          <TileValue
            width={104}
            text={data.script.name || "-"}
            muted={data.script.description}
          />
        </Tile>
        <Tile x={106} width={30} title="UNSAVED" bar="surface">
          <TileValue
            width={30}
            text={
              pending ? `${pending} change${pending === 1 ? "" : "s"}` : "None"
            }
          />
        </Tile>
      </frame>
      <Header
        columns={[
          { x: 2, width: 38, title: "Setting" },
          { x: 41, width: 52, title: "Description" },
          { x: 96, width: 38, title: "Value" },
        ]}
      />
      {data.script.rows.map((row, index) => (
        <frame
          pos={[0, ROWS_Y - index * SETTING_ROW_H]}
          size={[WIDTH, SETTING_ROW_H]}
        >
          {row.changed ? (
            <Panel tone="surface" size={[0.6, SETTING_ROW_H]} />
          ) : null}
          <Label
            tone="contentText"
            font={row.changed ? "title" : "body"}
            pos={[2, -SETTING_ROW_H / 2]}
            size={[38, SETTING_ROW_H]}
            text={row.name}
            valign="center2"
            textsize={0.85}
          />
          <Label
            tone="contentTextMuted"
            font="body"
            pos={[41, -SETTING_ROW_H / 2]}
            size={[53, SETTING_ROW_H]}
            text={row.description}
            valign="center2"
            textsize={0.8}
          />
          <frame pos={[96, -0.1]} size={[38, SETTING_ROW_H]}>
            <SettingValue row={row} />
          </frame>
        </frame>
      ))}
    </>
  );
}

// The server's map files, opened with Add maps from the rotation
function AddMapsView({ data }: { data: GameWindowData }) {
  const { color } = kit.useTokens();
  return (
    <>
      <frame pos={[0, TILES_Y]} size={[WIDTH, TILES_H]}>
        <Button
          pos={[0, -2]}
          width={16}
          height={5}
          label="‹ Rotation"
          action={data.actions.rotation}
          alt
        />
        <Label
          tone="contentText"
          font="title"
          pos={[18, -4.5]}
          size={[26, 5]}
          text="Add maps"
          valign="center2"
          textsize={1.3}
        />
        <Label
          tone="contentTextMuted"
          font="body"
          pos={[36, -4.6]}
          size={[20, 5]}
          text="server files"
          valign="center2"
          textsize={0.8}
        />
        {/* Same look as the eCircuitMania API key entry */}
        <entry
          name={data.entries.mapFilter}
          default={data.addMaps.filter}
          pos={[58, -4.5]}
          size={[64, 5]}
          textsize={1}
          textfont="GameFontRegular"
          textcolor={color.contentText}
          focusareacolor1={color.contentAlt}
          focusareacolor2={color.contentAlt}
          valuetype="Ml_String"
          valign="center"
        />
        <quad pos={[58, -7]} size={[64, 0.25]} bgcolor={color.surface} />
        <Button
          pos={[123.5, -2]}
          width={12.5}
          height={5}
          label="Filter"
          action={data.actions.filter}
        />
      </frame>
      <Header
        columns={[
          { x: 1, width: 30, title: "Folder" },
          { x: 33, width: 52, title: "Map file" },
          { x: 86, width: 16, title: "Status" },
          { x: 100, width: 34, title: "Actions", right: true },
        ]}
      />
      {data.addMaps.rows.length === 0 ? (
        <Label
          tone="contentTextMuted"
          font="body"
          pos={[WIDTH / 2, ROWS_Y - 8]}
          size={[WIDTH, 5]}
          text={
            data.addMaps.filter
              ? "No map files match the filter"
              : "No map files found"
          }
          halign="center"
          valign="center2"
          textsize={1}
        />
      ) : null}
      {data.addMaps.rows.map((row, index) => (
        <frame pos={[0, ROWS_Y - index * MAP_ROW_H]} size={[WIDTH, MAP_ROW_H]}>
          {index % 2 === 1 ? (
            <Panel tone="contentAlt" size={[WIDTH, MAP_ROW_H]} opacity={0.6} />
          ) : null}
          <Label
            tone="contentTextMuted"
            font="body"
            pos={[1, -MAP_ROW_H / 2]}
            size={[30, MAP_ROW_H]}
            text={row.folder || "-"}
            valign="center2"
            textsize={0.85}
          />
          <Label
            tone="contentText"
            font="body"
            pos={[33, -MAP_ROW_H / 2]}
            size={[52, MAP_ROW_H]}
            text={row.file}
            valign="center2"
            textsize={0.9}
          />
          {row.inRotation ? (
            <Label
              tone="contentTextMuted"
              font="body"
              pos={[86, -MAP_ROW_H / 2]}
              size={[16, MAP_ROW_H]}
              text="In rotation"
              textprefix="$i"
              valign="center2"
              textsize={0.8}
            />
          ) : null}
          <Button
            pos={[104, -0.4]}
            width={12}
            label="Add"
            action={row.addAction}
            disabled={row.inRotation}
          />
          <Button
            pos={[117.5, -0.4]}
            width={18.5}
            label="Play next"
            action={row.insertAction}
            alt
            disabled={row.inRotation}
          />
        </frame>
      ))}
    </>
  );
}

function Footer({ data }: { data: GameWindowData }) {
  const maps = data.tab === "maps";
  const adding = maps && data.view === "add";
  const pager: Pager = adding ? data.addMaps : maps ? data.maps : data.script;
  return (
    <frame pos={[0, FOOTER_Y]} size={[WIDTH, BUTTON_H]}>
      {adding ? null : maps ? (
        <>
          <Button
            pos={[0, 0]}
            width={22}
            label="Restart map"
            action={data.actions.restart}
          />
          <Button
            pos={[23.5, 0]}
            width={19}
            label="Skip map"
            action={data.actions.skip}
          />
          {data.fileManager ? (
            <Button
              pos={[61.5, 0]}
              width={18}
              label="Add maps"
              action={data.actions.addMaps}
            />
          ) : null}
        </>
      ) : (
        <>
          <Button
            pos={[0, 0]}
            width={22}
            label="Save changes"
            action={data.actions.save}
          />
          <Button
            pos={[23.5, 0]}
            width={19}
            label="Discard"
            action={data.actions.discard}
            alt
          />
        </>
      )}
      <Button
        pos={adding ? [0, 0] : [44, 0]}
        width={16}
        label="Refresh"
        action={data.actions.refresh}
        alt
      />
      <Label
        tone="contentText"
        font="body"
        pos={[103, -BUTTON_H / 2]}
        size={[24, BUTTON_H]}
        text={`${pager.from}-${pager.to} of ${pager.total}`}
        halign="right"
        valign="center2"
        textsize={0.8}
      />
      <Button
        pos={[104.5, 0]}
        width={11}
        label="‹ Prev"
        action={data.actions.prev}
        disabled={!pager.hasPrev}
      />
      <Label
        tone="contentText"
        font="body"
        pos={[120, -BUTTON_H / 2]}
        size={[7, BUTTON_H]}
        text={`${pager.page}/${pager.pages}`}
        halign="center"
        valign="center2"
        textsize={0.8}
      />
      <Button
        pos={[124.5, 0]}
        width={11.5}
        label="Next ›"
        action={data.actions.next}
        disabled={!pager.hasNext}
      />
    </frame>
  );
}

function DefaultGameWindow(props: WidgetRenderProps) {
  const data = props.data as GameWindowData;
  const { font } = kit.useTokens();
  const maps = data.tab === "maps";
  return (
    <Page id={props.id}>
      <ScriptPrelude />
      <WindowFrame id={props.id} title={props.title} size={[140, 81]}>
        <frame pos={[2, -2]} size={[WIDTH, 77]}>
          {[
            {
              title: "Map rotation",
              active: maps,
              action: data.actions.mapsTab,
            },
            {
              title: "Script settings",
              active: !maps,
              action: data.actions.scriptTab,
            },
          ].map((tab, index) => (
            <frame pos={[index * (WIDTH / 2), 0]} size={[WIDTH / 2, TABS_H]}>
              <Panel
                tone={tab.active ? "surface" : "contentAlt"}
                size={[WIDTH / 2, TABS_H]}
                action={tab.active ? undefined : tab.action}
              />
              <Label
                tone={tab.active ? "text" : "contentText"}
                font="title"
                pos={[WIDTH / 4, -TABS_H / 2]}
                size={[WIDTH / 2 - 2, TABS_H]}
                text={tab.title}
                halign="center"
                valign="center2"
                textsize={1}
              />
            </frame>
          ))}
          {!maps ? (
            <ScriptTab data={data} />
          ) : data.view === "add" ? (
            <AddMapsView data={data} />
          ) : (
            <MapsTab data={data} />
          )}
          {data.status ? (
            <frame pos={[0, STATUS_Y]} size={[WIDTH, BUTTON_H]}>
              <Panel tone="contentAlt" size={[WIDTH, BUTTON_H]} />
              <quad
                size={[0.6, BUTTON_H]}
                bgcolor={data.status.error ? ALERT : OK}
              />
              <label
                pos={[2, -BUTTON_H / 2]}
                size={[WIDTH - 3, BUTTON_H]}
                text={data.status.text}
                textfont={font.title}
                textcolor={data.status.error ? ALERT : OK}
                valign="center2"
                textsize={0.85}
              />
            </frame>
          ) : null}
          <Footer data={data} />
        </frame>
      </WindowFrame>
    </Page>
  );
}

export const GameWindow = slot<WidgetRenderProps>(
  "game/window",
  DefaultGameWindow,
);

export function gameWindowComponent(props: WidgetRenderProps) {
  return <GameWindow {...props} />;
}
