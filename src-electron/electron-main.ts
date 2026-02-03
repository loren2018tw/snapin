import { app, BrowserWindow, ipcMain, globalShortcut, Tray, Menu, screen } from 'electron';
import Store from 'electron-store';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

// needed in case process is undefined under Linux
const platform = process.platform || os.platform();
const currentDir = fileURLToPath(new URL('.', import.meta.url));
// console.log('Current Directory:', currentDir);

let mainWindow: BrowserWindow | undefined;
// toolbarWindow removed
let settingsWindow: BrowserWindow | undefined;
let tray: Tray | null = null;

// 預設設定
const defaultSettings = {
  pen1Color: '#ff0000', // 紅色
  traceColor: '#ffa500', // 橘色
  rectColor: '#0000ff', // 藍色
  lineWidth: 5,
};

const store = new Store();

let currentSettings = store.get('settings', defaultSettings);
let isWhiteboard = false; // 白板模式狀態

function createSettingsWindow() {
  if (settingsWindow) {
    settingsWindow.focus();
    return;
  }

  if (!mainWindow) {
    return;
  }

  const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize;

  settingsWindow = new BrowserWindow({
    width: 400,
    height: 490,
    x: Math.floor((screenWidth - 400) / 2),
    y: Math.floor((screenHeight - 450) / 2),
    parent: mainWindow,
    modal: true,
    title: '設定',
    frame: false, // 移除標題列和框架
    resizable: false,
    show: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false, // For easier IPC
      preload: path.resolve(
        currentDir,
        path.join(
          process.env.QUASAR_ELECTRON_PRELOAD_FOLDER,
          'electron-preload' + process.env.QUASAR_ELECTRON_PRELOAD_EXTENSION,
        ),
      ),
    },
  });

  if (process.env.DEV) {
    void settingsWindow.loadURL(process.env.APP_URL + '/settings.html');
  } else {
    void settingsWindow.loadFile('settings.html');
  }

  settingsWindow.once('ready-to-show', () => {
    settingsWindow?.show();
    settingsWindow?.webContents.send('settings-data', currentSettings);
  });

  settingsWindow.on('closed', () => {
    settingsWindow = undefined;
  });
}

async function createWindow() {
  /**
   * Initial window options
   */
  const {
    x: workX,
    y: workY,
    width: screenWidth,
    height: screenHeight,
  } = screen.getPrimaryDisplay().workArea;

  // 創建全螢幕視窗 (包含 Canvas 和 Toolbar)
  mainWindow = new BrowserWindow({
    width: screenWidth,
    height: screenHeight,
    x: workX,
    y: workY,
    frame: false,
    resizable: false,
    movable: false, // 不可移動
    fullscreen: false, // 不全螢幕，避免遮擋工作列
    alwaysOnTop: true,
    show: false,
    skipTaskbar: true,
    transparent: true,
    hasShadow: false, // Important for Linux/Mac transparency sometimes
    webPreferences: {
      contextIsolation: true,
      preload: path.resolve(
        currentDir,
        path.join(
          process.env.QUASAR_ELECTRON_PRELOAD_FOLDER,
          'electron-preload' + process.env.QUASAR_ELECTRON_PRELOAD_EXTENSION,
        ),
      ),
    },
  });

  // Enable click-through with forward mechanism
  mainWindow.setIgnoreMouseEvents(true, { forward: true });

  if (process.env.DEV) {
    await mainWindow.loadURL(process.env.APP_URL);
  } else {
    await mainWindow.loadFile('index.html');
  }

  mainWindow?.webContents.send('update-settings', currentSettings);

  // 系統盤圖示
  if (!tray) {
    if (process.env.DEV) {
      tray = new Tray(path.resolve(currentDir, '../../public/icon.png'));
    } else {
      tray = new Tray(path.resolve(currentDir, 'icon.png'));
    }
    const contextMenu = Menu.buildFromTemplate([
      {
        label: '顯示/隱藏 工具列（&F9）',
        type: 'normal',
        click: () => {
          if (mainWindow?.isVisible()) {
            mainWindow.hide();
          } else {
            mainWindow?.show();
            mainWindow?.focus();
          }
        },
      },
      {
        label: '設定',
        click: () => {
          createSettingsWindow();
        },
      },
      { type: 'separator' },
      {
        label: '結束程式',
        type: 'normal',
        click: () => {
          app.quit();
        },
      },
    ]);
    tray.setToolTip('SnapIn 螢幕標註工具');
    tray.setContextMenu(contextMenu);

    tray.on('click', () => {
      if (mainWindow?.isVisible()) {
        mainWindow.hide();
      } else {
        mainWindow?.show();
        mainWindow?.focus();
      }
    });
  }

  // 不開啟開發者工具 (Debug comment out if needed)
  mainWindow.webContents.on('devtools-opened', () => {
    mainWindow?.webContents.closeDevTools();
  });

  mainWindow.on('closed', () => {
    mainWindow = undefined;
  });

  // 監聽渲染進程的 console.log 訊息
  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`Renderer Console (${sourceId}:${line}): ${message}`);
  });

  // 註冊全域快捷鍵 F9 來顯示/隱藏工具列
  globalShortcut.register('F9', () => {
    if (mainWindow?.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow?.show();
      mainWindow?.focus();
    }
  });

  // Default state: Brush mode -> interactable
  // Wait, if start with brush, we should NOT ignore mouse events.
  // But we set ignore(true) initially above.
  // Let's ensure consistency. Default tool is usually 'brush1'.
  // We will rely on 'set-tool' logic or initial state sync.
  setTimeout(() => {
    if (mainWindow && !isWhiteboard) {
      // If default tool isn't mouse pointer, we should set ignore to false
      // But let's assume 'brush1' is default, so we want to DRAW.
      // 'drawing-mousedown' implies we can click.
      // So default should be setIgnoreMouseEvents(false).
      mainWindow.setIgnoreMouseEvents(false);
    }
  }, 500);
}

