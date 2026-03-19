// Status polling
async function loadStatus() {
  try {
    const res = await fetch("/api/status");
    const data = await res.json();

    // Drawer badges
    const emulatorEl = document.getElementById("emulator-status");
    if (data.emulator.ready) {
      emulatorEl.textContent = "booted";
      emulatorEl.className = "status-badge badge-green";
    } else {
      emulatorEl.textContent = "booting...";
      emulatorEl.className = "status-badge badge-yellow";
    }

    const sessionEl = document.getElementById("session-status");
    if (data.session.active) {
      sessionEl.textContent = "active";
      sessionEl.className = "status-badge badge-green";
    } else {
      sessionEl.textContent = "none";
      sessionEl.className = "status-badge badge-red";
    }

    // Floating pills
    const emuPill = document.getElementById("emu-pill");
    emuPill.textContent = data.emulator.ready ? "Emulator: booted" : "Emulator: booting...";
    emuPill.className = "status-pill " + (data.emulator.ready ? "pill-green" : "pill-yellow");

    const sessPill = document.getElementById("sess-pill");
    sessPill.textContent = data.session.active ? "Session: active" : "Session: none";
    sessPill.className = "status-pill " + (data.session.active ? "pill-green" : "pill-red");

    const deviceEl = document.getElementById("device-info");
    if (data.device) {
      deviceEl.textContent = `${data.device.model} | Android ${data.device.version} | ${data.device.screenSize}`;
    } else {
      deviceEl.textContent = "";
    }
  } catch {
    // ignore polling errors
  }
}

// Config management
async function loadConfig() {
  try {
    const res = await fetch("/api/config");
    const cfg = await res.json();

    document.getElementById("cfg-device").value = cfg.emulator.device;
    document.getElementById("cfg-version").value = cfg.emulator.version;
    document.getElementById("cfg-appium-host").value = cfg.appium.host;
    document.getElementById("cfg-appium-port").value = cfg.appium.port;
    document.getElementById("cfg-port").value = cfg.port;
    document.getElementById("cfg-timeout").value = cfg.appium.sessionTimeout;
  } catch (err) {
    console.error("Failed to load config:", err);
  }
}

async function saveConfig() {
  const body = {
    port: parseInt(document.getElementById("cfg-port").value, 10),
    emulator: {
      device: document.getElementById("cfg-device").value,
      version: document.getElementById("cfg-version").value,
    },
    appium: {
      host: document.getElementById("cfg-appium-host").value,
      port: parseInt(document.getElementById("cfg-appium-port").value, 10),
      sessionTimeout: parseInt(document.getElementById("cfg-timeout").value, 10),
    },
  };

  try {
    const res = await fetch("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      alert("Config saved");
    } else {
      const err = await res.json();
      alert("Error: " + JSON.stringify(err));
    }
  } catch (err) {
    alert("Failed to save config: " + err);
  }
}

// Session management
async function createSession() {
  try {
    const res = await fetch("/api/session", { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      alert("Session created: " + data.sessionId);
      loadStatus();
    } else {
      alert("Error: " + (data.error || JSON.stringify(data)));
    }
  } catch (err) {
    alert("Failed to create session: " + err);
  }
}

async function closeSession() {
  try {
    const res = await fetch("/api/session", { method: "DELETE" });
    if (res.ok) {
      alert("Session closed");
      loadStatus();
    } else {
      const data = await res.json();
      alert("Error: " + (data.error || JSON.stringify(data)));
    }
  } catch (err) {
    alert("Failed to close session: " + err);
  }
}

async function restart() {
  try {
    const res = await fetch("/api/restart", { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      alert("Session restarted");
      loadStatus();
    } else {
      alert("Error: " + (data.error || JSON.stringify(data)));
    }
  } catch (err) {
    alert("Failed to restart: " + err);
  }
}

// MCP info
async function loadMcpInfo() {
  try {
    const res = await fetch("/api/mcp-server-info");
    const data = await res.json();
    const el = document.getElementById("mcp-info");
    el.innerHTML = `
      <p class="info-text">Endpoint: <code>${data.httpUrl}</code></p>
      <p class="info-text" style="margin-top:4px;">${data.tools.length} tools available</p>
      <p class="info-text" style="margin-top:8px;">Claude Desktop config:</p>
      <pre>${JSON.stringify(data.claudeConfig, null, 2)}</pre>
    `;
  } catch {
    // ignore
  }
}

// noVNC embed with auto-scaling
function initVnc() {
  const vncFrame = document.getElementById("vnc-frame");
  const vncHost = window.location.hostname;
  vncFrame.src = `http://${vncHost}:6080/?resize=scale&scaleViewport=true&autoconnect=true&reconnect=true&reconnect_delay=1000`;
}

// Drawer toggle
function toggleDrawer() {
  document.getElementById("drawer").classList.toggle("open");
}

// Init
loadStatus();
loadConfig();
loadMcpInfo();
initVnc();
setInterval(loadStatus, 5000);
