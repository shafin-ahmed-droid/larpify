const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('node:path');

const IS_DEV = process.env.LARPIFY_DEV === '1';

let mainWindow = null;
let serverInstance = null;

async function startBackend() {
  const { createLarpifyServer } = await import('../server/index.js');
  const res = await createLarpifyServer({
    port: IS_DEV ? 3477 : 0,
    serveStatic: !IS_DEV,
  });
  serverInstance = res.server;
  return res.port;
}

function createWindow(url) {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 680,
    minHeight: 560,
    title: 'larpify',
    backgroundColor: '#08080a',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL(url);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('larpify:pick-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Local Music Folder',
    properties: ['openDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

ipcMain.handle('larpify:pick-files', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Audio Files',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Audio Files',
        extensions: [
          'mp3',
          'flac',
          'm4a',
          'mp4',
          'aac',
          'ogg',
          'opus',
          'wav',
          'webm',
          'aiff',
          'wma',
          'alac',
          'ape',
          'wv',
          'cue',
        ],
      },
    ],
  });
  if (result.canceled) return [];
  return result.filePaths;
});

app.whenReady().then(async () => {
  try {
    if (app.isPackaged && !process.env.LARPIFY_DATA_DIR) {
      process.env.LARPIFY_DATA_DIR = app.getPath('userData');
    }
    const port = await startBackend();
    const targetUrl = IS_DEV ? 'http://127.0.0.1:5173' : `http://127.0.0.1:${port}`;
    createWindow(targetUrl);
  } catch (err) {
    console.error('[larpify] Failed to start:', err);
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && serverInstance) {
      const port = serverInstance.address().port;
      const targetUrl = IS_DEV ? 'http://127.0.0.1:5173' : `http://127.0.0.1:${port}`;
      createWindow(targetUrl);
    }
  });
});

app.on('window-all-closed', () => {
  if (serverInstance) {
    serverInstance.close();
    serverInstance = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
