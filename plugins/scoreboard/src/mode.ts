import { GAME_MODE_SCRIPTS } from "@tmcontrolpanel/plugin-sdk";

// "Trackmania/TM_Rounds_Online.Script.txt" -> "Rounds"; unknown scripts lose their path and affixes
export function modeName(script: string | undefined): string {
  if (!script) return "";
  const known = GAME_MODE_SCRIPTS.find(
    (entry) => entry.file.toLowerCase() === script.toLowerCase(),
  );
  const name =
    known?.label ??
    script
      .replace(/^.*[\\/]/, "")
      .replace(/\.Script\.txt$/i, "")
      .replace(/^TM_/i, "")
      .replace(/_Online$/i, "")
      .replace(/_/g, " ");
  // Ends up in a ManiaScript string, so keep it to plain characters
  return name
    .replace(/[^A-Za-z0-9 ]/g, "")
    .trim()
    .slice(0, 40);
}
