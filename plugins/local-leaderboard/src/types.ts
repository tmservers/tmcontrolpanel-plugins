export interface Config {
  limit?: number;
  title?: string;
  hideNativeRecords?: boolean;
}

export interface BoardRecord {
  login: string | null;
  nickName: string;
  time: number;
}

export interface BoardData {
  title: string;
  records: BoardRecord[];
}