ipcMain.handle('quit-app', () => {
  app.quit();
});

ipcMain.handle('hide-window', () => {
  if (mainWindow) {
    mainWindow.hide();
  }
});

ipcMain.on('clear-canvas', () => {
  console.log('clear-canvas received');
  mainWindow?.webContents.send('clear-drawing');
});

ipcMain.on('set-tool', (event, tool) => {
  console.log('set-tool received in main', tool);
  mainWindow?.webContents.send('set-tool', tool);

  if (tool === 'Mouse Pointer') {
    isMousePointerMode = true;
    startPolling();
  } else {
    isMousePointerMode = false;
    stopPolling();
    // Ensure window is interactive for drawing
    mainWindow?.setIgnoreMouseEvents(false);
  }
});

ipcMain.on('drawing-mousedown', () => {
  // toolbarWindow logic removed
  mainWindow?.webContents.send('close-fab'); // Send back to self if needed
});

ipcMain.on('save-settings', (event, newSettings) => {
  currentSettings = newSettings;
  store.set('settings', currentSettings);
  // 將新設定傳遞給繪圖視窗
  mainWindow?.webContents.send('update-settings', currentSettings);
  console.log('Settings saved:', currentSettings);
});

ipcMain.on('restore-settings', () => {
  currentSettings = { ...defaultSettings };
  store.set('settings', currentSettings);
  // 將預設設定傳遞給繪圖視窗
  mainWindow?.webContents.send('update-settings', currentSettings);
  // 同時也將預設設定傳遞給設定視窗，使其更新 UI
  settingsWindow?.webContents.send('settings-data', currentSettings);
  console.log('Settings restored to default');
});

ipcMain.on('toggle-whiteboard', (_event, isWhiteboardMode: boolean) => {
  console.log('toggle-whiteboard received in main', isWhiteboardMode);
  isWhiteboard = isWhiteboardMode;
  if (mainWindow) {
    if (isWhiteboardMode) {
      mainWindow.setOpacity(1);
      mainWindow.setBackgroundColor('#FFFFFF');
    } else {
      mainWindow.setOpacity(0.5); // Is this logic correct? 0.5 opacity for draw mode?
      // Original code had:
      // if (isWhiteboardMode) ... else mainWindow.setOpacity(0.5)
      // Actually in original code:
      // else { mainWindow.setOpacity(0.5); mainWindow.setBackgroundColor('#00000000'); }
      // Wait, 0.5 opacity makes the whole window semi-transparent?
      // That might be intentional for "Highlighter" style or just dimming?
      // "Snapin" implies annotation. Maybe 0.5 is wrong for full color drawing.
      // Checking original file... Yes, line 299: mainWindow.setOpacity(0.5);
      // I will keep it faithfully.
      mainWindow.setBackgroundColor('#00000000');
    }
  }
});

// Mouse Polling for Linux Click-through Support
let toolbarBounds: { x: number; y: number; width: number; height: number } | null = null;
let pollTimer: NodeJS.Timeout | null = null;
let isMousePointerMode = false;
let wasInsideToolbar = false;

