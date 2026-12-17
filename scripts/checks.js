"use strict";

// Single Source of Truth (SSOT) for verification checks and their target file globs.
// - Pre-merge (local): only checks whose `targets` match changed files run (`./scripts/dev check --changed`).
// - Post-merge (`main` CI): all `auto: true` checks run as full regression (skipping only pure non-checked docs).
// - Manual/heavy checks (`auto: false`): never triggered automatically; invoke explicitly via `--only <id>`.

const CHECKS = [
	{
		id: "docs",
		auto: true,
		description: "Document invariants (AGENTS.md <= 30 lines, doc/status.md <= 20 lines)",
		targets: ["AGENTS.md", "CLAUDE.md", "GEMINI.md", "doc/status.md"],
	},
	{
		id: "hygiene",
		auto: true,
		description: "Language-agnostic static guard (no src/.tmp refs, no secrets, valid local Markdown links)",
		targets: ["src/**", "AGENTS.md", "README.md", "doc/**/*.md", ".agents/**/*.md", ".env*", "scripts/lib/hygiene-check.js"],
	},
	{
		id: "contracts",
		auto: true,
		description: "CLI, hook, symlink, hygiene, and target-registry contract tests",
		targets: [
			"scripts/dev",
			"scripts/checks.js",
			"scripts/lib/**",
			"scripts/hooks/**",
			".agents/hooks.json",
			".agents/commands/**",
			".claude/settings.json",
			".gemini/settings.json",
			"tests/contracts.js",
		],
	},
	// Extend with stack-specific checks when bootstrapping a new project:
	// {
	//   id: "lint",
	//   auto: true,
	//   description: "Static analysis & formatting",
	//   targets: ["src/**/*", "tests/**/*"],
	// },
	// {
	//   id: "unit",
	//   auto: true,
	//   description: "Unit & integration test suites",
	//   targets: ["src/**/*", "tests/**/*"],
	// },
];

function normalizePath(p) {
	return String(p || "")
		.replace(/\\/g, "/")
		.replace(/^\.\//, "");
}

function globToRegExp(glob) {
	const g = normalizePath(glob);
	let re = "^";
	let i = 0;
	while (i < g.length) {
		const ch = g[i];
		if (ch === "*") {
			if (g[i + 1] === "*") {
				if (g[i + 2] === "/") {
					re += "(?:.*/)?";
					i += 3;
				} else {
					re += ".*";
					i += 2;
				}
			} else {
				re += "[^/]*";
				i += 1;
			}
		} else if (ch === "?") {
			re += "[^/]";
			i += 1;
		} else if ("\\^$.|+()[]{}".includes(ch)) {
			re += "\\" + ch;
			i += 1;
		} else {
			re += ch;
			i += 1;
		}
	}
	re += "$";
	return new RegExp(re);
}

const COMPILED_CHECKS = CHECKS.map((c) => ({
	...c,
	regexes: c.targets.map(globToRegExp),
}));

function matchGlob(filePath, pattern) {
	return globToRegExp(pattern).test(normalizePath(filePath));
}

function getCheckById(id) {
	return COMPILED_CHECKS.find((c) => c.id === id) || null;
}

function getRegressionCheckIds() {
	return COMPILED_CHECKS.filter((c) => c.auto).map((c) => c.id);
}

function selectChecksForFiles(files) {
	const normalized = (files || []).map(normalizePath).filter(Boolean);
	const ids = [];
	const matches = {};

	for (const check of COMPILED_CHECKS) {
		if (!check.auto) continue;
		const hit = normalized.filter((f) => check.regexes.some((rx) => rx.test(f)));
		if (hit.length > 0) {
			ids.push(check.id);
			matches[check.id] = hit;
		}
	}

	return { ids, matches };
}

module.exports = {
	CHECKS,
	matchGlob,
	getCheckById,
	getRegressionCheckIds,
	selectChecksForFiles,
};
