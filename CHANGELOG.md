# 📋 Changelog

All notable changes to **`ai-helper` (`aih`)** are documented in this file.

---

## [1.2.22] - 2026-12-04

### Added
- Register an existing isolated Hindsight stack with `aih config hindsight-compose="ABSOLUTE_PATH"`. Start, stop, status and logs now support the Compose project without adopting or dismantling it. The shared local LLM is started first and kept running when only Hindsight stops.
- `aih update hindsight` can upgrade a registered Compose stack on a verified copy of its PostgreSQL volume, keeping the previous Compose configuration and volume for rollback.
- Set an optional CPU quota for the aih-managed local LLM. The quota persists when aih recreates its container; Compose continues to own the API and bridge quotas.

### Fixed
- Check that the configured Hindsight Reflect budget fits the local LLM context and verify the backend's slot, context and LoRA before starting the Compose stack.

## [1.2.21] - 2026-11-23

### Added
- **Local LLM for Hindsight** (`hindsight-llm`): an optional llama.cpp server container managed by aih, configured in setup (step *Hindsight local LLM*): image, models folder, model, LoRA adapter, alias, GPUs, context, parallel slots, extra arguments, and the Hindsight operations sent to it (reflect, retain, consolidation, mental model refresh). Both containers share the `aih-hindsight` network. `start hindsight` starts the LLM first and waits for its `/health` and, for a new container, a test completion; `stop hindsight` stops it after Hindsight. It has its own dashboard row with llama.cpp health and build.
- Adopting Hindsight also imports the local LLM container its operations call, so a docker compose stack becomes `hindsight` + `hindsight-llm` in one step. Adoption now archives the data volume first.

### Changed
- The llama.cpp build is pinned: `aih update hindsight-llm` pulls the same tag again and rolls back to the previous image if the new one fails; the tag is changed by hand in setup.
- `aih start hindsight` refuses to start while a container not created by aih runs on the same data volume; `u` offers to adopt it.

## [1.2.20] - 2026-11-13

### Changed
- **pxpipe overload no longer fails requests**: when the worker queue is full, a request waits more than 10 s, or the body exceeds 64 MiB, the proxy forwards it without pxpipe (stage reason `queue_full`, `queue_timeout`, `body_too_large`) instead of answering HTTP 503. pxpipe-only requests are checked before the JSON body is parsed.
- The worker queue is limited per worker (4 waiting requests) and by waiting time; the byte cap is now a memory guard of 4 × `--max-body-bytes` instead of a single request's size.
- Worker affinity follows the Codex thread instead of the session, so forked subagents no longer queue behind their parent and each other.
- A client disconnect no longer terminates the active pxpipe worker: its result is discarded and the warm worker is kept (replaced only if still busy after 120 s).
- Compressed requests that decompress beyond `--max-body-bytes` are forwarded unchanged instead of failing; unchanged bodies are no longer re-serialized before pxpipe.

## [1.2.19] - 2026-11-10

### Added
- **Adopt an existing Hindsight container**: `aih update hindsight --adopt`, or `u` twice in the live dashboard, imports the image, ports, data volume and environment of a container aih did not create (for example docker compose) into aih's settings and recreates it on the same volume. Without that explicit request such containers are still left untouched.
- `aih update hindsight` archives the data volume to `~/.aih/backups` (two most recent kept) before replacing the container; a failed archive leaves the old container running.

### Changed
- `aih update hindsight` moves a version tag of the official image (e.g. `:1.1.0`) to the latest GitHub release and saves it in the settings, instead of pulling the same tag again. `:latest` and custom images behave as before.
- Hindsight updates stop the container before removing it instead of `docker rm -f`.

## [1.2.18] - 2026-11-06

### Changed
- **Hindsight replaces agentmemory** as the managed memory service. It runs as a Docker container (`ghcr.io/vectorize-io/hindsight`, API `127.0.0.1:8888`, UI `localhost:9999`, data in the `hindsight-data` volume) and is part of the default `aih start` / `aih up` selection. Saved Startup selections and state entries naming `agentmemory` migrate automatically; aih no longer discovers, starts or stops agentmemory.

