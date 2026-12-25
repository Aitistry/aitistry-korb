// Korb – Windows-App (Electron). Zeigt die Korb-Web-App in einem eigenen Fenster.
// Inhalte und Updates kommen von der Website; offline startet die App aus dem Zwischenspeicher.
const { app, BrowserWindow, Menu, nativeTheme, screen, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

// KORB_URL nur zum Testen (z. B. lokale Version); sonst immer die echte Website
const APP_URL = process.env.KORB_URL || "https://aitistry-korb.vercel.app/";
const ORIGIN = new URL(APP_URL).origin;

const APP_ID = "de.aitistry.korb";
app.setAppUserModelId(APP_ID); // Windows-Hinweise unter dem Namen "Korb"

/**
 * Windows zeigt Hinweise einer App nur an, wenn ihre Startmenü-Verknüpfung dieselbe App-Kennung trägt.
 * Der Installer legt die Verknüpfung an; hier bekommt sie die Kennung (und wird ggf. repariert).
 */
function ensureStartMenuShortcut() {
  if (process.platform !== "win32" || !app.isPackaged) return;
  try {
    const lnk = path.join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs", "Korb.lnk");
    const options = { target: process.execPath, appUserModelId: APP_ID, icon: process.execPath, iconIndex: 0, description: "Korb – der gemeinsame Einkaufswagen" };
    shell.writeShortcutLink(lnk, fs.existsSync(lnk) ? "update" : "create", options);
  } catch {}
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win = null;
  const stateFile = path.join(app.getPath("userData"), "fenster.json");

  const loadState = () => {
    try {
      const s = JSON.parse(fs.readFileSync(stateFile, "utf8"));
      // Nur übernehmen, wenn das Fenster noch auf einem vorhandenen Bildschirm liegt
      const area = screen.getDisplayMatching(s).workArea;
      const visible = s.x < area.x + area.width && s.x + s.width > area.x && s.y < area.y + area.height && s.y + s.height > area.y;
      return visible ? s : { width: s.width, height: s.height, maximized: s.maximized };
    } catch {
      return { width: 1200, height: 820 };
    }
  };
  const saveState = () => {
    if (!win) return;
    try {
      fs.writeFileSync(stateFile, JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }));
    } catch {}
  };

  // Genau die eigene Adresse – "startsWith" würde z. B. auch "…vercel.app.boese-seite.de" durchlassen
  const isOwnUrl = (url) => {
    try {
      return new URL(url).origin === ORIGIN;
    } catch {
      return false;
    }
  };
  const OFFLINE_PAGE = require("node:url").pathToFileURL(path.join(__dirname, "offline.html")).href;
  // Fremde Links nur im Browser öffnen, und nur echte Web- oder Mail-Adressen (keine Programme starten)
  const openOutside = (url) => {
    try {
      if (["https:", "http:", "mailto:"].includes(new URL(url).protocol)) shell.openExternal(url);
    } catch {}
  };

  function createWindow() {
    const st = loadState();
    win = new BrowserWindow({
      width: st.width,
      height: st.height,
      x: st.x,
      y: st.y,
      minWidth: 360,
      minHeight: 560,
      title: "Korb",
      icon: path.join(__dirname, "build", "icon.png"),
      backgroundColor: nativeTheme.shouldUseDarkColors ? "#0c0a09" : "#fafaf9",
      autoHideMenuBar: true,
      show: false,
      webPreferences: { contextIsolation: true, sandbox: true, spellcheck: true },
    });
    if (st.maximized) win.maximize();
    win.once("ready-to-show", () => win.show());
    win.on("close", saveState);
    win.on("closed", () => (win = null));

    // Kennung für die Web-App (keine Push-Dienste in der Windows-App, stattdessen normale Hinweise)
    win.webContents.setUserAgent(`${win.webContents.getUserAgent()} KorbDesktop/${app.getVersion()}`);

    // Fremde Links (z. B. Prospekte der Läden) im normalen Browser öffnen
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (!isOwnUrl(url)) openOutside(url);
      return { action: "deny" };
    });
    win.webContents.on("will-navigate", (e, url) => {
      if (isOwnUrl(url) || url.split(/[?#]/)[0] === OFFLINE_PAGE) return;
      e.preventDefault();
      openOutside(url);
    });

    // Allererster Start ohne Internet (noch nichts zwischengespeichert) → Hinweisseite
    win.webContents.on("did-fail-load", (_e, code, _desc, url, isMainFrame) => {
      if (isMainFrame && code !== -3 && isOwnUrl(url)) win.loadFile(path.join(__dirname, "offline.html"));
    });

    win.loadURL(APP_URL);
  }

  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(() => {
    ensureStartMenuShortcut();
    // Hinweise und Zwischenablage erlauben, sonst nichts
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
      cb(isOwnUrl(wc.getURL()) && ["notifications", "clipboard-sanitized-write", "clipboard-read"].includes(permission));
    });

    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: "Korb",
          submenu: [
            { label: "Neu laden", accelerator: "F5", click: () => win?.webContents.reload() },
            { label: "Neu laden", accelerator: "CmdOrCtrl+R", visible: false, click: () => win?.webContents.reload() },
            { type: "separator" },
            { role: "zoomIn", label: "Größer" },
            { role: "zoomOut", label: "Kleiner" },
            { role: "resetZoom", label: "Normale Größe" },
            { role: "togglefullscreen", label: "Vollbild" },
            { type: "separator" },
            { role: "quit", label: "Beenden" },
          ],
        },
        { role: "editMenu", label: "Bearbeiten" },
      ]),
    );

    createWindow();
  });

  app.on("window-all-closed", () => app.quit());
}
