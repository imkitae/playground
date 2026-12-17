"use strict";

const fs = require("fs");
const path = require("path");

const SKIP_DIRS = new Set([".git", ".tmp", ".worktrees", "node_modules", "build", "dist"]);

const SECRET_PATTERNS = [
	{ name: "AWS Access Key", re: /\bAKIA[0-9A-Z]{16}\b/ },
	{ name: "GitHub Token", re: /\bgh[pousr]_[A-Za-z0-9]{36}\b/ },
	{ name: "Private Key Block", re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
	{ name: "OpenAI-style Secret Key", re: /\bsk-[A-Za-z0-9]{24,}\b/ },
];

function walkFiles(dir, out = []) {
	if (!fs.existsSync(dir)) return out;
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (SKIP_DIRS.has(entry.name)) continue;
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			walkFiles(full, out);
		} else if (entry.isFile()) {
			out.push(full);
		}
	}
	return out;
}

function findSecretMatches(content) {
	const hits = [];
	for (const { name, re } of SECRET_PATTERNS) {
		if (re.test(content)) hits.push(name);
	}
	return hits;
}

function stripFencedCodeBlocks(md) {
	return md.replace(/```[\s\S]*?```/g, "");
}

function extractRelativeMarkdownLinks(md) {
	const cleaned = stripFencedCodeBlocks(md);
	const links = [];
	const re = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
	let m;
	while ((m = re.exec(cleaned)) !== null) {
		const raw = m[1];
		if (/^(https?:|mailto:|file:|#)/i.test(raw)) continue;
		const target = raw.split("#")[0].split("?")[0];
		if (!target || target.includes("<") || target.includes(">")) continue;
		links.push(target);
	}
	return links;
}

function runHygieneCheck(ROOT) {
	const errors = [];

	// 1. Production src/ must not reference .tmp/
	const srcDir = path.join(ROOT, "src");
	if (fs.existsSync(srcDir)) {
		for (const full of walkFiles(srcDir)) {
			const rel = path.relative(ROOT, full).replace(/\\/g, "/");
			const content = fs.readFileSync(full, "utf8");
			if (/["'`]\.tmp\//.test(content)) {
				errors.push(`[hygiene] ${rel}: forbidden .tmp/ reference in src/`);
			}
		}
	}

	// 2. No committed .env files (except .env.example / .env.sample) or obvious hardcoded secrets
	for (const full of walkFiles(ROOT)) {
		const rel = path.relative(ROOT, full).replace(/\\/g, "/");
		const base = path.basename(full);
		if (/^\.env(\..+)?$/.test(base) && base !== ".env.example" && base !== ".env.sample") {
			errors.push(`[hygiene] ${rel}: secret env file should not exist in tracked tree`);
			continue;
		}
		if (rel === "scripts/lib/hygiene-check.js" || rel === "tests/contracts.js") continue;
		let content;
		try {
			content = fs.readFileSync(full, "utf8");
		} catch (_) {
			continue;
		}
		for (const hit of findSecretMatches(content)) {
			errors.push(`[hygiene] ${rel}: potential hardcoded secret (${hit})`);
		}
	}

	// 3. Broken local relative Markdown links in root docs, doc/, and .agents/
	const mdTargets = [
		path.join(ROOT, "AGENTS.md"),
		path.join(ROOT, "README.md"),
		...walkFiles(path.join(ROOT, "doc")).filter((f) => f.endsWith(".md") && !f.includes(`${path.sep}done${path.sep}`)),
		...walkFiles(path.join(ROOT, ".agents")).filter((f) => f.endsWith(".md")),
	].filter((f) => fs.existsSync(f));

	for (const full of mdTargets) {
		const rel = path.relative(ROOT, full).replace(/\\/g, "/");
		const dir = path.dirname(full);
		const content = fs.readFileSync(full, "utf8");
		for (const target of extractRelativeMarkdownLinks(content)) {
			const resolved = path.resolve(dir, target);
			if (!fs.existsSync(resolved)) {
				errors.push(`[hygiene] ${rel}: broken relative link (${target})`);
			}
		}
	}

	if (errors.length > 0) {
		console.error("Hygiene check FAILED:");
		for (const e of errors) console.error("  - " + e);
		return false;
	}
	console.log("Hygiene check OK (no src/.tmp refs, no secret leaks, all local Markdown links valid).");
	return true;
}

module.exports = {
	findSecretMatches,
	extractRelativeMarkdownLinks,
	runHygieneCheck,
};
