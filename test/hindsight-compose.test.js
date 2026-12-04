import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ServiceManager } from "../src/manager.js";
import { parseHindsightCompose } from "../src/hindsight-compose.js";
import { localLlmConfigHash, localLlmRunArgs, normalizeLocalLlmConfig } from "../src/hindsight.js";

test("the optional LLM CPU quota persists in Docker args and the container fingerprint", () => {
  const old = normalizeLocalLlmConfig();
  const constrained = normalizeLocalLlmConfig({ cpus: "2.0" });
  assert.equal(constrained.cpus, 2);
  const args = localLlmRunArgs(constrained, { configHash: "sample" });
  assert.deepEqual(args.slice(args.indexOf("--cpus"), args.indexOf("--cpus") + 2), ["--cpus", "2"]);
  assert.notEqual(localLlmConfigHash(old), localLlmConfigHash(constrained));
  assert.equal(localLlmConfigHash(old), localLlmConfigHash(normalizeLocalLlmConfig({ cpus: "0" })));
  assert.throws(() => normalizeLocalLlmConfig({ cpus: "2%" }), /CPU limit/);
});

const llm = { enabled: true, alias: "lfm3-hindsight-v11", parallel: 1, maxConcurrent: 1,
  modelsDir: "C:/models", model: "model.gguf", lora: "adapter.gguf" };
const config = { localLlm: llm };
function model(version = "1.3.0", volume = "memory-original") {
  return {
    name: "local-memory",
    services: {
      "local-api": {
        container_name: "local-api", image: "ghcr.io/vectorize-io/hindsight:" + version,
        volumes: [{ type: "volume", target: "/home/hindsight/.pg0", source: "db" }],
        networks: { isolated: {} },
        environment: {
          HF_HUB_OFFLINE: "1", TRANSFORMERS_OFFLINE: "1", HINDSIGHT_API_LLM_MAX_CONCURRENT: "1",
          HINDSIGHT_API_WORKER_MAX_SLOTS: "1", HINDSIGHT_API_LLM_PROVIDER: "openai",
          HINDSIGHT_API_LLM_BASE_URL: "http://local-bridge:8080/v1", HINDSIGHT_API_LLM_MODEL: llm.alias,
        },
      },
      "local-bridge": {
        container_name: "local-bridge", networks: { isolated: {}, shared: {} },
        ports: [8888, 9999].map(n => ({ target: n, published: String(n), protocol: "tcp", host_ip: "127.0.0.1" })),
      },
    },
    volumes: { db: { external: true, name: volume } },
    networks: { isolated: { internal: true }, shared: { name: "aih-hindsight", external: true } },
  };
}

const ok = (stdout = "") => ({ exitCode: 0, stdout, stderr: "" });
const fail = stderr => ({ exitCode: 1, stdout: "", stderr });
const original = "services:\r\n  local-api:\r\n    image: 'ghcr.io/vectorize-io/hindsight:1.3.0' # pin\r\nvolumes:\r\n  db:\r\n    name: memory-original\r\n";
function setup(t, { failUpgrade = false, foreign = false } = {}) {
  const home = mkdtempSync(join(tmpdir(), "aih-compose-tests-"));
  const old = process.env.AIH_HOME;
  process.env.AIH_HOME = home;
  t.after(() => {
    if (old === undefined) delete process.env.AIH_HOME;
    else process.env.AIH_HOME = old;
    rmSync(home, { recursive: true, force: true });
  });
  const file = join(home, "compose.yaml");
  writeFileSync(file, original);
  const loaded = () => {
    const source = readFileSync(file, "utf8");
    return model(source.match(/hindsight:([\d.]+)/)[1], source.match(/name: (\S+)/)[1]);
  };
  const manager = new ServiceManager();
  manager.hindsightConfig = () => config;
  manager.saveState({ config: { startServices: ["proxy"] }, services: {} });
  manager.startLocalLlm = async () => ({ success: true, health: { state: "healthy" } });
  manager.probeHindsightComposeLlm = async () => true;
  manager.probeHealth = async () => ({ state: "healthy" });
  let active = true;
  let live = loaded();
  const calls = [];
  manager.runDocker = async (command, args) => {
    assert.equal(command, "docker");
    calls.push(args);
    switch (args[0]) {
      case "compose": {
        const verb = args[5];
        if (verb === "config") return ok(JSON.stringify(loaded()));
        if (verb === "stop") { active = false; return ok(); }
        if (verb === "up") {
          if (failUpgrade && loaded().services["local-api"].image.endsWith(":1.4.0")) return fail("migration failed");
          active = true; live = loaded(); return ok();
        }
        throw new Error("unexpected compose verb: " + verb);
      }
      case "container": {
        const service = args[2];
        const src = live.services[service];
        if (!src) return fail("No such container");
        return ok(JSON.stringify([{
          Id: "123456789012345", Image: "sha256:0123",
          State: { Running: active, Status: active ? "running" : "exited", ExitCode: 0 },
          Config: { Image: src.image, Labels: { "com.docker.compose.project": live.name, "com.docker.compose.service": service } },
          Mounts: service === "local-api" ? [{ Type: "volume", Destination: "/home/hindsight/.pg0", Name: live.volumes.db.name }] : [],
        }]));
      }
      case "ps": return ok(foreign ? "another-writer\n" : active && args.some(a => a === "volume=" + live.volumes.db.name) ? "local-api\n" : "");
      case "exec":
      case "pull":
      case "volume":
      case "run": return ok();
      default: throw new Error("unexpected docker command: " + args[0]);
    }
  };
  return { manager, file, calls, loaded };
}

