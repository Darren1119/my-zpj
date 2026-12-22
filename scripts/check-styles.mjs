import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import valueParser from 'next/dist/compiled/postcss-value-parser/index.js';

const project = fileURLToPath(new URL('../', import.meta.url));
const app = path.join(project, 'app');
const styles = path.join(app, 'styles');
const errors = [];
const read = (file) => readFileSync(file, 'utf8');
const filesUnder = (directory) =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(file) : [file];
  });
const display = (file) => path.relative(project, file);
const cssFiles = filesUnder(app).filter((file) => file.endsWith('.css'));
const roots = new Map(cssFiles.map((file) => [file, postcss.parse(read(file), { from: file })]));
const incoming = new Set();
const importsByEntry = new Map();
const expectedEntries = {
  'layout.jsx': ['index.css'],
  'page.jsx': ['home.css', 'collections.css'],
  'archive/page.jsx': ['indexes.css'],
  'signal/page.jsx': ['indexes.css'],
  'human/page.jsx': ['human.css'],
  'work/[slug]/page.jsx': ['reading.css'],
  'writing/[slug]/page.jsx': ['reading.css'],
  'colophon/page.jsx': ['reading.css'],
  'work/island/page.jsx': ['reading.css', 'island.css'],
  'work/island/[mode]/page.jsx': ['reading.css', 'island.css'],
};

function resolveImport(file, specifier) {
  if (!specifier.startsWith('.') || !specifier.endsWith('.css')) {
    errors.push(`Non-local CSS import in ${display(file)}: ${specifier}`);
    return null;
  }
  const resolved = path.resolve(path.dirname(file), specifier);
  if (!roots.has(resolved)) errors.push(`Missing CSS import in ${display(file)}: ${specifier}`);
  else incoming.add(resolved);
  return resolved;
}

for (const file of filesUnder(app).filter((file) => /\.[jt]sx?$/.test(file))) {
  const imports = [...read(file).matchAll(/^\s*import\s+['"]([^'"]+\.css)['"]/gm)]
    .map((match) => resolveImport(file, match[1]))
    .filter(Boolean);
  if (imports.length)
    importsByEntry.set(
      path.relative(app, file),
      imports.map((file) => path.basename(file)),
    );
}
for (const [entry, expected] of Object.entries(expectedEntries)) {
  const actual = importsByEntry.get(entry) || [];
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    errors.push(`Unexpected CSS for ${entry}: ${actual.join(', ')}`);
}
for (const entry of importsByEntry.keys()) {
  if (!(entry in expectedEntries)) errors.push(`Unexpected route stylesheet import: ${entry}`);
}

const expectedShared = {
  'index.css': ['base.css', 'shell.css'],
  'reading.css': [
    'details.css',
    'articles.css',
    'detail-refinements.css',
    'article-refinements.css',
    'writing-links.css',
  ],
  'home.css': ['writing-links.css'],
};
for (const [file, root] of roots) {
  const imports = [];
  root.walkAtRules('import', (rule) => {
    const match = /^['"]([^'"]+)['"]$/.exec(rule.params.trim());
    if (!match) {
      errors.push(`Unsupported CSS import in ${display(file)}:${rule.source.start.line}`);
      return;
    }
    const resolved = resolveImport(file, match[1]);
    if (resolved) imports.push(path.basename(resolved));
  });
  const expected = expectedShared[path.basename(file)] || [];
  if (JSON.stringify(imports) !== JSON.stringify(expected))
    errors.push(`Unexpected import order in ${display(file)}: ${imports.join(', ')}`);
  if (!file.startsWith(styles + path.sep)) errors.push(`Stylesheet outside app/styles: ${display(file)}`);
}
for (const file of cssFiles)
  if (!incoming.has(file)) errors.push(`Unreferenced stylesheet: ${display(file)}`);

const definedVariables = new Set();
const referencedVariables = [];
const rootVariables = new Set();
const dynamicVariables = new Set();
const runtimeFiles = [path.join(project, 'components'), path.join(project, 'lib')]
  .flatMap(filesUnder)
  .filter((file) => /\.[jt]sx?$/.test(file) || file.endsWith('.mjs'));
