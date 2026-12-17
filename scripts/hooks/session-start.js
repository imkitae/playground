#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

function readStdin() {
	try {
		return fs.readFileSync(0, "utf8");
	} catch (_) {
		return "";
	}
}

function safeExec(cmd, cwd) {
	try {
		return execSync(cmd, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
	} catch (_) {
		return "";
	}
}

function main() {
	let cwd = process.cwd();
	const raw = readStdin().trim();
	if (raw) {
		try {
			const payload = JSON.parse(raw);
			if (payload && payload.cwd) cwd = payload.cwd;
		} catch (_) {}
	}

	const branch = safeExec("git branch --show-current", cwd) || "detached";
	const gitDir = safeExec("git rev-parse --git-dir", cwd);
	const isWorktree = gitDir.includes("worktrees");
	const statusPath = path.join(cwd, "doc", "status.md");
	const statusBody = fs.existsSync(statusPath) ? fs.readFileSync(statusPath, "utf8").trim() : "(no doc/status.md)";

	const lines = [
		`[SessionStart] branch=${branch} worktree=${isWorktree ? "yes" : "no"} cwd=${cwd}`,
		"--- doc/status.md ---",
		statusBody,
	];
	process.stdout.write(lines.join("\n") + "\n");
}

main();
