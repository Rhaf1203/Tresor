export interface Document {
  id: string;
  name: string;
  folderId: string;
  tags: string[];
  notes: string;
  filePath: string;
  originalName: string;
  dateAdded: string;
  fileType: string;
  fileSize: number;
  expirationDate?: string;  // ISO date string e.g. "2026-01-15"
  encrypted?: boolean;       // true when file was saved with AES-256-GCM
  docNumber?: string;        // e.g. TIN number, PhilHealth number, passport number
  storagePath?: string;      // Supabase Storage path — set on web, used for cloud fetch
}

export interface Folder {
  id: string;
  name: string;
}

export interface Profile {
  id: string;
  name: string;
  avatar: string;
  color: string;
  password?: string;
  autoLockMinutes?: number;  // default 5; 0 = disabled
}

export interface Kit {
  id: string;
  name: string;
  docIds: string[];
}

export type LogAction = "added" | "opened" | "previewed" | "deleted" | "edited" | "exported" | "downloaded" | "moved";

export interface LogEntry {
  id: string;
  action: LogAction;
  docName: string;
  timestamp: string;
  /** Where the action happened — set so cross-device logs are distinguishable. */
  device?: string;
}
