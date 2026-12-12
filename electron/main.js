const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

let mainWindow = null;
let initialFilePath = null;

function extractSrkFileFromArgs(argv) {
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (
      arg &&
      !arg.startsWith('-') &&
      (arg.toLowerCase().endsWith('.srknotes') ||
        arg.toLowerCase().endsWith('.json')) &&
      fs.existsSync(arg)
    ) {
      return path.resolve(arg);
    }
  }
  return null;
}

// Registers .srknotes extension & custom icon in Windows Explorer (Current User, no admin needed)
function registerSrkNotesAssociation() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  const exePath = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;

  const regCommands = [
    ['add', 'HKCU\\Software\\Classes\\.srknotes', '/ve', '/d', 'SRKNotes.Document', '/f'],
    [
      'add',
      'HKCU\\Software\\Classes\\SRKNotes.Document',
      '/ve',
      '/d',
      'SRKNotes Whiteboard File',
      '/f',
    ],
    [
      'add',
      'HKCU\\Software\\Classes\\SRKNotes.Document\\DefaultIcon',
      '/ve',
      '/d',
      `${exePath},0`,
      '/f',
    ],
    [
      'add',
      'HKCU\\Software\\Classes\\SRKNotes.Document\\shell\\open\\command',
      '/ve',
      '/d',
      `"${exePath}" "%1"`,
      '/f',
    ],
  ];

  regCommands.forEach((args) => {
    execFile('reg.exe', args, { windowsHide: true }, () => {});
  });
}

initialFilePath = extractSrkFileFromArgs(process.argv);

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const filePath = extractSrkFileFromArgs(commandLine);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (filePath) {
        try {
          const content = fs.readFileSync(filePath, 'utf8');
          initialFilePath = filePath;
          mainWindow.webContents.send('srk-open-file', { filePath, content });
        } catch (err) {
          console.error('Error opening second-instance file:', err);
        }
      }
    }
  });

  app.whenReady().then(() => {
    registerSrkNotesAssociation();

    mainWindow = new BrowserWindow({
      width: 1360,
      height: 860,
      title: 'SRKNotes',
      backgroundColor: '#161616',
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    mainWindow.setMenuBarVisibility(false);
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// IPC Handlers for native .srknotes open & overwrite saving
ipcMain.on('srk-get-initial-file', (event) => {
  if (initialFilePath && fs.existsSync(initialFilePath)) {
    try {
      const content = fs.readFileSync(initialFilePath, 'utf8');
      event.returnValue = { filePath: initialFilePath, content };
      return;
    } catch {
      // Fallback to null
    }
  }
  event.returnValue = null;
});

ipcMain.handle('srk-show-save-dialog', async () => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save SRKNotes File',
    defaultPath: 'Untitled.srknotes',
    filters: [
      { name: 'SRKNotes File', extensions: ['srknotes'] },
      { name: 'JSON Backup', extensions: ['json'] },
    ],
  });
  if (result.canceled || !result.filePath) return null;
  let finalPath = result.filePath;
  if (
    !finalPath.toLowerCase().endsWith('.srknotes') &&
    !finalPath.toLowerCase().endsWith('.json')
  ) {
    finalPath += '.srknotes';
  }
  return finalPath;
});

ipcMain.handle('srk-show-open-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open SRKNotes File',
    properties: ['openFile'],
    filters: [
      { name: 'SRKNotes Files', extensions: ['srknotes', 'json'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return null;
  }
  return result.filePaths[0];
});

ipcMain.handle('srk-read-file', async (_event, filePath) => {
  return fs.readFileSync(filePath, 'utf8');
});

ipcMain.handle('srk-write-file', async (_event, filePath, content) => {
  fs.writeFileSync(filePath, content, 'utf8');
  return true;
});
