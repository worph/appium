# Appium MCP

An Android emulator bridge that exposes device interaction as MCP tools. Runs a containerized Android emulator with Appium, allowing LLMs to launch apps, tap elements, type text, take screenshots, and navigate — all via the Model Context Protocol.

## Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                     appium-mcp container                        │
│                                                                 │
│  ┌──────────────┐     ┌──────────────┐     ┌────────────────┐  │
│  │  MCP Server  │────►│ Appium Client│────►│  Appium Server │  │
│  │  (Express)   │     │  (webdriverio)│     │  (UiAutomator2)│  │
│  └──────┬───────┘     └──────────────┘     └───────┬────────┘  │
│         │                                          │            │
│         │ :9745                                     ▼            │
│  ┌──────┴───────┐                          ┌────────────────┐  │
│  │   Web UI     │                          │ Android        │  │
│  │  (config)    │                          │ Emulator       │  │
│  └──────────────┘                          │ (docker-android)│  │
│                                            └───────┬────────┘  │
│                                                    │            │
│                                              :6080 │ noVNC      │
└────────────────────────────────────────────────────┼────────────┘
                                                     ▼
                                              Browser Viewer
```

## Features

- **MCP-controlled Android**: LLMs interact with a real Android emulator via MCP tool calls
- **Full device control**: Tap, swipe, type, scroll, press keys, launch apps
- **Visual feedback**: Screenshot tool lets the LLM "see" what's on screen
- **Element inspection**: Find elements by text, ID, class, XPath, or accessibility ID
- **noVNC viewer**: Watch the emulator live in your browser
- **Web UI**: Configure emulator settings, Appium options, and MCP server details
- **Docker-ready**: Single container with emulator, Appium, and MCP server — no physical device needed
- **Multiple transports**: Exposes MCP via HTTP (Streamable) for LLM integration

## How It Works

1. The container boots an Android emulator (via `docker-android`) with Appium pre-installed
2. The MCP server starts alongside, connecting to Appium via WebDriverIO
3. An LLM connects to the MCP server and calls tools like `tap`, `type_text`, or `screenshot`
4. Each tool call translates to an Appium command executed on the emulator
5. Results (element found, screenshot taken, action completed) are returned to the LLM
6. The LLM can view the emulator via `screenshot` to decide its next action

## Quick Start

### Prerequisites

- Docker with KVM support (`/dev/kvm` available on host)
- An MCP-compatible LLM client (e.g., Claude Code, claude-code-container)

### Running with Docker (Recommended)

```bash
# Copy and edit config
cp config.example.json config.json

# Start with Docker Compose
docker compose up -d

# View logs
docker logs -f appium-mcp
```

| Endpoint | URL |
|----------|-----|
| Web UI | `http://localhost:9745` |
| noVNC Viewer | `http://localhost:6080` |
| MCP Server | `http://localhost:9745/mcp` |
| Appium Server | `http://localhost:4723` (internal) |

### KVM Verification

```bash
# Check KVM is available
ls -la /dev/kvm

# If missing, enable on your host:
sudo modprobe kvm
sudo modprobe kvm_intel  # or kvm_amd
```

## Configuration

Access the Web UI at `http://localhost:9745` to manage emulator and Appium settings.

### Emulator Settings

| Field | Description | Default |
|-------|-------------|---------|
| Device | Android device profile to emulate | `Samsung Galaxy S10` |
| Android Version | Android OS version (matches docker-android tag) | `14.0` |
| Headless | Run without display (screenshots still work) | `false` |

### Appium Settings

| Field | Description | Default |
|-------|-------------|---------|
| Host | Appium server address | `localhost` |
| Port | Appium server port | `4723` |
| Base Path | Appium REST base path | `/` |
| Session Timeout | Idle session timeout (seconds) | `600` |
| Auto-create Session | Create Appium session on startup | `true` |

### Server Settings

| Field | Description | Default |
|-------|-------------|---------|
| Port | Web UI / MCP server port | `9745` |
| Hostname | Container hostname | `appium-mcp` |

### Example `config.json`

```json
{
  "port": 9745,
  "hostname": "appium-mcp",
  "emulator": {
    "device": "Samsung Galaxy S10",
    "version": "14.0",
    "headless": false
  },
  "appium": {
    "host": "localhost",
    "port": 4723,
    "basePath": "/",
    "sessionTimeout": 600,
    "autoCreateSession": true
  }
}
```

## MCP Tools Exposed

These tools are available to any LLM connected via MCP:

### Device Interaction

#### `screenshot`

Capture the current screen and return it as a base64-encoded image.

```typescript
{}  // No parameters required
```

Returns: `{ image: string }` — base64-encoded PNG

#### `tap`

Tap on an element or coordinates.

```typescript
{
  selector?: string;    // Element selector (text, resourceId, etc.)
  strategy?: string;    // Selector strategy: "id" | "text" | "xpath" | "accessibility_id" | "class"
  x?: number;           // X coordinate (if no selector)
  y?: number;           // Y coordinate (if no selector)
}
```

#### `type_text`

Type text into the focused element or a specific element.

```typescript
{
  text: string;         // Text to type
  selector?: string;    // Optional: target element selector
  strategy?: string;    // Selector strategy
}
```

#### `swipe`

Perform a swipe gesture.

