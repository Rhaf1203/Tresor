import { useEffect } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { Document, Folder, Kit } from "../types";
import { supabase } from "./supabase";
import { pullProfileData } from "./sync";
import { pullKeepingUnsynced } from "./syncQueue";
import { saveDocs, saveFolders } from "../storage";
import { saveKits } from "./kits";

interface VaultHandlers {
  setDocuments: Dispatch<SetStateAction<Document[]>>;
  setFolders: Dispatch<SetStateAction<Folder[]>>;
  setKits: Dispatch<SetStateAction<Kit[]>>;
  setViewDoc: Dispatch<SetStateAction<Document | null>>;
}

/**
 * Subscribes to realtime changes on this profile's documents, folders and kits
 * so edits made on another device flow into the local cache and UI. The
 * currently open document is reconciled against the refreshed list (closed if
 * it was deleted elsewhere).
 */
export function useRealtimeVault(userId: string, pid: string, handlers: VaultHandlers): void {
  const { setDocuments, setFolders, setKits, setViewDoc } = handlers;
  useEffect(() => {
    const refresh = () =>
      pullKeepingUnsynced(async () => {
        const { documents, folders, kits } = await pullProfileData(userId, pid);
        return { documents: { [pid]: documents }, folders: { [pid]: folders }, kits: { [pid]: kits } };
      })
        .then(({ documents: { [pid]: docs }, folders: { [pid]: flds }, kits: { [pid]: kts } }) => {
          saveDocs(docs, pid);    setDocuments(docs);
          saveFolders(flds, pid); setFolders(flds);
          saveKits(kts, pid);     setKits(kts);
          setViewDoc(prev => prev ? (docs.find(d => d.id === prev.id) ?? null) : null);
        })
        .catch(console.error);

    const ch = supabase
      .channel(`tresor-vault-${pid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "documents", filter: `profile_id=eq.${pid}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "folders",   filter: `profile_id=eq.${pid}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "kits",      filter: `profile_id=eq.${pid}` }, refresh)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [pid, userId]);
}
