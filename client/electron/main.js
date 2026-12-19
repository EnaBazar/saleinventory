
import { shell } from "electron";
import { app, BrowserWindow, session, ipcMain } from "electron";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  writeFile,
  unlink,
  readdir,
  stat,
} from "node:fs/promises";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.setPath("userData", path.join(app.getPath("appData"), "MakkahTradersERP"));

// Automatically delete ERP PDF files older than 24 hours
const cleanupOldPrintPdfs = async () => {
  try {
    const tempFolder = app.getPath("temp");
    const files = await readdir(tempFolder);
    const now = Date.now();
    const maxAge = 24 * 60 * 60 * 1000;

    for (const file of files) {
      if (
        !/^MakkahTradersERP-(Preview|CustomerDue)-\d+\.pdf$/i.test(file)
      ) {
        continue;
      }

      const filePath = path.join(tempFolder, file);

      try {
        const fileInfo = await stat(filePath);

        if (now - fileInfo.mtimeMs >= maxAge) {
          await unlink(filePath);
          console.log("Old ERP PDF deleted:", filePath);
        }
      } catch (error) {
        console.error("PDF cleanup file error:", file, error);
      }
    }
  } catch (error) {
    console.error("PDF cleanup error:", error);
  }
};

const createWindow = () => {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 650,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.webContents.setWindowOpenHandler((details) => {
    console.log("POPUP REQUEST URL:", JSON.stringify(details.url));

    if (details.url === "about:blank" || details.url === "") {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          webPreferences: {
            preload: path.join(__dirname, "preload.cjs"),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
          },
        },
      };
    }

    return { action: "deny" };
  });

  if (app.isPackaged) {
    win.loadURL("https://onion.inabazar.com");
  } else {
    win.loadURL("http://localhost:5173");
  }
};

// Generate PDF and open it in a separate preview window
ipcMain.handle("print:preview", async (event) => {
  const sender = event.sender;

  if (sender.isDestroyed()) {
    throw new Error("Print window is no longer available.");
  }

  let previewPath;

  try {
    const pdfData = await sender.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
    });

    previewPath = path.join(
      app.getPath("temp"),
      `MakkahTradersERP-Preview-${Date.now()}.pdf`
    );

    await writeFile(previewPath, pdfData);

    console.log("PDF TEMP PATH:", previewPath);
    console.log("PDF FILE SIZE:", pdfData.length);

    const openError = await shell.openPath(previewPath);

    if (openError) {
      throw new Error(openError);
    }

    return {
      success: true,
      pdfPath: previewPath,
      pdfSize: pdfData.length,
    };
  } catch (error) {
    if (previewPath) {
      unlink(previewPath).catch(() => {});
    }

    console.error("Print Preview Error:", error);
    throw new Error("Print Preview could not be opened: " + error.message);
  }
});

// Generate PDF directly from supplied HTML
ipcMain.handle("print:html-preview", async (event, html) => {
  if (typeof html !== "string" || !html.trim()) {
    throw new Error("Invalid print HTML.");
  }

  let printWindow;
  let previewPath;

  try {
    printWindow = new BrowserWindow({
      show: false,
      width: 1400,
      height: 900,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    const htmlUrl =
      "data:text/html;charset=utf-8," + encodeURIComponent(html);

    await printWindow.loadURL(htmlUrl);

    await printWindow.webContents.executeJavaScript(
      "document.fonts.ready"
    );

    const pdfData = await printWindow.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
    });

    previewPath = path.join(
      app.getPath("temp"),
      `MakkahTradersERP-CustomerDue-${Date.now()}.pdf`
    );

    await writeFile(previewPath, pdfData);

    const openError = await shell.openPath(previewPath);

    if (openError) {
      throw new Error(openError);
    }

    return {
      success: true,
      pdfPath: previewPath,
      pdfSize: pdfData.length,
    };
  } catch (error) {
    if (previewPath) {
      unlink(previewPath).catch(() => {});
    }

    console.error("HTML PDF Preview Error:", error);
    throw error;
  } finally {
    if (printWindow && !printWindow.isDestroyed()) {
      printWindow.close();
    }
  }
});



app.whenReady().then(() => {
  // Clean old PDFs when ERP starts
  cleanupOldPrintPdfs();

  // Check again every 10 minutes
  setInterval(cleanupOldPrintPdfs, 10 * 60 * 1000);

  // Allow microphone and audio permissions
  session.defaultSession.setPermissionRequestHandler(
    (webContents, permission, callback) => {
      const allowedPermissions = ["media", "microphone"];
      callback(allowedPermissions.includes(permission));
    }
  );

  session.defaultSession.setPermissionCheckHandler(
    (webContents, permission) => {
      return ["media", "microphone"].includes(permission);
    }
  );

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
