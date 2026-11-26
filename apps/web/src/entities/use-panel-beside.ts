import { useMainReaches } from "../hooks/use-main-reaches";

export const usePanelBeside = (): boolean => useMainReaches("--container-record-panel-beside");
