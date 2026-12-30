declare global {
  interface Window {
    desktopPrint?: {
      printReceipt: (payload: { html: string; printerName?: string; paperWidth?: string; copies?: number }) => Promise<{ ok: boolean; error?: string; copies?: number }>;
      listPrinters: () => Promise<Array<{ name: string; displayName?: string; description?: string; isDefault?: boolean; status?: number }>>;
      testPrint: (payload: { html?: string; printerName?: string; paperWidth?: string }) => Promise<{ ok: boolean; error?: string }>;
      openCashDrawer: (payload: { printerName?: string }) => Promise<{ ok: boolean; error?: string }>;
    };
  }
}
export {};