ipcMain.on('update-toolbar-bounds', (event, bounds) => {
  toolbarBounds = bounds;
  console.log('Main: Toolbar bounds updated:', bounds);
});

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(() => {
    if (!mainWindow || !toolbarBounds) return;

    // Check if window is destroyed
    if (mainWindow.isDestroyed()) {
      stopPolling();
      return;
    }

    const { x: cursorX, y: cursorY } = screen.getCursorScreenPoint();
    const pos = mainWindow.getPosition();
    const winX = pos[0] ?? 0;
    const winY = pos[1] ?? 0;

    // Calculate cursor relative to window content
    // Note: If window has frame, content is offset. But we use frame: false.
    // However, depending on OS, there might be implicit offsets.
    // Assuming simple mapping for now since fullscreen: false but sized to workarea.
    const localX = cursorX - winX;
    const localY = cursorY - winY;

    // Hit test
    const isInside =
      localX >= Math.floor(toolbarBounds.x) &&
      localX <= Math.ceil(toolbarBounds.x + toolbarBounds.width) &&
      localY >= Math.floor(toolbarBounds.y) &&
      localY <= Math.ceil(toolbarBounds.y + toolbarBounds.height);

    if (isInside !== wasInsideToolbar) {
      wasInsideToolbar = isInside;
      console.log(`Polling State Changed: Inside=${isInside}`);
      if (isInside) {
        mainWindow.setIgnoreMouseEvents(false);
        mainWindow.setFocusable(true);
      } else if (isMousePointerMode) {
        mainWindow.setIgnoreMouseEvents(true, { forward: true });
      }
    }
  }, 50); // 20Hz check
}

ipcMain.on('set-ignore-mouse-events', (_event, ignore: boolean) => {
  console.log('set-ignore-mouse-events received in main', ignore);
  if (mainWindow) {
    // CRITICAL for click-through to work with DOM detection:
    mainWindow.setIgnoreMouseEvents(ignore, { forward: true });

    // Manage polling based on ignore state from renderer
    // If renderer asks to ignore (Mouse Pointer mode active), start polling
    // If renderer asks to un-ignore (Drawing active), stop polling

    // However, renderer logic is "enter toolbar -> ignore=false", "leave toolbar -> ignore=true".
    // On Linux "enter toolbar" never happens if ignore=true.
    // So this IPC won't help us START polling when entering Mouse Pointer mode initially.
    // But SnapinApp.vue calls set-ignore(true) when Mouse Pointer is activated via onMounted logic?
    // Let's rely on 'set-tool' for mode tracking to be robust.
    // But 'set-ignore...' handles the actual state.

    if (ignore) {
      // Entering Click-through mode
      isMousePointerMode = true;
      startPolling();
    } else {
      // Entering Interaction mode (Drawing OR Hovering Toolbar)
      // If we are just hovering toolbar, we don't want to stop polling!
      // Because we need to resume ignoring when leaving.
      // But if we switched to 'Brush', we DO want to stop polling.
      // Problem: This IPC doesn't say "WHY".
      // But polling logic handles the hovering case locally.
      // If we receive ignore(false) from renderer, it might mean "User switched to Brush".
      // OR "User hovered toolbar (on Windows)".

      // If we are polling, we are ALREADY managing ignore state.
      // We should only stop polling if we are NOT in Mouse Pointer mode.

      // Let's modify logic:
      // use `isMousePointerMode` tracked via `set-tool`.
      if (!isMousePointerMode) {
        stopPolling();
      }
    }
  }
});

ipcMain.on('hotkey-pressed', (_event, key: string) => {
  console.log('hotkey-pressed received in main', key);
  let tool: string | null = null;
  switch (key) {
    case 'b':
      tool = 'brush1';
      break;
    case 't':
      tool = 'Trail Pen';
      break;
    case 'r':
      tool = 'Rectangle';
      break;
    case 'e':
      tool = 'Ellipse';
      break;
    case 'm':
      if (!isWhiteboard) {
        tool = 'Mouse Pointer';
        if (mainWindow) {
          // Mouse pointer means we ignore mouse events
          mainWindow.setIgnoreMouseEvents(true, { forward: true });
        }
      }
      break;
  }
  if (tool) {
    mainWindow?.webContents.send('set-tool', tool);
    mainWindow?.webContents.send('update-tool', tool);
    if (tool === 'Mouse Pointer') {
      isMousePointerMode = true;
      startPolling();
    } else {
      isMousePointerMode = false;
      stopPolling();
      mainWindow?.setIgnoreMouseEvents(false);
    }
  } else if (key === 'w') {
    isWhiteboard = !isWhiteboard;
    if (mainWindow) {
      if (isWhiteboard) {
        mainWindow.setOpacity(1);
        mainWindow.setBackgroundColor('#FFFFFF');
      } else {
        mainWindow.setOpacity(0.5);
        mainWindow.setBackgroundColor('#00000000');
      }
    }
    mainWindow?.webContents.send('toggle-whiteboard-hotkey'); // Send to self
  } else if (key === 'c') {
    mainWindow?.webContents.send('clear-drawing');
  }
});

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  void app.whenReady().then(createWindow);

  app.on('window-all-closed', () => {
    globalShortcut.unregisterAll();
    if (platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });

  app.on('activate', () => {
    if (mainWindow === undefined) {
      createWindow().catch(console.error);
    }
  });
}
