export interface Config {
  width?: number;
  height?: number;
}

// Round progress shown in the header; -1 when the mode has no such value
export interface ScoreboardMeta {
  round: number;
  roundsLimit: number;
  pointsLimit: number;
  warmUp: boolean;
  warmUpRound: number;
  warmUpTotal: number;
  // Points below zero then stand for last chance, eliminated or spectating
  reverseCup: boolean;
  // Display name of the game mode, letters, digits and spaces only
  mode: string;
}

export interface ScoreboardData {
  width: number;
  height: number;
  // Rows per column; teams mode uses two columns
  rows: number;
  meta: ScoreboardMeta;
}