### Added
- Docker-aware lifecycle: container state instead of PIDs, `docker start`/`run`/`stop` without killing Docker Desktop's port owners, `aih logs hindsight` via `docker logs`, start reported successful only after `/health` returns HTTP 200.
- Existing containers with the configured name (e.g. docker compose) are reused untouched; containers created by aih are labelled and recreated when their settings change, keeping the data volume. `aih update hindsight` pulls the image and recreates only aih-managed containers.
- Setup (`c` in `aih status --ui`) continues with Hindsight settings when it is selected in Startup: container, image, ports, volume, LLM provider/model/base URL, API key (stored only in `~/.aih/hindsight.env`) and an extra env file. Check verifies Docker, key, image, ports, ownership and health.
- Live dashboard `HEALTH` and `LAST CHECK` columns for ocx (`/healthz`), headroom (`/health`), the built-in proxy, hindsight (`/health`) and standalone pxpipe (`/proxy-stats`), refreshed every 5 seconds and right after start/stop. Answers from a different service on the same port show as `unverified`.
- The built-in proxy answers `GET /__aih/health` itself (never forwarded, recorded or passed to interceptors); a verified proxy is shown as `verified` in the pipeline.
- The live dashboard (`aih status --ui`) is now entirely in English.

### Removed
- The URL/GitHub line under the live dashboard table; the `URL` and `REPO` columns and the `o`/`g` keys cover it.

---

## [1.2.17] - 2026-11-06

### Fixed
- Windows: updating Headroom from the TUI or `aih update headroom` no longer fails with "`uv` was not found on PATH". aih now also looks for tools installed with `pip install --user` (`%APPDATA%\Python\Python3XX\Scripts`, and `~/Library/Python/3.X/bin` on macOS), where it bootstraps uv.

---

## [1.2.16] - 2026-10-28

### Changed
- `aih update headroom` (and `aih headroom update`) now installs Headroom when it is missing, bootstrapping uv/Python via winget, Homebrew, apt-get or dnf as needed, instead of failing.

---

## [1.2.15] - 2026-10-26

### Added
- Multi-select Startup step in proxy setup to choose the services launched together by plain `aih start` / `aih up`, preserving explicit CLI targets and upstream-first ordering.
- `c` / setup proxy in `aih status --ui`: guided editing of all proxy options, conditional tool fields, local drafts, configuration diff, preflight, save-only and apply-now actions.
- Separate desired proxy settings from the running worker, preserve explicit empty resets and attempt recovery of the previous worker after failed setup application.
- CLI `--pxpipe-native-images allow|bypass` and explicit `--models "*"` selection.

### Changed
- Explicit model allowlists now gate the entire compression recipe, including RTK and Headroom, not only pxpipe. Excluded requests remain byte-identical and retain per-stage bypass telemetry.
- Benchmark JSON records include proxy/worker timings and live provider headers/first-output timings when available.

---

## [1.2.14] - 2026-09-30

### Fixed
- Bound Windows PowerShell/CIM discovery to 10 seconds so a cold or stalled provider cannot hang CLI status or port discovery. Discard failed scans while preserving live service PIDs already recorded in state.
- Treat subprocess termination without an exit code as failure and add a regression check for command deadlines. This fixes the Windows/Node 20 CI status test failure.

---

## [1.2.13] - 2026-09-30

### Fixed
- Keep media-bearing Responses tool rounds native during history planning instead of tokenizing or rendering their base64 payloads. Preserve atomic parallel rounds, call IDs, recency and barriers between text history segments.
- Filter JSON-serialized media at the root of diagnostic tool outputs and upgrade the existing 1.2.12 diagnostic patch during installation.

### Added
- Regression checks for old and recent media outputs, serialized images, audio, parallel rounds, text-history barriers and payload preservation in CPU workers.

---

## [1.2.12] - 2026-09-30

### Fixed
- Exclude opaque reasoning, compaction and media from pxpipe's diagnostic token counts, retaining forwarded payloads and reporting partial counts explicitly. Apply the version-checked correction on installation and standalone builds.
- Run pxpipe transformations and token estimates in up to two persistent CPU workers so heavy requests cannot block HTTP/SSE or excluded models. Bound waiting work, cancel disconnected requests, recover from worker crashes and close workers on shutdown.

### Added
- Show worker queue, processing, supported thread CPU and sampled event-loop delay separately in the request stream.
- Regression checks for opaque payload preservation, excluded-model responsiveness, bounded queues, cancellation, crash recovery and shutdown.

---

## [1.2.11] - 2026-09-30

### Changed
- Upgrade the embedded `pxpipe-proxy` dependency from 0.13.2 to 0.14.0 and synchronize npm and Bun lockfiles.

### Added
- Document offline CPU profiling, opaque-data tokenization costs, and isolated worker-thread experiments. These experiments do not change production proxy processing.

