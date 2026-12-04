import { closeSync, constants, copyFileSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { compareVersions } from "./utils/versions.js";
import { dockerError, dockerLogged, inspectContainer, localLlmUrls } from "./hindsight.js";

const volumeDir = "/home/hindsight/.pg0";
const imagePattern = /^(ghcr\.io\/vectorize-io\/hindsight|images\.hindsight\.ai\/hindsight):(\d+\.\d+\.\d+)$/;
const namePattern = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const port = (bridge, target) => {
  const values = (bridge.ports || []).filter(p => Number(p.target) === target);
  if (!values.length || values.some(p => p.host_ip !== "127.0.0.1" || p.protocol !== "tcp"
    || !/^[1-9]\d{0,4}$/.test(String(p.published)) || Number(p.published) > 65535)) {
    throw new Error(`The Hindsight bridge must publish TCP port ${target} on IPv4 loopback only.`);
  }
  return Number((values.find(p => Number(p.published) === target) || values[0]).published);
};

/** Validate the isolated two-service layout before registering, starting or updating it. */
export function parseHindsightCompose(file, model, llm) {
  const services = Object.entries(model.services || {});
  const entry = services.find(([, service]) => service.volumes?.some(v => v.target === volumeDir));
  if (services.length !== 2 || !entry) throw new Error("Expected Hindsight and one bridge service.");
  const [service, api] = entry;
  const [bridgeService, bridge] = services.find(([id]) => id !== service);
  if (![model.name, service, api.container_name, bridgeService, bridge.container_name].every(value => namePattern.test(value || ""))) {
    throw new Error("Compose needs explicit project and container names.");
  }
  const image = imagePattern.exec(api.image || "");
  if (!image) throw new Error("Pin Hindsight to an official image with an explicit x.y.z tag.");
  const mount = api.volumes.find(v => v.target === volumeDir);
  const volume = model.volumes?.[mount.source];
  if (mount.type !== "volume" || mount.read_only || api.volumes.length !== 1 || !volume?.external || !namePattern.test(volume.name || "")) {
    throw new Error("Use one external named PostgreSQL volume mounted read-write on " + volumeDir + ".");
  }
  const isolated = Object.keys(api.networks || {});
  const bridgeNetworks = Object.keys(bridge.networks || {});
  const shared = bridgeNetworks.find(n => n !== isolated[0]);
  if (api.network_mode || bridge.network_mode || api.ports?.length || isolated.length !== 1
    || !model.networks?.[isolated[0]]?.internal || bridgeNetworks.length !== 2 || !bridgeNetworks.includes(isolated[0])
    || !model.networks?.[shared]?.external || model.networks[shared].name !== "aih-hindsight") {
    throw new Error("Keep Hindsight on one internal network and publish ports through its dedicated bridge.");
  }
  if ((bridge.ports || []).some(p => ![8888, 9999].includes(Number(p.target)))) {
    throw new Error("The bridge may publish only the Hindsight API and dashboard.");
  }
  const env = api.environment || {};
  if (!llm?.enabled || llm.parallel !== 1 || llm.maxConcurrent !== 1
    || env.HINDSIGHT_API_LLM_PROVIDER !== "openai" || env.HINDSIGHT_API_LLM_MODEL !== llm.alias
    || env.HINDSIGHT_API_LLM_BASE_URL !== `http://${bridge.container_name}:8080/v1`
    || env.HINDSIGHT_API_LLM_MAX_CONCURRENT !== "1" || env.HINDSIGHT_API_WORKER_MAX_SLOTS !== "1"
    || env.HF_HUB_OFFLINE !== "1" || env.TRANSFORMERS_OFFLINE !== "1"
    || Object.keys(env).some(k => /(?:_LLM_\d+_|_LLM_STRATEGY$|_(?:RETAIN|REFLECT|CONSOLIDATION|MENTAL_MODEL_REFRESH)_LLM_(?:PROVIDER|MODEL|BASE_URL)$)/.test(k))) {
    throw new Error("Compose must use only aih's local LLM via the bridge, with one slot and offline mode.");
  }
  const context = Number(env.HINDSIGHT_API_REFLECT_MAX_CONTEXT_TOKENS);
  const completion = Number(env.HINDSIGHT_API_REFLECT_MAX_COMPLETION_TOKENS);
  if (llm.ctxSize && ((context > 0 && context >= llm.ctxSize)
    || (completion > 0 && context + completion > llm.ctxSize))) {
    throw new Error("The Compose Reflect token budget exceeds the local LLM context window.");
  }
  return { file, project: model.name, service, bridgeService, containerName: api.container_name,
    bridgeName: bridge.container_name, volume: volume.name, image: api.image, repository: image[1], version: image[2],
    apiPort: port(bridge, 8888), uiPort: port(bridge, 9999),
    appCpus: Number(api.cpus) || 0, bridgeCpus: Number(bridge.cpus) || 0,
    reflectContext: env.HINDSIGHT_API_REFLECT_MAX_CONTEXT_TOKENS,
    reflectCompletion: env.HINDSIGHT_API_REFLECT_MAX_COMPLETION_TOKENS };
}

export const composeArgs = (file, args) => ["compose", "--project-directory", dirname(file), "-f", file, ...args];

export async function inspectHindsightCompose(manager, file, llm) {
  if (typeof file !== "string" || !isAbsolute(file)) throw new Error("Use an absolute path to the Hindsight Compose YAML.");
  file = resolve(file);
  const result = await manager.runDocker("docker", composeArgs(file, ["config", "--format", "json"]), 30000);
  if (result.exitCode !== 0) throw new Error("Compose validation failed: " + dockerError(result));
  return parseHindsightCompose(file, JSON.parse(result.stdout), llm);
}

export async function composeState(manager, target) {
  const main = await inspectContainer(target.containerName, manager.runDocker);
  const bridge = await inspectContainer(target.bridgeName, manager.runDocker);
  for (const [c, service] of [[main, target.service], [bridge, target.bridgeService]]) {
    if (c && (c.composeProject !== target.project || c.composeService !== service)) {
      throw new Error("A container name is owned by a different Compose project or service.");
    }
  }
  return { main, bridge, running: Boolean(main?.running && bridge?.running) };
}

function composeRun(manager, target, args, timeout = 120000) {
  return dockerLogged("hindsight", composeArgs(target.file, args), manager.runDocker, timeout);
}
async function checked(result, operation) {
  if (result.exitCode !== 0) throw new Error(operation + ": " + dockerError(result));
  return result;
}

const modelProbe = "import json,sys,urllib.request; " +
  "data=json.load(urllib.request.urlopen(sys.argv[1]+'/models',timeout=6)); " +
  "assert {item['id'] for item in data['data']} == {sys.argv[2]}, 'Unexpected LLM models'";
async function probePaths(manager, target, llm) {
  const verification = await manager.runDocker("docker", ["exec", target.containerName, "python3", "-c", modelProbe,
    `http://${target.bridgeName}:8080/v1`, llm.alias], 12000);
  if (verification.exitCode !== 0) throw new Error("Hindsight cannot reach the expected local LLM through its bridge.");
  const health = await manager.probeHealth(`http://127.0.0.1:${target.apiPort}`);
  if (health.state !== "healthy") throw new Error("Hindsight API is not healthy through its bridge.");
  return health;
}

async function ensureLlm(manager, config) {
  const result = await manager.startLocalLlm(config);
  if (!result.success) throw new Error(result.message || "Local LLM is not healthy.");
  const { containerName } = config.localLlm;
  const { api } = localLlmUrls(config.localLlm);
  if (result.health?.state !== "healthy" && result.alreadyRunning) {
    result.health = await manager.waitForContainerHealth(containerName, () => manager.probeLlmHealth(api), manager.localLlmStartTimeoutMs);
  }
  if (result.health?.state !== "healthy") throw new Error("Local LLM did not become healthy.");
  const checked = await manager.probeHindsightComposeLlm(localLlmUrls(config.localLlm).api, config.localLlm);
  if (!checked) throw new Error("The shared LLM does not match the configured slot, context or LoRA; run 'aih restart hindsight-llm'.");
  if (config.localLlm.cpus !== undefined) {
    const runtime = await inspectContainer(containerName, manager.runDocker);
    if (runtime?.cpus !== config.localLlm.cpus) {
      throw new Error("The shared LLM CPU quota does not match its saved settings; run 'aih restart hindsight-llm'.");
    }
  }
  return result;
}

export async function probeComposeLlm(url, config) {
  try {
    const read = async path => {
      const result = await fetch(url + path, { signal: AbortSignal.timeout(6000) });
      if (!result.ok) throw new Error("Local backend unavailable.");
      return result.json();
    };
    const props = await read("/props");
    if (props.total_slots !== 1 || (config.ctxSize && props.default_generation_settings?.n_ctx !== config.ctxSize)) return false;
    return !config.lora || (await read("/lora-adapters")).some(adapter =>
      adapter.path === "/models/" + config.lora && adapter.scale > 0);
  } catch { return false; }
}

async function ensureVolumeOwner(manager, target) {
  const result = await checked(await manager.runDocker("docker",
    ["ps", "--filter", `volume=${target.volume}`, "--format", "{{.Names}}"], 15000), "Volume ownership check");
  const consumers = result.stdout.trim().split(/\s+/).filter(Boolean);
  if (consumers.some(n => n !== target.containerName)) throw new Error("Another running container uses the Hindsight volume.");
}

export async function startComposeHindsight(manager, target, config) {
  await ensureVolumeOwner(manager, target);
  const state = await composeState(manager, target);
  const localLlm = await ensureLlm(manager, config);
  let health;
  if (state.running && state.main.mounts.some(m => m.destination === volumeDir && m.name === target.volume)
    && state.main.image === target.image && state.main.cpus === target.appCpus && state.bridge.cpus === target.bridgeCpus
    && (!target.reflectContext || state.main.env.includes("HINDSIGHT_API_REFLECT_MAX_CONTEXT_TOKENS=" + target.reflectContext))
    && (!target.reflectCompletion || state.main.env.includes("HINDSIGHT_API_REFLECT_MAX_COMPLETION_TOKENS=" + target.reflectCompletion))) {
    try { health = await probePaths(manager, target, config.localLlm); } catch { /* Reconcile below. */ }
    if (health) return { success: true, alreadyRunning: true, containerId: state.main.id, health, localLlm,
      message: "Hindsight Compose already healthy; no containers recreated." };
  }
  await checked(await composeRun(manager, target, ["up", "-d", "--wait", "--wait-timeout", "200", "--pull", "never"], 230000), "Compose up");
  health = await probePaths(manager, target, config.localLlm);
  return { success: true, health, localLlm, message: "Hindsight Compose is healthy." };
}

export async function stopComposeHindsight(manager, target) {
  await composeState(manager, target);
  await checked(await composeRun(manager, target, ["stop", "--timeout", "75"]), "Compose stop");
  return { success: true, message: "Hindsight Compose stopped; data and shared LLM kept." };
}

export async function withComposeLock(file, task) {
  const lock = file + ".aih.lock";
  let fd;
  try { fd = openSync(lock, "wx"); }
  catch (error) {
    if (error.code !== "EEXIST") throw error;
    throw new Error(`Hindsight Compose is busy (${lock}); if the previous aih command crashed, check Docker before clearing the lock.`);
  }
  try { return await task(); }
  finally { closeSync(fd); unlinkSync(lock); }
}

function patchLiteral(yaml, field, oldValue, newValue) {
  const lines = yaml.match(/[^\n]*\n|[^\n]+$/g) || [];
  const matching = [];
  for (let i = 0; i < lines.length; i++) {
    const match = new RegExp(`^(\\s*${field}:\\s*)(["']?)([^"'\\s#]+)\\2([ \\t]*(?:#[^\\r\\n]*)?)(\\r?\\n)?$`).exec(lines[i]);
    if (match?.[3] === oldValue) matching.push([i, match]);
  }
  if (matching.length !== 1) throw new Error(`Cannot update Compose safely: expected one literal ${field}: ${oldValue}.`);
  const [i, match] = matching[0];
  lines[i] = match[1] + match[2] + newValue + match[2] + match[4] + (match[5] || "");
  return lines.join("");
}

function replaceFile(file, content) {
  const temp = `${file}.aih-${process.pid}.tmp`;
  writeFileSync(temp, content, { flag: "wx" });
  try { renameSync(temp, file); }
  catch (error) { unlinkSync(temp); throw error; }
}

const snapshotCommand = [
  'data=/source/instances/hindsight/data; test -s "$data/PG_VERSION"; test ! -e "$data/postmaster.pid"',
  'major=$(cat "$data/PG_VERSION"); control=; for item in /source/installation/"$major".*/bin/pg_controldata; do if test -x "$item"; then control=$item; fi; done',
  'test -n "$control"; LC_ALL=C "$control" "$data" | grep -Eq "^Database cluster state: +shut down$"',
  'test -z "$(ls -A /target)"; cp -a /source/. /target/; diff -qr /source /target',
].join("; ");
export async function updateComposeHindsight(manager, current, config, getVersions) {
  const nextVersion = (await getVersions([{ id: "hindsight" }])).hindsight?.latestVersion;
  if (!/^\d+\.\d+\.\d+$/.test(nextVersion || "") || compareVersions(current.version, nextVersion) === null) {
    throw new Error("Cannot determine a stable Hindsight release; no changes made.");
  }
  if (compareVersions(current.version, nextVersion) >= 0) {
    return { success: true, updated: false, alreadyUpToDate: true, message: `Hindsight Compose already uses ${current.image}.` };
  }

  const state = await composeState(manager, current);
  if (!state.running || !state.main.imageId || state.main.image !== current.image ||
    !state.main.mounts.some(m => m.name === current.volume && m.destination === volumeDir)) {
    throw new Error("Start the registered Hindsight Compose stack before updating.");
  }
  await ensureVolumeOwner(manager, current);
  const original = readFileSync(current.file, "utf8");
  const image = current.repository + ":" + nextVersion;
  const suffix = Date.now().toString(36);
  const volume = `${current.volume.replace(/-aih-[a-z0-9]+$/, "")}-aih-${suffix}`;
  const yaml = patchLiteral(patchLiteral(original, "image", current.image, image), "name", current.volume, volume);

  await checked(await dockerLogged("hindsight", ["pull", image], manager.runDocker, 30 * 60000), "Image pull");
  if (readFileSync(current.file, "utf8") !== original) throw new Error("Compose file changed during the pull; no changes made.");
  const oldFile = `${current.file}.before-${suffix}`;
  copyFileSync(current.file, oldFile, constants.COPYFILE_EXCL);
  let switched = false;
  try {
    await stopComposeHindsight(manager, current);
    const stopped = await composeState(manager, current);
    if (!stopped.main || stopped.main.running || stopped.main.exitCode !== 0) throw new Error("Hindsight did not shut down cleanly.");
    const open = await checked(await manager.runDocker("docker",
      ["ps", "--filter", `volume=${current.volume}`, "--format", "{{.Names}}"], 15000), "Snapshot safety check");
    if (open.stdout.trim()) throw new Error("Snapshot source still has a running Docker consumer.");
    await checked(await manager.runDocker("docker", ["volume", "create", volume], 30000), "Clone volume creation");
    await checked(await dockerLogged("hindsight", ["run", "--rm", "--pull", "never", "--network", "none", "--user", "0:0",
      "--mount", `type=volume,source=${current.volume},target=/source,readonly`,
      "--mount", `type=volume,source=${volume},target=/target,volume-nocopy`, "--entrypoint", "/bin/sh",
      state.main.imageId, "-ec", snapshotCommand], manager.runDocker, 30 * 60000), "Offline database copy");
    if (readFileSync(current.file, "utf8") !== original) throw new Error("Compose file changed during the snapshot.");
    replaceFile(current.file, yaml);
    switched = true;
    const target = await inspectHindsightCompose(manager, current.file, config.localLlm);
    const started = await startComposeHindsight(manager, target, config);
    return { ...started, updated: true, version: nextVersion, previousVersion: current.version, backup: oldFile,
      backupVolume: current.volume, message: `Hindsight updated to ${nextVersion}; pre-update volume kept: ${current.volume}.` };
  } catch (error) {
    try {
      if (switched) {
        const liveYaml = readFileSync(current.file, "utf8");
        if (liveYaml !== yaml) throw new Error("Compose file was edited; rollback requires review.");
        await stopComposeHindsight(manager, current);
        replaceFile(current.file, original);
      } else if (readFileSync(current.file, "utf8") !== original) throw new Error("Compose file was edited; rollback requires review.");
      await startComposeHindsight(manager, current, config);
    } catch (rollback) {
      throw new Error(`${error.message} Rollback did not complete: ${rollback.message}. Preserved: ${oldFile}, ${current.volume}.`);
    }
    throw new Error(`${error.message} Previous stack restored on ${current.volume}.`);
  }
}
