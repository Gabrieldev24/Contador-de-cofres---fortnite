const { app, BrowserWindow, globalShortcut, ipcMain } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true
    }
  });

  win.loadFile('index.html');

  // Función para prender las teclas
  const encenderTeclas = (key) => {

    if(key === ''){
      apagarTeclas(key)
      return
    }else{
    globalShortcut.register(key, () => win.webContents.send('sumar-contador'));

    }
  };



  ipcMain.on('cambiar-tecla', (event, obj)=>{

    apagarTeclas(obj.valorAntiguo)

    if(obj.state === true){
      encenderTeclas(obj.valorActual)
    }else{

    }
    

  })




  // Función para apagar las teclas
  const apagarTeclas = (key) => {
       if(key === ''){
      globalShortcut.unregisterAll()
      return;
    }
    globalShortcut.unregister(key);

 
  
  };

  // Escuchamos la orden que envía tu app.js al hacer clic en el botón
  ipcMain.on('apagar-tecla', (event, activar) => {
    if (activar.state) {
      encenderTeclas(activar.key);
    } else {
      apagarTeclas(activar.key);
    }
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});