---

## [1.2.10] - 2026-09-29

### Added
- Show preset processing time, upstream response-header latency, total HTTP/SSE duration, upstream status and interrupted/failed responses in the live request stream. WebSocket events report preset time only.
- Regression coverage for streaming, concurrent requests, transport failures, cancellation and timing persistence without duplicate counters.

### Fixed
- Close parent log descriptors after spawning detached services and allow cold Windows process discovery to finish in CI.

---

## [1.2.9] - 2026-09-29

### Added
- Show the originating Codex session and Git project in the live request stream when request metadata is available; persist these identifiers in the proxy statistics snapshot.
- Include the Windows Astra launcher from main alongside the native proxy commands, and workstation restore scripts in the repository.

---

## [1.2.8] - 2026-09-24

### Added
- Persist the proxy model selection with `aih config pxpipe-models="model1,model2"`. Subsequent starts reuse it; explicit `--models` overrides the saved preference.

---

## [1.2.16] - 2026-10-28

### Added
- Explicit managed-service updates with `aih <service> update`, `aih update [services...]`, and the live dashboard's `u` shortcut. Includes clean JSON results, target validation, running-service restart/recovery, and version-cache invalidation; automatic checks remain read-only.
- GitHub `REPO` column in plain status and the live dashboard, `repositoryUrl` in JSON, and repository opening with `g` or `aih open <service> --repo`.
- Automatic Codex proxy URL configuration on managed proxy start/restart and ocx start/restart with an active proxy, including actual bound ports, ocx readiness checks, TOML-preserving edits, first-write backups, and `AIH_CODEX_AUTOCONFIG=0` opt-out.

---

## [1.1.1] - 2026-08-27

### Updates
- Added TUI updates and fixed the agentMemory dashboard flow.

---

## [1.1.0] - 2026-08-27

### 🚀 New Features
- **Headroom Service Integration**: Added full background service management, live status, logs, and dashboard launching for `headroom` (`headroom proxy` on port `8787` with dashboard at `http://localhost:8787/dashboard`).
- **Cross-Platform Auto-Discovery**: Automatic discovery of externally launched `headroom` proxy processes via OS process table queries and TCP port 8787 listeners.

---

## [1.0.4] - 2026-08-27

### 🐛 Bug Fixes
- **Self Process CLI Exclusion**: Exclude current CLI process (`process.pid`) and `aih` CLI command patterns from OS process auto-discovery, preventing false-positive "already running" statuses during `aih start <service>`.
- **Precise Process Matching**: Refine `pxpipe-proxy` matching patterns so general CLI arguments are not mistaken for the active service daemon.
- **Post-Start Verification**: Verify actual service liveness after the startup grace period in `startService`, reporting startup failures accurately instead of declaring dead processes as running.

---

## [1.0.2] - 2026-08-19

### 🐛 Bug Fixes
- **Auto-Discovery Fix**: Strictly exclude `agentmemory-mcp` / `@agentmemory/mcp` client shims from matching the `agentmemory` daemon server, ensuring the background web server (`http://localhost:3113`) is launched properly on `aih start`.

---

## [1.0.1] - 2026-08-19

### 🔧 Improvements & Fixes
- **Scoped Package Deployment**: Published under the `@drakonkat/ai-helper` npm scope for instant `npx` execution.
- **Enhanced Process Auto-Discovery**: Optimized WMI/CIM process query performance on Windows.
- **Documentation & CI**: Added complete GitHub community templates, architecture guides, and CI workflows.

---

## [1.0.0] - 2026-08-19

### 🚀 Initial Release
- **Managed Services**: Support for background lifecycle management of `pxpipe`, `ocx`, and `agentmemory`.
- **Auto-Discovery Engine**: Detects running service instances started from external terminal windows via OS process table queries.
- **TCP Port & Dashboard Mapping**: Dynamically detects listening web ports and exposes clickable dashboard URLs.
- **One-Click Browser Dashboard Launcher**: Added `aih open [service]` to launch active dashboards directly in the user's default browser.
- **Safe Process Tree Termination**: Tree-killing on Windows via `taskkill /pid <PID> /T /F` and process group termination on Unix.
- **Unified Live Log Streaming**: Real-time log capture and streaming with `aih logs <service> -f`.
- **Programmatic JSON API**: Added `--json` flag for IDE, agent, and pipeline integration.
- **Cross-Runtime & NPX Ready**: Universal Node.js (>=18) and Bun support.
