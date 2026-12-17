"use strict";

const fs = require("fs");
const path = require("path");

function countFileLines(filePath) {
	const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
	return lines[lines.length - 1] === "" ? lines.length - 1 : lines.length;
}

function runDocsCheck(ROOT) {
	const errors = [];
	const limits = [
		{ rel: "AGENTS.md", max: 30 },
		{ rel: "doc/status.md", max: 20 },
	];
	for (const { rel, max } of limits) {
		const full = path.join(ROOT, rel);
		if (fs.existsSync(full)) {
			const count = countFileLines(full);
			if (count > max) {
				errors.push(`[docs] ${rel} has ${count} lines (max ${max})`);
			}
		}
	}
	if (errors.length > 0) {
		console.error("Docs check FAILED:");
		for (const e of errors) console.error("  - " + e);
		return false;
	}
	console.log("Docs check OK (AGENTS.md <= 30 lines, doc/status.md <= 20 lines).");
	return true;
}

module.exports = { countFileLines, runDocsCheck };
