const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronPrint", {
  preview: () => ipcRenderer.invoke("print:preview"),
  previewHtml: (html) => ipcRenderer.invoke("print:html-preview", html),
});
