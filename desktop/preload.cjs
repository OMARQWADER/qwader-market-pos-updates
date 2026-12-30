const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktopPrint", {
  printReceipt: (payload) => ipcRenderer.invoke("desktop:print-receipt", payload),
  listPrinters: () => ipcRenderer.invoke("desktop:list-printers"),
  testPrint: (payload) => ipcRenderer.invoke("desktop:test-print", payload),
  openCashDrawer: (payload) => ipcRenderer.invoke("desktop:open-cash-drawer", payload),
});
