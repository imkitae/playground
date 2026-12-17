#!/usr/bin/env node
"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const DEV_CLI = path.join(ROOT, "scripts", "dev");
const checks = require(path.join(ROOT, "scripts", "checks.js"));
const hygiene = require(path.join(ROOT, "scripts", "lib", "hygiene-check.js"));

function testTargetRegistryContracts() {
	// Pure untracked/meta files -> 0 checks
	assert.deepStrictEqual(checks.selectChecksForFiles([".gitignore", "LICENSE"]).ids, []);

	// Markdown docs -> hygiene (plus docs for AGENTS.md / doc/status.md)
	assert.deepStrictEqual(checks.selectChecksForFiles(["README.md", "doc/todo.md"]).ids, ["hygiene"]);
	assert.deepStrictEqual(checks.selectChecksForFiles(["AGENTS.md"]).ids, ["docs", "hygiene"]);
	assert.deepStrictEqual(checks.selectChecksForFiles(["CLAUDE.md"]).ids, ["docs"]);
	assert.deepStrictEqual(checks.selectChecksForFiles(["GEMINI.md"]).ids, ["docs"]);
	assert.deepStrictEqual(checks.selectChecksForFiles(["doc/status.md"]).ids, ["docs", "hygiene"]);

	// CLI, commands & hooks -> contracts
	assert.deepStrictEqual(checks.selectChecksForFiles(["scripts/hooks/session-start.js"]).ids, ["contracts"]);
	assert.deepStrictEqual(checks.selectChecksForFiles([".agents/hooks.json"]).ids, ["contracts"]);
	assert.deepStrictEqual(checks.selectChecksForFiles([".claude/settings.json"]).ids, ["contracts"]);
	assert.deepStrictEqual(checks.selectChecksForFiles([".gemini/settings.json"]).ids, ["contracts"]);
	assert.deepStrictEqual(checks.selectChecksForFiles(["scripts/dev"]).ids, ["contracts"]);

	// Unknown check id negative contract
	const badCheck = spawnSync(process.execPath, [DEV_CLI, "check", "--only", "nonexistent"], {
		cwd: ROOT,
		encoding: "utf8",
	});
	assert.notStrictEqual(badCheck.status, 0, "check --only nonexistent must fail");
	assert.ok(badCheck.stderr.includes("Unknown check id"), "expected unknown check id diagnostic");
}

function testHooksContracts() {
	// 1. .agents/hooks.json
	const hooksJsonPath = path.join(ROOT, ".agents", "hooks.json");
	const hooksCfg = JSON.parse(fs.readFileSync(hooksJsonPath, "utf8"));
	assert.ok(hooksCfg && typeof hooksCfg.hooks === "object", ".agents/hooks.json must define hooks object");
	for (const entries of Object.values(hooksCfg.hooks)) {
		for (const item of entries) {
			const m = String(item.command || "").match(/node\s+([^\s]+)/);
			if (m) {
				assert.ok(fs.existsSync(path.join(ROOT, m[1])), `Referenced hook script must exist: ${m[1]}`);
			}
		}
	}

	// 2. .claude/settings.json & .gemini/settings.json
	for (const rel of [".claude/settings.json", ".gemini/settings.json"]) {
		const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
		assert.ok(
			cfg && cfg.hooks && Array.isArray(cfg.hooks.SessionStart) && cfg.hooks.SessionStart.length > 0,
			`${rel} must configure hooks.SessionStart`
		);
		const nested = cfg.hooks.SessionStart[0].hooks;
		assert.ok(Array.isArray(nested) && nested.length > 0, `${rel} must define SessionStart hooks array`);
		const m = String(nested[0].command || "").match(/node\s+([^\s]+)/);
		assert.ok(m && fs.existsSync(path.join(ROOT, m[1])), `${rel} hook script must exist`);
	}

	// 3. session-start.js execution
	const res = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "session-start.js")], {
		cwd: ROOT,
		input: JSON.stringify({ cwd: ROOT }),
		encoding: "utf8",
	});
	assert.strictEqual(res.status, 0, "session-start.js must exit 0");
	assert.ok(res.stdout.includes("[SessionStart]"), "session-start.js must print [SessionStart]");
	assert.ok(res.stdout.includes("--- doc/status.md ---"), "session-start.js must include doc/status.md");
}

function testSymlinkAndCommandContracts() {
	const expectedLinks = [
		["CLAUDE.md", "AGENTS.md"],
		["GEMINI.md", "AGENTS.md"],
		[".github/copilot-instructions.md", "../AGENTS.md"],
		[".claude/rules", "../.agents/rules"],
		[".claude/skills", "../.agents/skills"],
		[".claude/commands", "../.agents/commands"],
		[".gemini/skills", "../.agents/skills"],
		[".gemini/commands", "../.agents/commands"],
	];

	for (const [relPath, expectedTarget] of expectedLinks) {
		const full = path.join(ROOT, relPath);
		const stat = fs.lstatSync(full);
		assert.ok(stat.isSymbolicLink(), `${relPath} must be a symlink`);
		assert.strictEqual(fs.readlinkSync(full), expectedTarget, `${relPath} must point to ${expectedTarget}`);
		assert.ok(fs.existsSync(full), `${relPath} symlink target must exist`);
	}

	// Shared bootstrap command exists for both Claude (.md) and Gemini (.toml)
	assert.ok(fs.existsSync(path.join(ROOT, ".agents", "commands", "bootstrap.md")), "bootstrap.md must exist");
	assert.ok(fs.existsSync(path.join(ROOT, ".agents", "commands", "bootstrap.toml")), "bootstrap.toml must exist");
}

function testHygieneUnitContracts() {
	assert.deepStrictEqual(hygiene.findSecretMatches("normal text"), []);
	assert.ok(hygiene.findSecretMatches("AKIA" + "0123456789ABCDEF").length > 0, "must detect AWS key pattern");
	assert.deepStrictEqual(
		hygiene.extractRelativeMarkdownLinks(
			"See [ok](doc/index.md), [web](https://example.com), [tpl](doc/<slug>.md)\n```\n[ignored](missing.md)\n```"
		),
		["doc/index.md"]
	);
}

function main() {
	testTargetRegistryContracts();
	testHooksContracts();
	testSymlinkAndCommandContracts();
	testHygieneUnitContracts();
	console.log("[contracts] OK (target registry, hooks, symlinks, commands, hygiene)");
}

try {
	main();
} catch (err) {
	console.error("[contracts] FAILED:", err.message);
	process.exit(1);
}
