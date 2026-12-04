import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const docsDir = path.join(rootDir, 'docs');

function walkMarkdown(dir) {
	const results = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...walkMarkdown(fullPath));
		} else if (entry.name.endsWith('.md')) {
			results.push(fullPath);
		}
	}
	return results.sort();
}

function extractRelativeLinks(filePath, content) {
	const stripped = content
		.replace(/```[\s\S]*?```/g, '')
		.replace(/`[^`]+`/g, '');
	const links = [];
	const regex = /\[([^\]]+)\]\(([^)]+)\)/g;
	let match;
	while ((match = regex.exec(stripped)) !== null) {
		const rawTarget = match[2].trim();
		const target = rawTarget.split('#')[0].split('?')[0].trim();
		if (
			!target ||
			target.startsWith('http://') ||
			target.startsWith('https://') ||
			target.startsWith('mailto:') ||
			target.startsWith('javascript:')
		) {
			continue;
		}
		const resolved = path.resolve(path.dirname(filePath), target);
		links.push({ rawTarget, resolved });
	}
	return links;
}

const errors = [];
const docFiles = walkMarkdown(docsDir);
const checkFiles = [
	path.join(rootDir, 'README.md'),
	path.join(rootDir, 'AGENTS.md'),
	...docFiles,
].filter((f) => fs.existsSync(f));

// 1. Check H1 headings in docs/ and broken relative links everywhere.
for (const filePath of checkFiles) {
	const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
	const content = fs.readFileSync(filePath, 'utf8');

	if (filePath.startsWith(docsDir + path.sep)) {
		const hasH1 = content
			.split(/\r?\n/)
			.some((line) => /^#\s+\S/.test(line));
		if (!hasH1) {
			errors.push(`${rel}: missing top-level '# Title' H1 heading`);
		}
	}

	for (const { rawTarget, resolved } of extractRelativeLinks(
		filePath,
		content
	)) {
		if (!fs.existsSync(resolved)) {
			const missingRel = path
				.relative(rootDir, resolved)
				.replace(/\\/g, '/');
			errors.push(
				`${rel}: broken link '${rawTarget}' (missing: ${missingRel})`
			);
		}
	}
}

// 2. Check that every doc in docs/ is indexed in docs/README.md or docs/api/README.md.
const indexFiles = [
	path.join(docsDir, 'README.md'),
	path.join(docsDir, 'api', 'README.md'),
];
const indexedPaths = new Set(indexFiles.map((f) => path.resolve(f)));

for (const indexFile of indexFiles) {
	if (!fs.existsSync(indexFile)) {
		errors.push(
			`Missing index file: ${path.relative(rootDir, indexFile).replace(/\\/g, '/')}`
		);
		continue;
	}
	const content = fs.readFileSync(indexFile, 'utf8');
	for (const { resolved } of extractRelativeLinks(indexFile, content)) {
		indexedPaths.add(path.resolve(resolved));
	}
}

for (const docFile of docFiles) {
	if (!indexedPaths.has(path.resolve(docFile))) {
		const rel = path.relative(rootDir, docFile).replace(/\\/g, '/');
		errors.push(
			`${rel}: orphan document not linked from docs/README.md or docs/api/README.md`
		);
	}
}

if (errors.length > 0) {
	console.error(`Docs check failed (${errors.length} issue(s)):`);
	for (const err of errors) {
		console.error(`  - ${err}`);
	}
	process.exit(1);
}

console.log(
	`Docs check passed: ${checkFiles.length} markdown files, 0 broken links, 0 orphan docs.`
);