test("Compose parser rejects egress and fallback settings", () => {
  for (const edit of [
    m => { m.networks.isolated.internal = false; },
    m => { m.services["local-bridge"].ports[0].host_ip = "0.0.0.0"; },
    m => { m.services["local-api"].environment.HINDSIGHT_API_LLM_1_PROVIDER = "openai"; },
  ]) {
    const m = model();
    edit(m);
    assert.throws(() => parseHindsightCompose("compose.yaml", m, llm));
  }
});

test("Compose parses its CPU quotas and checks the Reflect budget against the LLM context", () => {
  const spec = model();
  const app = spec.services["local-api"];
  app.cpus = 1;
  spec.services["local-bridge"].cpus = 0.2;
  app.environment.HINDSIGHT_API_REFLECT_MAX_CONTEXT_TOKENS = "20000";
  app.environment.HINDSIGHT_API_REFLECT_MAX_COMPLETION_TOKENS = "8192";
  const target = parseHindsightCompose("fake", spec, { ...llm, ctxSize: 32768 });
  assert.equal(target.appCpus, 1);
  assert.equal(target.bridgeCpus, 0.2);
  app.environment.HINDSIGHT_API_REFLECT_MAX_CONTEXT_TOKENS = "30000";
  assert.throws(() => parseHindsightCompose("fake", spec, { ...llm, ctxSize: 32768 }), /context window/);
});

test("registration, healthy no-op, stop and start preserve the Compose project", async t => {
  const { manager, file, calls } = setup(t);
  await manager.saveHindsightCompose(file);
  assert.deepEqual(manager.readState().config.startServices, ["hindsight", "proxy"]);
  let result = await manager.startDockerService("hindsight");
  assert.equal(result.alreadyRunning, true, result.message);
  assert.equal(calls.some(a => a.includes("up")), false);
  assert.equal((await manager.stopDockerService("hindsight")).success, true);
  assert.equal(calls.some(a => a[0] === "stop"), false);
  result = await manager.startDockerService("hindsight");
  assert.equal(result.success, true, result.message);
  assert.equal(calls.some(a => a[0] === "compose" && a.includes("--wait")), true);
});

test("update clones a stopped database and changes only the image and volume pins", async t => {
  const { manager, file, calls, loaded } = setup(t);
  await manager.saveHindsightCompose(file);
  const result = await manager.updateDockerService("hindsight", { getVersions: async () => ({ hindsight: { latestVersion: "1.4.0" } }) });
  assert.equal(result.success, true, result.message);
  assert.equal(result.backupVolume, "memory-original");
  assert.equal(readFileSync(result.backup, "utf8"), original);
  assert.equal(loaded().services["local-api"].image, "ghcr.io/vectorize-io/hindsight:1.4.0");
  assert.match(loaded().volumes.db.name, /^memory-original-aih-/);
  const snapshot = calls.find(a => a[0] === "run");
  assert.ok(snapshot.includes("none") && snapshot.includes("type=volume,source=memory-original,target=/source,readonly"));
  assert.ok(calls.findIndex(a => a[0] === "compose" && a.includes("stop")) < calls.indexOf(snapshot));
});

test("failed upgrade restores the original Compose file and data volume", async t => {
  const { manager, file, calls } = setup(t, { failUpgrade: true });
  await manager.saveHindsightCompose(file);
  const result = await manager.updateDockerService("hindsight", { getVersions: async () => ({ hindsight: { latestVersion: "1.4.0" } }) });
  assert.equal(result.success, false);
  assert.match(result.message, /Previous stack restored on memory-original/);
  assert.equal(readFileSync(file, "utf8"), original);
  assert.equal(calls.filter(a => a[0] === "compose" && a.includes("up")).length, 2);
});

test("foreign volume writer blocks startup without touching the project", async t => {
  const { manager, file, calls } = setup(t, { foreign: true });
  await manager.saveHindsightCompose(file);
  const result = await manager.startDockerService("hindsight");
  assert.equal(result.success, false);
  assert.match(result.message, /another running container/i);
  assert.equal(calls.some(a => a.includes("up")), false);
});