for (const file of runtimeFiles) {
  for (const match of read(file).matchAll(
    /(?:setProperty\(\s*['"](--[\w-]+)['"]\s*,|['"](--[\w-]+)['"]\s*:)/g,
  )) {
    dynamicVariables.add(match[1] || match[2]);
  }
}

const selectorOwners = new Map();
const identicalRules = new Map();
// Reading refinements are intentionally a later import within their own domain.
// This preserves the original precedence relative to the illustrated articles.
const styleDomain = (file) => {
  const name = path.basename(file);
  if (name === 'detail-refinements.css') return 'details.css';
  if (name === 'article-refinements.css') return 'articles.css';
  return name;
};
for (const [file, root] of roots) {
  root.walkRules((rule) => {
    const context = [];
    for (let node = rule.parent; node && node.type !== 'root'; node = node.parent)
      context.unshift(`${node.name} ${node.params}`);
    const declarations = rule.nodes.filter((node) => node.type === 'decl');
    const fingerprint = JSON.stringify([
      context,
      rule.selector,
      declarations.map((decl) => [decl.prop, decl.value, Boolean(decl.important)]),
    ]);
    if (!identicalRules.has(fingerprint)) identicalRules.set(fingerprint, []);
    identicalRules.get(fingerprint).push({ file, line: rule.source.start.line });
    // Keyframe percentages are local to the name of their animation.
    for (const selector of rule.selectors) {
      const key = JSON.stringify([context, selector]);
      if (!selectorOwners.has(key)) selectorOwners.set(key, file);
      else if (styleDomain(selectorOwners.get(key)) !== styleDomain(file))
        errors.push(
          `Selector ${selector} is spread across ${display(selectorOwners.get(key))} and ${display(file)}`,
        );
    }
    if (rule.selector === ':root')
      for (const decl of declarations.filter((decl) => decl.prop.startsWith('--'))) {
        if (rootVariables.has(decl.prop)) errors.push(`Duplicate root token ${decl.prop}`);
        rootVariables.add(decl.prop);
      }
  });
  root.walkDecls((decl) => {
    if (decl.prop.startsWith('--')) definedVariables.add(decl.prop);
    valueParser(decl.value).walk((node) => {
      if (node.type !== 'function') return;
      if (node.value === 'var') {
        const name = node.nodes.find((child) => child.type === 'word')?.value;
        const fallback = node.nodes.some((child) => child.type === 'div' && child.value === ',');
        if (name && !fallback) referencedVariables.push({ name, file, line: decl.source.start.line });
      }
      if (node.value === 'url') {
        const url = node.nodes.find((child) => child.type === 'string' || child.type === 'word')?.value;
        if (url?.startsWith('/assets/') && !existsSync(path.join(project, 'public', url)))
          errors.push(`Missing CSS asset ${url}`);
        return false;
      }
    });
  });
}
for (const { name, file, line } of referencedVariables) {
  if (!definedVariables.has(name) && !dynamicVariables.has(name))
    errors.push(`Undefined ${name} in ${display(file)}:${line}`);
}

// These two repeated rules belong to intentional responsive/base-restyle overrides
// in the original CSS. Other identical rule copies indicate an accidental duplicate.
const permitted = new Set([
  JSON.stringify([['media (max-width: 760px)'], '.st-card.is-note', [['width', '84vw', false]]]),
  JSON.stringify([[], '.detail-toc a:hover', [['color', 'var(--ink)', false]]]),
]);
let existingDuplicates = 0;
for (const [fingerprint, locations] of identicalRules) {
  if (locations.length < 2) continue;
  if (
    locations.length === 2 &&
    permitted.has(fingerprint) &&
    styleDomain(locations[0].file) === styleDomain(locations[1].file)
  )
    existingDuplicates++;
  else
    errors.push(
      `Duplicate rule: ${locations.map(({ file, line }) => `${display(file)}:${line}`).join(', ')}`,
    );
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(
    `Checked ${cssFiles.length} stylesheets, ${selectorOwners.size} selector contexts, ${definedVariables.size} CSS tokens, ${existingDuplicates} deliberate override duplicates.`,
  );
}
