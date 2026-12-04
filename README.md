# ⚡ ai-helper (`aih`)

<p align="center">
  <strong>Zero-config background service manager, auto-discovery daemon & web dashboard launcher for AI agent ecosystems.</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@drakonkat/ai-helper"><img src="https://img.shields.io/npm/v/@drakonkat/ai-helper.svg?color=blue&style=flat-square" alt="NPM Version" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-%3E%3D20.19.0-brightgreen.svg?style=flat-square" alt="Node Version" /></a>
  <a href="https://bun.sh/"><img src="https://img.shields.io/badge/bun-compatible-f472b6.svg?style=flat-square" alt="Bun Compatible" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/platform-windows%20%7C%20macos%20%7C%20linux-lightgrey.svg?style=flat-square" alt="Platforms" />
</p>

---

## 📖 Table of Contents
- [Why ai-helper?](#-why-ai-helper)
- [Quick Start](#-quick-start)
- [Managed Services & Dashboards](#-managed-services--dashboards)
- [Key Features](#-key-features)
- [CLI Reference](#-cli-reference)
- [HTTP / WebSocket Proxy](#http--websocket-proxy)
  - [Proxy option values](#proxy-option-values)
  - [Start a compression pipeline](#start-a-compression-pipeline)
  - [Select models](#select-models)
  - [Proxy token savings](#proxy-token-savings)
  - [Troubleshooting](#proxy-troubleshooting)
- [Programmatic JSON API](#-programmatic-json-api)
- [Architecture & Documentation](#-architecture--documentation)
- [Configuration & State](#-configuration--state)
- [Contributing](#-contributing)
- [License](#-license)

---

## 💡 Why ai-helper?

When building, testing, and collaborating with local AI agents, coding assistants, and MCP servers, multiple background services must run simultaneously:
1. **`pxpipe`**: LLM & MCP protocol reverse proxy bridge (`npx pxpipe-proxy`).
2. **`ocx`**: OpenCode interpreter and execution daemon (`ocx start`).
3. **`hindsight`**: Long-term agent memory ([vectorize-io/hindsight](https://github.com/vectorize-io/hindsight)), run as a Docker container.
4. **`headroom`**: LLM context optimization & compression proxy (`headroom proxy`).

Manually opening separate terminal tabs for each service is messy, clutters your workspace, and easily leads to orphaned background processes and blocked ports.

**`aih`** solves this with a lightweight CLI that:
- **Spawns and backgrounds** all services independently.
- **Auto-discovers** existing instances already running in external PowerShell / CMD / terminal windows.
- **Terminates process trees cleanly** (`taskkill /T /F` on Windows, process groups on Unix) so no child workers or ports remain trapped.
- **Opens web dashboards in your browser** with a single command (`aih open`).
- **Streams live unified logs** (`aih logs <service> -f`).

---

## 🚀 Quick Start

You can run `ai-helper` immediately using **`npx`** without cloning or installing anything:

```bash
# View services status and active dashboards
npx @drakonkat/ai-helper status

# Open service web dashboards in your default browser
npx @drakonkat/ai-helper open

# Start ocx, hindsight (Docker) and the pxpipe proxy
npx @drakonkat/ai-helper start
```

The CLI manages existing service commands: install/configure `ocx`, `headroom`
and any other services you want to use separately. The built-in proxy includes
the pxpipe library; its presets do not require a separate pxpipe proxy process.

### Global Installation

To use the compact `aih` command globally anywhere in your terminal:

```bash
# Install globally via npm
npm install -g @drakonkat/ai-helper

# Or via bun
bun add -g @drakonkat/ai-helper
```

---

## 📦 Managed Services & Dashboards

| Service | Background Command | Default Port / URL | GitHub | Description |
| :--- | :--- | :--- | :--- | :--- |
| **`pxpipe`** | `npx pxpipe-proxy` | [`http://localhost:47821`](http://localhost:47821) | [teamchong/pxpipe](https://github.com/teamchong/pxpipe) | AI LLM & MCP protocol reverse proxy bridge |
| **`ocx`** | `ocx start` | [`http://localhost:10100`](http://localhost:10100) | [lidge-jun/opencodex](https://github.com/lidge-jun/opencodex) | OpenCode interpreter execution daemon |
| **`hindsight`** | Docker container `hindsight` (`ghcr.io/vectorize-io/hindsight`) | [`http://localhost:9999`](http://localhost:9999) (UI), API `http://127.0.0.1:8888` | [vectorize-io/hindsight](https://github.com/vectorize-io/hindsight) | Long-term agent memory; requires Docker; health from `/health` |
| **`hindsight-llm`** | Docker container `hindsight-llm` (`ghcr.io/ggml-org/llama.cpp` server) | API `http://127.0.0.1:8085` | [ggml-org/llama.cpp](https://github.com/ggml-org/llama.cpp) | Optional local LLM for selected Hindsight operations; listed only when enabled |
| **`headroom`** | `headroom proxy` | [`http://localhost:8787/dashboard`](http://localhost:8787/dashboard) | [headroomlabs-ai/headroom](https://github.com/headroomlabs-ai/headroom) | Context optimization & LLM compression proxy |
| **`proxy`** | `aih start proxy <upstream>` | `http://127.0.0.1:10101` | [drakonkat/ai-helper](https://github.com/drakonkat/ai-helper) | HTTP/SSE/WebSocket forwarding with optional presets; **no web dashboard** |

### Hindsight (Docker)

#### Manage an existing offline Compose stack

Run `aih config hindsight-compose="ABSOLUTE_PATH"` to register the Compose file and include Hindsight in the saved Startup selection. This is separate from `--adopt`: Compose continues to own the containers, the private network, the loopback bridge and the external pg0 volume. The existing aih-managed local LLM must be configured for one slot, with the same model alias as the Compose file.

- `aih start hindsight` ensures the shared LLM is running before bringing up the Compose services, then verifies API and model connectivity. If the stack is already healthy, it is not recreated.
- `aih stop hindsight` stops the Compose stack without stopping the shared LLM. Status and logs refer to the Compose project.
- `aih update hindsight` checks the current stable release explicitly, copies the cleanly stopped database to a new volume and tries the pinned new release on that copy. The previous database volume and a `compose.yaml.before-*` file are kept. If startup or health fails, aih restores the prior pin and starts the original volume. Keep the saved Compose file and previous volume together for manual rollback; later writes are not copied backwards.

The Compose file must pin an official numeric version and declare an external named pg0 volume. Updates assume both pins are literal YAML scalars. Updates do not run automatically during startup.

Set **CPU limit (logical CPUs)** in the local LLM setup to cap the inference container, or leave it empty for no quota. Set any API and bridge CPU quotas in Compose. Keep the Compose Reflect prompt plus completion budget within the configured LLM context; restart the LLM after changing its quota or context.

[Hindsight](https://github.com/vectorize-io/hindsight) replaces agentmemory as the
memory service. It runs in Docker, so **Docker Desktop (Windows/macOS) or Docker
Engine (Linux) must be installed and running**. aih tracks it by container state,
not by PID, and never kills processes on its ports (on Windows they belong to Docker).

- **start** checks Docker, then starts the container named `hindsight` or, when it
  does not exist, pulls the image if needed and creates it with
  `docker run -d --restart unless-stopped --shm-size 1g`, loopback ports
  `127.0.0.1:8888` (API) and `127.0.0.1:9999` (UI) and the volume
  `hindsight-data:/home/hindsight/.pg0`. Start succeeds only when `GET /health`
  answers HTTP 200 (up to 3 minutes; the first boot initializes the database).
- **stop** runs `docker stop`; data stays in the volume. **logs** shows `docker logs`;
  the docker commands run by aih are recorded in `~/.aih/logs/hindsight.log`.
- **An existing container with the same name is reused as is**, for example one created
  by docker compose. aih starts/stops it but never recreates or updates it until you
  adopt it.
- **adopt** (`aih update hindsight --adopt`, or `u` twice in the dashboard: the first
  press explains, the second adopts) makes aih the owner of such a container. aih reads
  its image, published ports, data volume and environment, saves provider, model and
  base URL in the settings, the LLM key in `~/.aih/hindsight.env` and every other
  variable set on top of the image (failover models, timeouts...) in
  `~/.aih/hindsight-extra.env`, then stops it and recreates it on the same volume with
  the same image. Ports are published on loopback only. Adoption is refused, changing
  nothing, unless the data is in a single Docker volume mounted at
  `/home/hindsight/.pg0`. Afterwards stop using the tool that created the container
  (`docker compose up` would conflict on the name).
- Containers created by aih carry the labels `io.aih.managed=true` and a settings
  fingerprint: after a settings change they are recreated on the next start (or by
  *Save and apply now* if running), always keeping the data volume.
- **update** (`aih update hindsight` or `u`) works on containers created or adopted by
  aih. When the image is the official one with a version tag (`:1.1.0`), it pulls the
  latest GitHub release and saves the new tag in the settings; any other tag
  (`:latest`, custom images) is pulled again and nothing happens if the image did not
  change. Before replacing the container aih stops it and archives the data volume to
  `~/.aih/backups/hindsight-<timestamp>.tgz` (the two most recent are kept), because a
  newer version may migrate the database. If the archive fails, the old container is
  started again and nothing changes. A running container is recreated and checked again
  through `/health`. To go back, restore the archive into the volume with the container
  stopped and set the previous tag in the settings:
  `docker run --rm -v hindsight-data:/d -v ~/.aih/backups:/b alpine sh -c "rm -rf /d/* /d/.[!.]* && tar xzf /b/<file> -C /d"`.
- aih refuses to start its container while another container not created by aih is
  running on the same data volume (two Hindsight servers would corrupt the database);
  `u` on hindsight then offers to adopt that container.

#### Local LLM (`hindsight-llm`)

Hindsight can send some operations to a local model while the others keep the LLM
above. When enabled in setup (step **Hindsight local LLM**), aih also manages a
llama.cpp server container, `hindsight-llm`:

- Both containers join the Docker network `aih-hindsight` (created when needed);
  Hindsight calls `http://hindsight-llm:8080/v1`. The server is also published on
  `127.0.0.1:8085` for its health check and your own tests.
- Settings: image (pin a build, e.g. `server-cuda-b12282`), models folder (mounted read-only at
  `/models`), model file, optional LoRA adapter, alias, GPUs (`--gpus all` by default,
  `none` for CPU), context size, parallel slots, extra llama-server arguments, the
  operations to route (`reflect`, `retain`, `consolidation`, `mental_model_refresh`;
  mental model refresh follows reflect unless chosen), max concurrent requests, timeout
  and the reflect token budgets. aih writes the matching `HINDSIGHT_API_<OPERATION>_LLM_*`
  variables; they override the same names in the extra env file. Setup refuses a reflect
  budget (context + completion) larger than one slot.
- **start hindsight** starts the local LLM first and starts Hindsight only after the LLM
  answers `/health` (up to 5 minutes while the model loads) and, when its container is new
  or was recreated, a one-token test completion. **stop hindsight** stops Hindsight, then
  the LLM. `hindsight-llm` can also be started, stopped and restarted on its own; stopping
  it while Hindsight runs makes the routed operations fail until it is back.
- The dashboard shows it as its own row: health from llama.cpp `/health` (`degraded` while
  loading), `VERSION` is the llama.cpp build and `UPDATE` shows `pinned`.
- **The llama.cpp build is changed by hand**: edit the image tag in setup. `u` /
  `aih update hindsight-llm` only pulls the same tag again; if the image changed it
  recreates the container, and if the new image fails its health check or test completion
  it goes back to the previous image. The container holds no data, so there is no backup.
- Adopting works for a whole docker compose stack: `aih update hindsight --adopt` on a
  Hindsight container whose operations call another container (e.g.
  `http://lfm3-hindsight:8080/v1`) imports that container's image, models folder,
  arguments and GPUs as the local LLM settings, archives the data volume, and recreates
  both as `hindsight` and `hindsight-llm`. A stopped container left by aih under one of
  those names is replaced. Afterwards do not run `docker compose up` for that project again.

Settings are edited in `aih status --ui` → **`c`** after selecting **hindsight** in the
Startup step: container name, image (default `ghcr.io/vectorize-io/hindsight:latest`),
API/UI ports, data volume, LLM provider (`HINDSIGHT_API_LLM_PROVIDER`, default `openai`),
model, OpenAI-compatible base URL (from the container use `host.docker.internal`, e.g.
`http://host.docker.internal:10100/v1` for OCX), API key and an optional extra
`--env-file` for advanced `HINDSIGHT_*` variables. Non-secret values are saved in
`state.config.hindsight`; the key is saved only in `~/.aih/hindsight.env` and passed with
`--env-file`, never on the command line. Without a saved key, `HINDSIGHT_API_LLM_API_KEY`
from aih's environment is forwarded. **Check** in the summary verifies Docker, key,
image, ports, container ownership and current health without changing anything.

Hindsight's health is its `/health` readiness (including the database); `VERSION`
comes from `/health/live`. See [Live health checks](#live-health-checks) for the dashboard columns.

Upgrading from agentmemory: saved Startup selections and `state.json` entries are
migrated automatically; aih no longer manages or stops a still-running agentmemory,
so stop it manually (`npx @agentmemory/agentmemory stop`) if needed.

---

## ✨ Key Features

- 🔍 **Real-Time Auto-Discovery**: Automatically queries OS process tables (`Win32_Process` and TCP listening connections on Windows, `ps` on Unix) to discover and manage processes started from external terminal windows.
- 🌐 **One-Click Dashboard Launcher**: Run `aih open` to launch service dashboards in your browser in separate tabs.
- 🛡️ **Clean Process Tree Termination**: Kills parent and all nested child worker processes (`node.exe`, `python.exe`, etc.) ensuring no ports remain locked.
- 📜 **Live Log Streaming**: Unified stdout/stderr log capture per service with live real-time tailing (`aih logs <service> -f`).
- 🤖 **Agent & Automation Friendly**: Native `--json` output format for IDE integrations, subagents, and automated workflows.
- 🔀 **Compression Presets**: pxpipe as a library, Headroom compression, RTK stdin filtering, or ordered combinations.
- 📊 **Proxy Savings**: Per-stage token estimates in `aih stats proxy`, the interactive UI and proxy logs.

---

## 💻 CLI Reference

Run `aih --help` for the command summary and examples. Replace `<values>` with
your own values; brackets below mark optional arguments. Quote values containing
spaces, such as `--interceptor "./my hooks/interceptor.mjs"`.

| Command syntax | Example |
| --- | --- |
| `status [services...] [--json] [--ui]` | `aih status ocx proxy --json`; `aih status --ui` |
| `start [services...] [--models <list>] [--json]` | `aih start --models "gpt-6-astra,anthropic/claude-fable*"` |
| `start proxy [upstream] [proxy options] [--json]` | `aih start proxy http://127.0.0.1:10100/ --listen http://127.0.0.1:10102 --preset pxpipe` |
| `stop [services...]` | `aih stop ocx hindsight` |
| `restart [services...] [--json]` | `aih restart ocx hindsight --json` |
| `restart proxy [upstream] [proxy options] [--json]` | `aih restart proxy --models="gpt-6-astra,anthropic/claude-fable*"` |
| `update [--json]` | `aih update` (update aih itself from npm) |
| `update <services...> [--json] [--adopt]` | `aih update ocx hindsight --json`; `aih ocx update`; `aih update hindsight --adopt` |
| `open [services...] [--repo]` | `aih open hindsight`; `aih open proxy --repo` |
| `logs <service> [-n <lines>] [-f]` | `aih logs proxy --lines=100 --follow` |
| `stats proxy [--json]` | `aih stats proxy --json` |
| `install` | `aih install` (build/install the standalone binary; requires Bun) |
| `version`, `help` | `aih --version`; `aih --help` |

Aliases: `ps`, `ls`, `list` for `status`; `up` for `start`; `down` for `stop`;
`dashboard`, `dash` for `open`; `log` for `logs`. `-ui` also enables the status
dashboard, `--lines`/`--follow` are the long log options, and `-v`/`-h` show
version/help. Proxy URL and option values are detailed [below](#proxy-option-values).

### 1. Status Overview

```bash
aih status
# Interactive view (press q to exit)
aih status -ui
# or simply
aih
```

*Output:*
```text
ai-helper v1.2.6 — Background AI Ecosystem Service Manager

SERVICE       STATUS        PID   UPTIME   ADDRESS                  REPO                                       COMMAND
───────────   ─────────   ─────   ──────   ──────────────────────   ─────────────────────────────────────────  ────────────────────────────
pxpipe        ● RUNNING   36212   1h 42m   http://localhost:47821   https://github.com/teamchong/pxpipe         npx pxpipe-proxy
ocx           ● RUNNING   31540      54s   http://localhost:10100   https://github.com/lidge-jun/opencodex      ocx start
hindsight     ● RUNNING       -   1h 32m   http://localhost:9999    https://github.com/vectorize-io/hindsight   docker container hindsight (ghcr.io/vectorize-io/hindsight:latest)

Use 'aih open [service]' to open dashboards in browser or 'aih start' to launch.
```

Run `aih status --ui` in a terminal for the interactive live dashboard. Its
`REPO` column shows the GitHub owner/repository and `URL` the dashboard address.
Press **`g`** to open the selected service's repository and **`o`** its dashboard.
Plain `status` prints full repository links, and `status --json`
includes `repositoryUrl` (null for custom services without metadata). The built-in
proxy links to ai-helper's repository, not its forwarding address.

#### Guided proxy setup

Press **`c` — setup** from anywhere in `aih status --ui`, even before the
proxy's first start. The wizard edits a local draft: upstream/listener, supported
ordered recipes, model list, Headroom URL, RTK filter, pxpipe native-image handling,
interceptor `.mjs` and maximum body size. Tool-specific fields appear only when
that tool is enabled. pxpipe is bundled as a library; its separate daemon is not required.

- **Enter/Tab** advances; **Shift+Tab** goes back. Arrows/Space select recipe/options.
- Text fields support arrows, Home/End, Backspace/Delete and **Ctrl+U** to clear.
  Comma-separated model entries can be edited/removed directly; `*` selects all models.
- Each field shows **Initial value** (the draft loaded when setup opened) and
  **Current setting** (the actual worker configuration, refreshed with the dashboard).
  A stopped proxy is marked explicitly; an unconfigured proxy shows **not configured**.
  Pending saved settings can differ from the current worker. The editable line is the new draft.
- The **Startup** step selects which services launch together with plain `aih start`
  or `aih up`: OCX, Hindsight, standalone pxpipe, Headroom and the built-in proxy.
  Use **Up/Down** to move, **Space** to toggle and **Enter** to continue. Select at
  least one service. Choices are saved with setup in `state.config.startServices`.
  Upstream services launch first, followed by the built-in proxy. Until configured,
  the defaults remain OCX, Hindsight and proxy. Explicit targets such as
  `aih start ocx` override the selection; `aih start --gpt` keeps its dedicated workflow.
  Saving/applying setup does not launch the selected services immediately: the
  selection takes effect on the next plain start/up. Apply now only starts/restarts the proxy
  (and recreates a running aih-managed Hindsight container whose settings changed).
- When **hindsight** is selected in Startup, the wizard continues with its Docker
  settings; see [Hindsight (Docker)](#hindsight-docker). Otherwise they are skipped and left unchanged.
- **Esc** cancels; a modified draft asks for confirmation before discarding it.
- The final summary marks differences from the running configuration. Use arrows
  and Enter to choose an action, and **PgUp/PgDn** to scroll details.
- **Check** checks the listener, RTK executable, bundled pxpipe and interceptor
  readability, then probes upstream/Headroom without credentials. Endpoint failures
  are advisory: reachability is not proof of authenticated API compatibility.
  Interceptor code is never executed by preflight.
- **Save only** persists the desired configuration without touching the current
  process. It also works while stopped; it does not start dependencies or the proxy.
- **Save and apply now** repeats preflight, then starts/restarts the proxy. Restart
  interrupts active requests and streams; this is not hot reload. On startup failure,
  AIH attempts to restore the previous running configuration and reports recovery failures.
  If stopping the current proxy fails, AIH saves the desired settings without starting
  a replacement. For Windows access-denied errors, stop/restart from a terminal with
  the same permissions as the proxy (Administrator if it was started elevated).

Desired settings live in `state.config.proxyOptions`; `state.services.proxy.proxyOptions`
continues to describe the actual worker. Saved setup wins over legacy `pxpipe-models`
and no-target start defaults. Explicit CLI options still override saved setup and,
once a setup exists, successful starts retain the effective configuration there.
`aih config pxpipe-models=...` explicitly updates the setup model preference too.
Empty optional values persist as resets, not as omitted overrides.

The dashboard's
`VERSION` column shows the running service version when available, otherwise the
installed version. `UPDATE` shows `↑ <version>` for an available update,
`up to date` when no newer version is found, or `n/a` when the check cannot be
completed. Checks query npm/PyPI (GitHub releases for Hindsight) in the background every five minutes and after
a service restart; they never install or update services.

Press **`u`** to update the selected service to the latest available release.
The action checks the registry again, reports progress/results in the footer,
and refreshes version information even for stopped services. Repeated action
keys are ignored while an operation is in progress. Only services that were
running are stopped and restarted; stopped services stay stopped.

#### Live health checks

The **`HEALTH`** column shows the last health reading of each running service and
**`LAST CHECK`** its age (`3s ago`, yellow after 15 seconds). Readings are taken every
5 seconds, in the background, and immediately after a start/stop/restart or PID change;
stopped services are not probed.

| Service | Endpoint | Healthy when |
| --- | --- | --- |
| `ocx` | `GET /healthz` | `service: "opencodex"` and `status: "ok"` |
| `headroom` | `GET /health` | a Headroom answer with `status: "healthy"` |
| `proxy` | `GET /__aih/health` (answered by the proxy itself, never forwarded or recorded) | `service: "aih-proxy"`, `status: "ok"` |
| `hindsight` | `GET /health` on the API port | HTTP 200 and `status: "healthy"` (database connected) |
| `pxpipe` | `GET /proxy-stats` | the standalone pxpipe answers with JSON (it has no health route) |

Values: `ok`, `degraded` (the service answers but reports a problem or an HTTP error),
`unreachable` (no answer or timeout), `unverified` (something answers on the port but it
is not the expected service), `stopped`, `no docker` (Docker unavailable) and `-` for
services without a health check. A proxy started by an older aih forwards
`/__aih/health` upstream and shows `unverified` until it is restarted. When the proxy is
verified, the pipeline shows `aih proxy: verified` instead of `process running`.

Both `PIPELINE` and `REQUEST STREAM` read the native AIH proxy snapshot,
`~/.aih/proxy-stats.json` (`AIH_HOME` overrides the directory), not Headroom's
metrics or savings event log. `PIPELINE` shows recorded requests, changed requests,
preset errors, estimated token savings and each stage's application/measurement
counts. `proc/s` measures preset processing between successful samples, not all
proxy traffic or token-generation speed. Counters persist across restarts.

`REQUEST STREAM` shows the latest recorded events with local time, model,
HTTP/WS transport, preset, changed/unchanged/error outcome, estimated savings
and stage reasons. When Codex supplies `x-codex-turn-metadata`, events also show
the session ID (falling back to the thread ID) and Git project (`owner/repo` from
the first available workspace remote). These fields are recorded only for new
requests; older events or clients without this metadata omit them. After an
upgrade, restart the proxy and reopen the updated dashboard; a source checkout
can be run directly with `node bin/cli.js status --ui` to avoid an older global
installation taking precedence on PATH.

Request timings use a monotonic clock and appear on new events:

- `proxy`: preset processing, including request decompression and serialization,
  but excluding client upload, custom interceptors and forwarding.
- `header`: time from dispatching the upstream HTTP request to receiving its
  response headers, including connection setup and upstream request upload.
  This is **not** time to first model token; SSE headers can arrive before output.
- `tot`: time from receiving the client's HTTP request headers until the proxy
  finishes sending the response (or the connection fails/closes). Includes client
  upload, preset/interceptor work, upstream waiting and streaming/downstream
  backpressure; it does not confirm delivery to the client application.

HTTP/SSE entries also show the upstream HTTP status and incomplete/error states.
The existing event is updated without counting another request. A pending state
only means no completion was recorded (for example after a proxy crash), not a
global count of active calls. Updates do not bring evicted events back into the
bounded recent list. WebSocket events report **only preset time**: connection
duration and arbitrary response frames cannot safely be attributed to individual
calls. Missing/older timings remain `n/a`. Error responses that arrive normally
(such as HTTP 500) retain their status; a transport failure is marked separately
from a preset error. Preset `none` remains unrecorded.

Press **`d`** for source/configuration details and per-stage
before/after token counts, percentages and measurement methods. Unknown savings
remain unknown; partial estimates and token increases are explicitly marked.
The panels do not infer provider cache savings, costs, model-only latency or
active request counts. Preset `none` and interceptor-only traffic are not recorded.

A running process is not a health check, and the final upstream is not monitored.
Snapshot read time is separate from last-event time: an idle proxy is not stale
just because no new event arrived. After a failed read, five seconds without a
sample or a stopped proxy, totals/events are historical and live rates are hidden.
Narrow terminals keep space for the newest events and service controls.

---

### Update aih

```bash
aih update                         # update aih itself to the latest npm release
aih update --json                  # JSON result array, exit code 1 on failure
aih --version                      # verify the installed version
```

Without service targets, `aih update` runs
`npm install --global @drakonkat/ai-helper@latest --no-audit --no-fund`.
It does not update or restart managed services. npm must be on PATH and its
global installation directory writable. Installer output is captured in
`~/.aih/logs/aih.log` (or under `AIH_HOME`), with failure details in the result.

This updates the global npm installation, not a source checkout, local dependency,
or standalone executable. Rebuild standalone executables separately and ensure
your shell resolves `aih` to the installation you intend to use. Restart a running
built-in proxy with `aih restart proxy` to load the updated code.

### Update Managed Services

```bash
aih ocx update                     # update OpenCodex to the latest available release
aih update ocx                     # equivalent command-first form
aih update ocx hindsight           # update selected services
aih update hindsight --adopt       # take over a Hindsight container not created by aih
aih update pxpipe ocx hindsight headroom    # all managed services, not aih itself
aih update ocx --json              # JSON result array, exit code 1 on any failure
```

Updates are explicit: automatic version checks remain read-only. A current
installation is left unchanged. Running services are restarted after an update;
stopped services are not started. If installation fails after stopping a running
service, aih attempts to start it again and reports any recovery failure.
Unknown/custom service targets are rejected before any selected service is
changed. The built-in `proxy` is part of ai-helper itself and cannot be updated
as a service: use `aih update` without targets or rebuild the standalone executable
instead. The proxy's bundled pxpipe library is likewise updated with ai-helper,
not by updating the separate `pxpipe` service.

The Node services use `npm install --global <package>@latest` (`pxpipe-proxy`,
`@bitkyc08/opencodex`), so npm must be available and
its global installation directory writable and on PATH. Headroom is updated with its own
`headroom update --yes` command to respect the existing Python installation.
**If Headroom is not installed, the same command installs it** on the machine running aih:
with `uv tool install --python 3.12 "headroom-ai[proxy]"` when uv exists; otherwise uv is
bootstrapped through Python 3.10+ (`python -m pip install --user uv`), and Python itself is
installed first with winget (Windows), Homebrew (macOS) or apt-get/dnf (Linux, needs root or
passwordless sudo). Tool directories are added to aih's PATH for the run and the first launch
is warmed up before the version check; open a new terminal to get `headroom` on your shell PATH.
Installer output is captured in `aih logs <service>` rather than mixed into
JSON or the live dashboard. An explicitly updated npx service is launched with
the verified package version so an older project dependency/cache cannot win.

---

### 2. Open Dashboards in Browser

```bash
# Open service dashboards (proxy is excluded)
aih open

# Open only a specific dashboard
aih open hindsight        # Opens http://localhost:9999 (Hindsight UI)
aih open ocx              # Opens http://localhost:10100
aih open pxpipe           # Opens http://localhost:47821

# Open a repository instead of a dashboard (also works for the built-in proxy)
aih open ocx --repo
aih open proxy --repo
```

---

### 3. Start Services

```bash
# Start ocx, hindsight (Docker) and the pxpipe proxy
aih start

# Start a specific service
aih start pxpipe
aih start hindsight
```

Without service targets, `aih start` (or `aih up`) starts `ocx`, `hindsight`,
then the built-in proxy with these options:

```bash
aih start proxy http://127.0.0.1:10100/ --listen http://127.0.0.1:10102 --preset pxpipe --models "gpt-6-astra,google-antigravity/gemini-3.8*,anthropic/claude-fable*"
```

The built-in proxy uses the pinned `pxpipe-proxy` **0.14.0** library. Update aih
to receive this embedded version; updating the separate global `pxpipe` command
does not update an older aih installation or standalone binary. See the
[offline CPU profiling report](docs/pxpipe-performance-2026-09-30.md) for measured
tokenization costs and worker-thread experiments.

Pxpipe transformations and their token estimates run in up to **two persistent
CPU workers**. Excluded models bypass the worker queue; HTTP and SSE streaming
remain on the main thread. Each Codex thread keeps a stable worker to reuse caches;
a new thread (for example a forked subagent) starts on its parent's worker only when
that worker is idle, otherwise on the least busy one. Each worker accepts up to 4
waiting requests, each waiting at most 10 s, and all waiting input is capped at
4 × `--max-body-bytes`. Requests over these limits, or with bodies over 64 MiB, are
**forwarded without pxpipe** (stage reason `queue_full`, `queue_timeout` or
`body_too_large`) instead of failing; pxpipe-only requests are checked before
parsing. Compressed bodies that decompress beyond `--max-body-bytes` are forwarded
unchanged. Disconnecting cancels queued work; an active transformation finishes on
its warm worker and its result is discarded (a worker still busy after 120 s is
replaced). Shutdown closes both workers.

Installation applies a version-checked correction to pxpipe 0.14.0: diagnostic
composition counts exclude encrypted reasoning, opaque compaction and media data,
including JSON-serialized tool media. Forwarded payloads keep these values intact.
`responsesComposition.partial` and `excludedBytes` identify incomplete diagnostic
counts. Lifecycle scripts must be enabled for this correction; standalone builds
include it automatically. Dependency upgrades require reviewing the correction.

The request stream separates total preset time (`proxy`), worker queue time
(`coda`), transformation time (`pxpipe`) and, on supporting Node versions, worker
CPU time (`CPU`). Header and total response times retain their existing meaning;
worker isolation does not shorten provider generation time.
`loop max` is the maximum sampled main-thread scheduling delay since the preceding
preset event beyond the 20 ms sampling interval, shared across requests. Queue
time includes cold worker startup.

Pass `--models` to `aih start` (or `aih up`) to override the proxy's model list:

```bash
aih start --models "gpt-6-astra,anthropic/claude-fable*"
aih up --models="gpt-6-astra,anthropic/claude-fable*"  # Equivalent value syntax
aih start --models=  # Use pxpipe's default model selection
```

To save a model list once and reuse it on subsequent starts:

```bash
aih config pxpipe-models="gpt-6-astra,claude-opus-5-5"
aih start
```

The preference is saved in `~/.aih/state.json` (or `AIH_HOME/state.json`).
It applies to `start`/`up` and proxy starts/restarts; an explicit `--models`
takes precedence without changing the legacy preference. If a dashboard setup
exists, successful starts retain their effective options in that setup instead.
`aih config pxpipe-models=`
saves pxpipe's default selection. Configuration does not restart a running proxy.

The value is passed only to the built-in proxy; `ocx` and `hindsight` start
normally. `--models=` passes an empty string; `--models ""` also works when your
shell preserves empty arguments. A bare `--models` without a value is an error.
See [Select models](#select-models) for matching and compression behavior.

Without a saved Startup selection, no-target `start`/`up` launches OCX, Hindsight
and proxy. Unless a dashboard setup has been saved, these commands supply the upstream, listener and preset above
on every invocation, plus the configured model list (or the list above if unset),
unless `--models` overrides it.
Other saved proxy options are retained.
A first `aih start proxy <upstream>` instead uses listener `http://127.0.0.1:10101`
and preset `none` unless specified. After configuration, `aih start proxy` reuses
saved options, including the upstream. Use the dedicated `start proxy` /
`restart proxy` forms for `--listen`, `--preset` and other proxy options.

If the proxy is already running with different options, use `aih restart proxy`
to apply changes, for example `aih restart proxy --models "gpt-6-astra"`.
Omitted proxy options retain their saved values.

`aih start` (also `aih up` and starts targeting individual services) checks npm's
`latest` release of `@drakonkat/ai-helper`. If a newer version exists, it prints
the installed/latest versions and the update command to stderr. The check times
out after 1.5 seconds; network errors never prevent startup. Updates are not
installed automatically. Compiled executables must be rebuilt to update them.

### Astra / `--gpt` (Windows)

```powershell
aih start --gpt
aih start --gpt --json
```

Uses the configured Windows compression stack: starts OCX when needed, then pxpipe on **47822** and Headroom on **8788**, and selects **gpt-6-astra** with the `pxpipe-codex` provider in Codex's user config. Requests follow **Codex → Headroom → pxpipe → OCX → ChatGPT subscription**. OCX retains its canonical OpenAI endpoint and uses account pool mode; Anthropic's OCX endpoint is direct to avoid a routing loop.

The provider keeps `requires_openai_auth = true` so Codex shows your signed-in ChatGPT profile. `experimental_bearer_token = "local-proxy"` keeps model requests using the local placeholder credential; OCX supplies the real upstream credentials. Both settings are needed: enabling OpenAI auth alone sends the ChatGPT token to the proxies and can break Claude routing. Reopen Codex if an already-running app still displays the provider label after this configuration change.

The startup uses the same banner, colors and per-process output as plain `aih start`, including the actual listening PID:

```text
Starting service(s): ocx, pxpipe, headroom...

  Launching ocx... already running (PID: 1100)
  Launching pxpipe... started (PID: 2200)
  Launching headroom... started (PID: 3300)
```

The JavaScript launchers are **included in the package and standalone build**; no external `.ps1` files are required. Install/login to OCX and install Node.js, pxpipe-proxy and Headroom first. AIH finds Node and Headroom through `PATH` (also `~/.local/bin/headroom.exe`), and pxpipe through global npm or its npm cache, without fixed cache hashes or user-specific paths. Missing dependencies produce an installation hint; AIH does not install tools or create subscription credentials.

Paths default to the current user's home and respect `CODEX_HOME`, `APPDATA`, `LOCALAPPDATA`, `XDG_CONFIG_HOME`, and npm's cache/prefix configuration. Nonstandard installations can set `NODE_BINARY`, `PXPIPE_CLI_PATH` (the package's `bin/cli.js`) and `HEADROOM_BINARY`. Existing `PXPIPE_CONFIG`, `PXPIPE_LOG`, `PXPIPE_GPT_PROFILES`, `HEADROOM_WORKSPACE_DIR`, `HEADROOM_CONFIG_DIR` and `HEADROOM_SETTINGS_PATH` overrides are supported. The bundled Astra compression profile matches the previous launcher; Headroom runs with `--lossless --no-cache`.

Startup follows dependency order (OCX, pxpipe, Headroom); **requests flow the other way: Headroom → pxpipe → OCX**, which selects the final endpoint by model. Both pxpipe upstreams point to OCX on 10100. Hidden, on-demand Windows tasks named `AIH-GPT-<user>-pxpipe` and `AIH-GPT-<user>-headroom` keep the proxies alive independently of Codex, without boot/login triggers or external script files. Logs are `gpt-<service>.stdout.log` / `gpt-<service>.stderr.log` in `~/.pxpipe` and the Headroom workspace. Healthy existing instances are reused, including instances started by the old launchers; existing external scripts/tasks are not removed or changed. An occupied but unhealthy port fails its readiness check rather than spawning a duplicate.

Plain `aih start`, stop/restart and the TUI retain their existing service behavior; use `aih start --gpt` to bring up/check this chain and its printed URLs to access its dashboards. `--json` prints only JSON, including a `services` array with process IDs and already-running status.

The command backs up configuration files under `~/.aih/backups/gpt-*`, checks Headroom's actual upstream settings and verifies that Astra appears in the model catalog through the chain. AIH selects Astra last, after these checks. OCX can also sync Codex config during its own cold startup, so AIH saves the original before starting OCX; that backup remains available if startup fails. **Start a new Codex task** afterward: existing tasks can retain their old provider even after restarting the app. The existing pxpipe compression profile and Headroom compression options are preserved.

---

### 4. Stop Services

```bash
# Stop all running services (terminates process trees cleanly)
aih stop

# Stop a specific service
aih stop ocx
```

---

### 5. Restart Services

```bash
# Restart all services
aih restart

# Restart a specific service
aih restart pxpipe
```

---

### 6. View & Follow Logs

```bash
# View last 50 lines of logs
aih logs pxpipe

# View last 100 lines
aih logs hindsight -n 100      # docker logs of the Hindsight container

# Stream logs in real-time (like tail -f)
aih logs ocx -f

# Long options and equals syntax
aih logs proxy --lines=100 --follow
```

---

## HTTP / WebSocket Proxy

Requires **Node.js 20.19+** (also on PATH when using the Bun CLI or compiled executable).
Use **Node.js 24+ for Codex**, whose Zstandard request compression needs Node.js 22.15+.

### Proxy option values

Use `aih start proxy <upstream> [options]` on first configuration, or
`aih restart proxy [upstream] [options]` to change it. The upstream is an HTTP(S)
destination, for example `http://127.0.0.1:10100/`. Unspecified values reuse saved
options; defaults in this table apply when no saved value exists.

| Option and example value | Meaning / default |
| --- | --- |
| `--listen http://127.0.0.1:10102` | Loopback HTTP listener; default `http://127.0.0.1:10101`. |
| `--preset headroom-pxpipe` | Pipeline; default `none`. Choices: `none`, `pxpipe`, `headroom`, `rtk`, `headroom-pxpipe`, `rtk-pxpipe`, `rtk-headroom-pxpipe`. |
| `--models "gpt-6-astra,anthropic/claude-fable*"` | Entire pipeline allowlist; `--models "*"` selects all; empty restores pxpipe defaults with RTK/Headroom on all. Also accepted by generic `start`/`up`. |
| `--pxpipe-native-images allow\|bypass` | Allow pxpipe on native-image requests (default) or bypass that stage. |
| `--interceptor "./my hooks/interceptor.mjs"` | Custom JavaScript hooks, loaded at startup; default none. `--interceptor=` clears the saved path. |
| `--headroom-url http://127.0.0.1:8787` | Headroom compression service; default shown. |
| `--rtk-filter grep` | Fixed RTK filter for matching tool output; default auto-detection. `--rtk-filter=` resets it. |
| `--max-body-bytes 67108864` | Buffered HTTP / WebSocket limit in bytes; default 64 MiB. |
| `--json` | Emit the proxy start/restart result as JSON. |

String options accept both `--option value` and `--option=value`.

### Start a compression pipeline

For a local OpenCodex upstream on port `10100`, with the aih listener on `10102`:

```bash
# Start the upstream and compression service, if not already running
aih start ocx
aih start headroom

# First start: Headroom -> pxpipe library -> OpenCodex
aih start proxy http://127.0.0.1:10100/ --listen http://127.0.0.1:10102 --preset headroom-pxpipe --models "gpt-6-astra,google-antigravity/gemini-3.8*"

# Inspect traffic and savings
aih stats proxy
aih status -ui
aih logs proxy -f
```

Codex's two root base URLs are configured automatically after aih's proxy starts
successfully (see below). For other clients, set the API base URL to
**`http://127.0.0.1:10102/v1`**. The client
must connect to `10102` for these presets and statistics to run; connecting
directly to OpenCodex (`10100`), Headroom (`8787`) or pxpipe (`47821`) bypasses
this aih proxy. Keep the client's existing credentials and selected model.
Other clients are not configured automatically.

### Automatic Codex configuration

After `aih start proxy` / `aih restart proxy`, and after `aih start ocx` /
`aih restart ocx` when an aih-managed proxy is running, aih sets these **root**
keys in `$CODEX_HOME/config.toml` (default: `~/.codex/config.toml`):

```toml
openai_base_url = "http://127.0.0.1:10102/v1"
experimental_realtime_ws_base_url = "http://127.0.0.1:10102/v1"
```

The URL uses the proxy's **actual bound host and port**, including dynamically
allocated ports, never its upstream address. Both keys use the HTTP base URL;
the realtime client handles the WebSocket transport. `start` on an already-running
service also reconciles the settings, and TUI start/restart actions use the same path.
When starting ocx, or a proxy targeting a known running ocx, aih waits up to 30 seconds
for ocx's `/readyz` response (`service: opencodex`, `status: ready`) before writing:
a live process or `/healthz` alone can precede ocx's own Codex configuration writes.
Older ocx versions without this readiness contract produce a warning rather than
risk a competing write. Neither credentials nor ocx's upstream/provider settings
are changed.

Automatic configuration targets root upstream URLs. For upstreams with a path
prefix (for example `/v1` or `/backend-api/codex`), aih warns and leaves Codex's
URLs unchanged: those routes require an explicitly chosen client base path to
avoid duplicating the API prefix.

Comments, line endings and other TOML settings are preserved. A first-write backup
of an existing file is kept at `config.toml.aih.bak` and never overwritten; a missing
config is created. Writes are locked and atomic. Invalid TOML, conflicting active
profile URL overrides, links, concurrent modifications, or filesystem errors leave
the config unchanged and produce a warning without stopping a successfully started
service. Profile/provider tables are never rewritten. Profiles selected explicitly
by a client and environment/CLI overrides can still take precedence over these root keys.

Set **`AIH_CODEX_AUTOCONFIG=0`** to disable this behavior, including in automation.
`status` and discovery are read-only with respect to Codex. Stopping the proxy does
not restore previous settings automatically; reconnect/reconfigure Codex before
using it without the proxy. Restart an already-open Codex client if it cached its
configuration. JSON start/restart results include a `codexConfig` outcome.

After the first start, use `restart` to change options; unspecified options are
retained. Choose one of these alternatives:

```bash
# Keep the destination, listener and model selection; change the pipeline
aih restart proxy --preset rtk-pxpipe --rtk-filter=
aih restart proxy --preset pxpipe
aih restart proxy --preset headroom
aih restart proxy --preset rtk --rtk-filter=

# Return to Headroom -> pxpipe
aih restart proxy --preset headroom-pxpipe

# Forward without compression; clear any previously saved custom interceptor
aih restart proxy --preset none --interceptor=
```

RTK presets require an `rtk` executable with `rtk pipe` support on PATH.
The optional `rtk-headroom-pxpipe` recipe runs RTK -> Headroom -> pxpipe, in that
order, and is included in the [benchmark](docs/benchmark.md). Adding/testing it
does not change the active proxy recipe. Double compression can lose facts and
should be evaluated before selecting it for everyday traffic.
The benchmark also offers an opt-in `--suite quality` (12 Responses cases) and
`*-native-bypass` flow variants to compare pxpipe with/without native image
attachments. These variants do not reconfigure the everyday proxy. See the
[quality and native-image benchmark](docs/benchmark.md#suite-qualità-e-richieste-con-immagini-native).
`--rtk-filter=` selects automatic detection; `--rtk-filter grep` applies the
grep-output filter to every tool result, so use it only with matching output.

### Select models

**All models are forwarded.** An explicit `--models` list selects the entire
compression recipe: excluded requests bypass RTK, Headroom and pxpipe unchanged.
This replaces the older pxpipe-only filtering behavior. `--models "*"` includes
all models. With an empty/omitted selection, pxpipe uses its supported-model
defaults while RTK/Headroom process all eligible requests.
Names match the `model` in the request, including any provider prefix.
For example, an AGY catalog entry can be `google-antigravity/gemini-3.8-flash`,
while Astra is `gpt-6-astra`.

```bash
# Exact Astra name plus any Gemini 3.8 variant under the AGY prefix
aih restart proxy --models "gpt-6-astra,google-antigravity/gemini-3.8*"

# Include the GPT-5.5 and GPT-5.6 selections too
aih restart proxy --models "gpt-5.5,gpt-5.6*,gpt-6-astra,google-antigravity/gemini-3.8*"

# Restore pxpipe's own default selection
aih restart proxy --models=
```

An explicit list **replaces** the saved list. A trailing `*` matches a prefix:
`anthropic/claude-fable*` includes `anthropic/claude-fable-5-1`. Other wildcard
positions are unsupported; use the exact IDs from your client's model catalog.
Selecting a model allows compression but does not force it: pxpipe can leave short or unprofitable
requests unchanged. The upstream must support the selected model/API format.

### Transport and lifecycle

```bash
aih start proxy http://127.0.0.1:10100/
# Also accepts the shorthand: aih start proxy http:127.0.0.1:10100/

aih start proxy http://127.0.0.1:10100/ --listen http://127.0.0.1:10101 --interceptor ./interceptor.mjs
aih status proxy --json
aih logs proxy -f
aih restart proxy
aih stop proxy
```

The positional URL is the **upstream destination**. The default listener is
`http://127.0.0.1:10101`. Point the AI client's API base URL at this listener,
keeping its usual API path: for example, `http://127.0.0.1:10101/v1` forwards
`/v1/responses` to `http://127.0.0.1:10100/v1/responses`. WebSockets use the same
port and path with `ws://`; an HTTPS upstream automatically uses WSS.
An upstream path is a prefix: upstream `https://example.com/backend-api/codex`
plus client `/responses` becomes `/backend-api/codex/responses`.

`start` runs in the background and reports success only after the socket is
listening and the interceptor has loaded. One proxy is managed at a time;
`restart proxy <upstream> [options]` changes its configuration. Omitted options
reuse the last successful configuration, stored in `~/.aih/state.json`.
Use `--interceptor=` to clear an interceptor. Once configured, the proxy also
participates in unqualified `stop`, `restart` and `status` commands. Unqualified
`start` applies the [default startup options](#3-start-services) described above.

HTTP methods, paths, queries, authentication headers, status codes, cookies and
payload bytes are forwarded. SSE stays streaming, with backpressure and upstream
cancellation when the client disconnects. HTTP redirects are returned to the
client without following or rewriting `Location`. WebSocket text/binary messages,
subprotocol selection, ping/pong and close codes are relayed. `Host`, hop-by-hop
headers and WebSocket handshake/framing are regenerated for each connection.
TLS certificates are verified normally; HTTP body compression is preserved.

This is a **reverse proxy**: apart from the explicit Codex startup integration
above, it does not configure clients, intercept unrelated machine traffic,
implement CONNECT/TLS interception, or translate
between AI API formats. Both sides must speak the same protocol. The listener
accepts loopback addresses only. OpenCodex's
[HTTP/SSE relay](https://github.com/lidge-jun/opencodex/blob/main/src/server/relay.ts)
and [WebSocket bridge](https://github.com/lidge-jun/opencodex/blob/main/src/server/ws-bridge.ts)
were reviewed as transport references; provider-specific rewriting is left to
the upstream service or your interceptor.

### Reproducible proxy benchmarks

Compare the same corpus through real proxy presets without reconfiguring managed services
or mixing the aih proxy statistics. Offline replay measures common token estimates, latency and
information preservation; explicit `--live` adds provider usage and answer checks.

```powershell
npm run bench:proxy -- --presets none,pxpipe --formats responses --warmup 0 --repetitions 1
npm run bench:proxy -- --headroom-url http://127.0.0.1:8787 --repetitions 5
```

Results include JSON, JSONL, CSV and Markdown. Unknown image costs are not counted
as zero. JSON/JSONL records retain available proxy preset, worker queue/processing,
CPU and event-loop timings, plus live provider headers and first output; see the
benchmark documentation for measurement boundaries. Offline checks never claim
a semantic-quality winner. Benchmark-only
pxpipe allowlisting defaults to all fixture models so imaging is actually exercised.
See [benchmark documentation](docs/benchmark.md) for corpus customization, live
evaluation, privacy, limitations and quality/performance decision thresholds.

### Preset behavior

The recipes live in [src/proxy-presets.js](src/proxy-presets.js). All support
`--interceptor ./interceptor.mjs`, which runs **after** the preset for further
editing or logging. Configuration is saved; `aih restart proxy` reuses it.
Use `--models=` to restore pxpipe's default model selection and `--rtk-filter=`
to restore RTK auto-detection.

- **pxpipe:** calls the [pxpipe library](https://github.com/teamchong/pxpipe#library-use-no-proxy),
  selecting the transformer for Anthropic Messages, OpenAI Chat Completions or
  OpenAI Responses. `--models` is an explicit allowlist of exact names or trailing
  `*` prefixes; without it, pxpipe's own supported-model defaults apply. The library
  decides whether imaging is worthwhile; short/unprofitable requests stay unchanged.
  An explicit allowlist opts those models into imaging; it is not a quality guarantee.
- **headroom:** sends messages to [`POST /v1/compress`](https://headroomlabs-ai.github.io/headroom/proxy/)
  in `lossy_inline` mode, then forwards the result to your original upstream.
  It carries system prompts and tool definitions unchanged. For Responses it compresses
  only text in `function_call_output` items, preserving calls, IDs, reasoning and images.
  This compression endpoint does not provide the full Headroom proxy's tool-schema
  optimization or cache alignment. Set `HEADROOM_PROXY_TOKEN` before starting aih
  if Headroom requires its own token; the client's provider credentials are never
  sent to the compression service.
- **rtk:** runs [`rtk pipe`](https://github.com/rtk-ai/rtk) with tool-result text on
  stdin. `--rtk-filter` selects one fixed filter for all results; omit it for detection.
  Use a fixed filter only when the tool output matches that format. Empty or larger
  results are discarded. Prompts, tool calls and binary content are left untouched;
  no command from an AI request is executed.
- **headroom-pxpipe:** applies Headroom first, then pxpipe; an explicit `--models`
  list gates both stages.
- **rtk-pxpipe:** applies RTK to tool-result text first, then the pxpipe library.
  `--rtk-filter` controls RTK and an explicit `--models` list gates both stages.
  This chain needs RTK on PATH, with no Headroom service.

Presets process JSON POSTs on Messages, Chat Completions and Responses routes,
and outgoing WebSocket `response.create` events (flat or nested under `response`).
WebSocket model selection uses the event's model, then the last model on that
connection, then the URL's `model` query. Requests with no resolvable model pass
through. Binary frames, response events and SSE are unchanged. Gzip, deflate,
Brotli and Zstandard HTTP request bodies are decoded with the configured size limit only for
inspection; changed bodies are sent as plain JSON with corrected headers.
Zstandard (`Content-Encoding: zstd`, used by Codex) requires Node.js 22.15+.
Unsupported encodings pass through with a warning in `aih logs proxy`, without preset processing.
Headroom and RTK have a 30-second timeout. A failed stage returns HTTP 502 or
closes the WebSocket; it never silently retries the AI request.

### Proxy token savings

```bash
aih stats proxy           # cumulative savings by stage and last five requests
aih stats proxy --json    # counters and last 20 requests, for scripts
aih status -ui           # live proxy savings and configured pipeline
aih logs proxy -f        # per-request [aih stats] lines
```

Statistics start with the first eligible AI request processed by an active preset.
The worker stores counters and the last 20 measurements in `~/.aih/proxy-stats.json`
(`AIH_HOME` overrides the directory). They survive restarts and preset changes;
older traffic cannot be reconstructed. Prompts, tool outputs, images and credentials
are not stored in these statistics.

- Headroom supplies `tokens_before` and `tokens_after` for the messages sent to its
  compression endpoint. These are Headroom's counts, not provider billing usage.
- RTK uses local `o200k_base` token counts on each tool output before/after filtering.
- pxpipe uses its estimated text baseline minus image tokens and injected text.
  Where its transformer lacks these totals, a local text count plus the model's
  image-cost estimate is used. Image base64 is never counted as ordinary text.
- The total sums **incremental** savings from consecutive stages, including negative
  savings when a stage increases token use. Missing measurements are marked unknown
  and the total is marked partial. Model exclusions and unprofitable requests appear
  as zero savings with a reason.

These are **preset processing estimates**, before any custom interceptor. They do
not measure provider cache savings, prices, actual billed usage, or whether upstream
accepted the request. Errors in a preset count as processing failures with no credited
savings. Requests/events that the preset does not recognize are not counted.

The proxy has **no web dashboard**: its URL is a forwarding address. `aih open`
skips it, `aih open proxy` opens nothing, and the interactive UI offers no dashboard
shortcut when proxy is selected. Its statistics are available through the commands
above, without adding HTTP routes that could interfere with forwarded API paths.

### Proxy troubleshooting

| Symptom | What to check |
| --- | --- |
| No proxy statistics | Confirm `aih status proxy --json` shows a preset and the expected listener, point the client at that listener, then send a new request. `--preset none` does not produce preset savings. |
| Traffic in logs, but no statistics | Check content type/encoding in the example interceptor logs and any `[aih preset]` warnings. Zstandard requests require Node.js 22.15+. Unsupported encodings are forwarded without preset processing. |
| `model_excluded` | Match `--models` to the request's exact model ID, including provider prefixes; a new list replaces the old one. |
| Headroom shows `no_messages` | For Responses requests, this preset sends only tool-result text to Headroom. A request without tool outputs has nothing for that stage to compress. |
| Zero savings with `no_static_context`, `below_min_*` or `not_profitable` | The stage was reached but pxpipe chose to preserve the request. Zero savings is valid. |
| Headroom has traffic but the UI stream stays unchanged | Both UI panels use native proxy preset events. Point the client at the AIH listener and enable a preset; requests sent directly to Headroom are not included. |
| Startup fails | Read `aih logs proxy -n 100`. Check Node on PATH, upstream/listener ports, and the saved interceptor path. `aih restart proxy --interceptor=` clears a missing interceptor. |
| Windows build cannot replace `dist/aih.exe` (`EPERM`) | Exit any dashboard using that binary with `q`, then rebuild. |

With Windows NVM, the compiled CLI resolves the actual Node executable behind
the launcher before starting the worker. Node remains required on PATH even
when using the compiled aih executable.

### JavaScript interceptor

Copy [src/proxy-interceptor.example.mjs](src/proxy-interceptor.example.mjs), edit
it and pass its path with `--interceptor`. Files run as trusted local JavaScript,
with normal Node imports and filesystem access. They load once at startup;
restart the proxy to apply edits. `.mjs` works regardless of the surrounding
package's module type. `.js` follows Node's usual package rules.

```js
export async function onRequest(context) {
  const body = JSON.parse(context.body.toString("utf8"));
  console.log(context.method, context.path, body);
  // body.model = "another-model";
  context.body = JSON.stringify(body);
}

export function onWebSocketMessage(context) {
  if (!context.isBinary) {
    console.log(context.direction, context.body.toString("utf8"));
  }
}
```

All hooks are optional, may be async, and modify the supplied context in place;
return values are ignored. Unmodified bodies pass through. Body values accept
`Buffer`, `Uint8Array` or string. Header names use lowercase.

| Export | Context / behavior |
| --- | --- |
| `onRequest(context)` | `method`, `path`, `headers`, `upstream`, complete `body` Buffer. Runs for HTTP requests; enables request buffering. |
| `onResponse(context)` | `request`, `statusCode`, `headers`. Runs before response headers are sent. |
| `onResponseBody(context)` | Same response context plus complete `body` Buffer. Buffers non-SSE responses only; takes precedence over the chunk hook. Skipped for HEAD, 204 and 304. |
| `onResponseChunk(context)` | Same response context plus raw `body` chunk. Processes streaming responses without accumulating the whole body. |
| `onWebSocketMessage(context)` | `request` handshake metadata, `direction` (`request` or `response`), complete `body` Buffer and `isBinary`. Preserves message order, including async hooks. |

HTTP chunks can split JSON, SSE events and UTF-8 characters. Use incremental
decoding/parsing for streams; the whole-body response hook deliberately bypasses
SSE. Bodies remain in their original encoding, so decompress explicitly before
editing compressed data and update `content-encoding` and any integrity headers
if you change the representation. The proxy recalculates buffered body lengths
and removes `content-length` when transforming streamed responses.

`--max-body-bytes 67108864` controls buffered HTTP bodies, individual WebSocket
messages and each direction's pending WebSocket queue (64 MiB default).
Without body hooks, HTTP streams are not buffered or size-limited by the proxy.
Interceptor/upstream errors return HTTP 502 (oversized requests: 413), or close
the connection if headers have already been sent; failed WebSockets are closed.
Requests are never retried automatically.

## 🤖 Programmatic JSON API

For AI agents, scripts, and CI/CD pipelines, `status`, `start`/`up`, `restart`,
`update` and `stats proxy` support `--json`:

```bash
aih status --json
```

*Response:*
```json
[
  {
    "id": "pxpipe",
    "name": "pxpipe",
    "command": "npx pxpipe-proxy",
    "status": "running",
    "pid": 36212,
    "uptime": "1h 42m",
    "url": "http://localhost:47821",
    "description": "AI LLM / MCP reverse proxy bridge (pxpipe-proxy)",
    "logPath": "C:\\Users\\user\\.aih\\logs\\pxpipe.log",
    "logSize": 48392
  },
  {
    "id": "ocx",
    "name": "ocx",
    "command": "ocx start",
    "status": "running",
    "pid": 31540,
    "uptime": "54s",
    "url": "http://localhost:10100",
    "description": "OpenCode Interpreter daemon service (ocx start)",
    "logPath": "C:\\Users\\user\\.aih\\logs\\ocx.log",
    "logSize": 12480
  },
  {
    "id": "hindsight",
    "name": "hindsight",
    "runtime": "docker",
    "status": "running",
    "command": "docker container hindsight (ghcr.io/vectorize-io/hindsight:latest)",
    "uptime": "1h 32m",
    "url": "http://localhost:9999",
    "apiUrl": "http://127.0.0.1:8888",
    "containerName": "hindsight",
    "containerId": "0dac31334616",
    "description": "Long-term agent memory in Docker (vectorize-io/hindsight; API :8888, UI :9999)",
    "logPath": "C:\\Users\\user\\.aih\\logs\\hindsight.log",
    "logSize": 85190
  }
]
```

---

## 📁 Configuration & State

State and log files are stored in the user's home directory under `~/.aih`:
- **State File**: `~/.aih/state.json` (records active PIDs, start timestamps, URLs, status and the non-secret Hindsight settings).
- **Hindsight API key**: `~/.aih/hindsight.env` (`HINDSIGHT_API_LLM_API_KEY=...`, passed to Docker with `--env-file`).
- **Proxy Statistics**: `~/.aih/proxy-stats.json` (cumulative estimates and the last 20 measurements).
- **Log Directory**: `~/.aih/logs/<service>.log` (stdout and stderr captured with startup banners).

You can override the storage directory by setting the `AIH_HOME` environment variable:
```bash
export AIH_HOME=/custom/path/.aih
```

---

## 📚 Architecture & Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) - Deep dive into process tree management, auto-discovery engine, and TCP port mapping.
- [CONTRIBUTING.md](CONTRIBUTING.md) - Guidelines for development, local testing, and pull requests.
- [CHANGELOG.md](CHANGELOG.md) - Version release history and updates.

---

## 🛠️ Development & Testing

```bash
# Clone the repo
git clone https://github.com/drakonkat/ai-helper.git
cd ai-helper

# Install dependencies (Bun is also required for tests and compilation)
npm ci

# Run CLI directly
node bin/cli.js status
# or with bun
bun dev status

# Run test suite (existing CLI checks on Bun, proxy integration checks on Node)
npm test

# Optional: compile standalone binary (Windows/macOS/Linux)
bun run build
```

To test the checkout before publishing or installing it globally, use
`node bin/cli.js` in place of `aih`, or the freshly compiled binary:

```powershell
# Windows / PowerShell, from the repository directory
.\dist\aih.exe restart proxy http://127.0.0.1:10100/ --listen http://127.0.0.1:10102 --preset headroom-pxpipe --models "gpt-6-astra,google-antigravity/gemini-3.8*"
.\dist\aih.exe stats proxy
.\dist\aih.exe status -ui
```

Use `./dist/aih` on macOS/Linux. Running an existing global `aih` does not test
changes in this checkout. Close the compiled UI with `q` before rebuilding it
on Windows; after a rebuild, restart the proxy to load the updated worker.

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for more information.
