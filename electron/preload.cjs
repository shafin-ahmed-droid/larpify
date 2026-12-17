const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('larpifyNative', {
  isDesktop: true,
  pickFolder: () => ipcRenderer.invoke('larpify:pick-folder'),
  pickAudioFiles: () => ipcRenderer.invoke('larpify:pick-files'),
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return file?.path || '';
    }
  },
});
