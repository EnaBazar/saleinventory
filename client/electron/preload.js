import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronPrint", {
  preview: () => ipcRenderer.invoke("print:preview"),
});