const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  onSumarContador: (callback) => ipcRenderer.on('sumar-contador', () => callback()),

  desactivarContador: (obj) => ipcRenderer.send('apagar-tecla', obj),
  changeKeyCount : (obj) => ipcRenderer.send('cambiar-tecla', obj)
});