```typescript
{
  startX: number;       // Start X coordinate
  startY: number;       // Start Y coordinate
  endX: number;         // End X coordinate
  endY: number;         // End Y coordinate
  duration?: number;    // Swipe duration in ms (default: 800)
}
```

#### `press_key`

Press a hardware or system key.

```typescript
{
  key: string;          // Key name: "home" | "back" | "recent" | "enter" | "delete" | "volume_up" | "volume_down" | "power"
}
```

#### `scroll`

Scroll in a direction.

```typescript
{
  direction: string;    // "up" | "down" | "left" | "right"
  amount?: number;      // Scroll distance factor (default: 1)
}
```

### Element Inspection

#### `find_element`

Find an element on screen and return its properties.

```typescript
{
  selector: string;     // Element selector value
  strategy: string;     // "id" | "text" | "xpath" | "accessibility_id" | "class" | "text_contains"
}
```

Returns: `{ found: boolean, bounds: object, text: string, enabled: boolean, displayed: boolean }`

#### `get_page_source`

Get the current screen's UI hierarchy as XML.

```typescript
{}  // No parameters required
```

Returns: `{ source: string }` — XML representation of all UI elements

### App Management

#### `launch_app`

Launch an app by package name.

```typescript
{
  package: string;      // App package name (e.g., "com.android.settings")
  activity?: string;    // Optional: specific activity to launch
}
```

#### `install_app`

Install an APK on the emulator.

```typescript
{
  path: string;         // Path to APK file (inside container or URL)
}
```

#### `close_app`

Close a running app.

```typescript
{
  package: string;      // App package name to close
}
```

#### `list_apps`

List installed packages on the device.

```typescript
{}  // No parameters required
```

Returns: `{ packages: string[] }`

### Session Management

#### `get_session`

Get current Appium session info and device status.

```typescript
{}  // No parameters required
```

#### `create_session`

Create a new Appium session (if not auto-created).

```typescript
{
  capabilities?: object;  // Optional: override default capabilities
}
```

## Project Structure

```
appium-mcp/
├── src/
│   ├── index.ts           # Application entry point
│   ├── api.ts             # REST API for Web UI + MCP server mount
│   ├── mcp-server.ts      # MCP server exposing Android control tools
│   ├── appium-client.ts   # WebDriverIO client wrapping Appium commands
│   ├── emulator.ts        # Android emulator lifecycle management
│   ├── config.ts          # Configuration management
│   └── types.ts           # Zod schemas and TypeScript types
├── web/
│   ├── index.html         # Configuration and status UI
│   └── app.js             # UI logic
├── config.example.json    # Example configuration
├── config.json            # Runtime configuration (gitignored)
├── Dockerfile
├── docker-compose.yml
├── IMPLEMENTATION.md       # Architecture and implementation notes
└── package.json
```

## Development

The `docker-compose.yml` is the dev stack. It bind-mounts `src/`, `web/`, `tsconfig.json`, and `config.json` into the container so that local edits are reflected without a full image rebuild.

> **Note:** The compose file uses an external Docker network called `mcp-network`. Create it once before first use: `docker network create mcp-network`

```bash
# First time / after dependency changes — full rebuild
docker compose up --build -d

# After source changes — rebuild TypeScript inside the running container and restart
docker compose exec appium-mcp sh -c "npx tsc && kill 1"
# The container will restart automatically (restart: unless-stopped)

# View logs
docker logs -f appium-mcp

# Stop
docker compose down
```

| Endpoint | URL |
|----------|-----|
| Web UI | `http://localhost:9745` |
| REST API | `http://localhost:9745/api/` |
| MCP Server (HTTP) | `http://localhost:9745/mcp` |
| noVNC Viewer | `http://localhost:6080` |

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Web UI / API port | `9745` |
| `CONFIG_PATH` | Path to config file | `./config.json` |
| `LOG_LEVEL` | Logging verbosity (`debug`, `info`, `warn`, `error`) | `info` |
| `EMULATOR_DEVICE` | Android device profile | `Samsung Galaxy S10` |
| `ANDROID_VERSION` | Android OS version | `14.0` |
| `APPIUM_HOST` | Appium server host | `localhost` |
| `APPIUM_PORT` | Appium server port | `4723` |

## API

The REST API powers the Web UI and can be used directly:

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/status` | Emulator, Appium, and session status |
| `GET` | `/api/config` | Get current configuration |
| `PUT` | `/api/config` | Update configuration |
| `POST` | `/api/restart` | Restart emulator and Appium session |
| `POST` | `/api/session` | Create a new Appium session |
| `DELETE` | `/api/session` | Close current Appium session |
| `GET` | `/api/mcp-server-info` | MCP server endpoints, tools, and Claude config |

### MCP Server Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/mcp` | Stateless HTTP (Streamable) MCP endpoint |

**MCP Tools:** `screenshot`, `tap`, `type_text`, `swipe`, `press_key`, `scroll`, `find_element`, `get_page_source`, `launch_app`, `install_app`, `close_app`, `list_apps`, `get_session`, `create_session`

## Claude Desktop / Claude Code Integration

Add to your MCP configuration:

```json
{
  "mcpServers": {
    "appium-mcp": {
      "type": "http",
      "url": "http://localhost:9745/mcp"
    }
  }
}
```

## License

MIT
