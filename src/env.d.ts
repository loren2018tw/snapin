declare global {
  interface Window {
    electronAPI?: {
      quitApp: () => Promise<void>;
      hideWindow: () => Promise<void>;
      toggleWhiteboard: (isWhiteboardMode: boolean) => void;
      send: (channel: string, ...args: unknown[]) => void;
      on: (channel: string, callback: (...args: unknown[]) => void) => void;
      onClearDrawing: (callback: () => void) => void;
    };
  }
}

export {};
