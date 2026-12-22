import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// A published bundle is tied to its inputs as well as the bytes that passed QA.
export function sourceFingerprint(root) {
  const h = createHash('sha256');
  function visit(name) {
    const abs = path.join(root, name);
    const meta = fs.lstatSync(abs);
    if (meta.isDirectory()) {
      for (const part of fs.readdirSync(abs).sort())
        if (!['.DS_Store', 'Thumbs.db'].includes(part)) visit(path.join(name, part));
    } else {
      if (!meta.isFile()) throw Error('Build inputs must be ordinary files. Check ' + name);
      h.update(name.split(path.sep).join('/') + '\0' + meta.size + '\0').update(fs.readFileSync(abs));
    }
  }
  for (const item of [
    'app',
    'lib',
    'components',
    'content',
    'public',
    'next.config.mjs',
    'package.json',
    'package-lock.json',
    'qa/bookmarks.json',
  ])
    visit(item);
  return h.digest('hex');
}
