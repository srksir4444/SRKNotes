const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__srkBridge', {
  getInitialFile: () => ipcRenderer.sendSync('srk-get-initial-file'),
  showSaveDialog: () => ipcRenderer.invoke('srk-show-save-dialog'),
  showOpenDialog: () => ipcRenderer.invoke('srk-show-open-dialog'),
  readFile: (filePath) => ipcRenderer.invoke('srk-read-file', filePath),
  writeFile: (filePath, content) =>
    ipcRenderer.invoke('srk-write-file', filePath, content),
  onOpenFile: (callback) => {
    ipcRenderer.on('srk-open-file', (_event, data) => callback(data));
  },
});
