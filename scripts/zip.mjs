// Packs the extension folder. Files are stored without compression and without
// dates, so the same code gives the same file on any computer: anyone can build
// it and compare with the one attached to a release.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = join(root, 'extension');

function walk(folder = '', found = []) {
  for (const name of readdirSync(join(source, folder)).sort()) {
    const path = folder ? `${folder}/${name}` : name;
    if (statSync(join(source, path)).isDirectory()) walk(path, found);
    else if (!name.startsWith('.')) found.push(path);
  }
  return found;
}

/** The parts of a header shared by the file entry and by the final index. */
function facts(name, data) {
  const block = Buffer.alloc(26);
  block.writeUInt16LE(10, 0); // version needed
  block.writeUInt16LE(0x0800, 2); // names in UTF-8
  block.writeUInt16LE(0, 4); // stored as it is
  block.writeUInt16LE(0, 6); // time: always midnight...
  block.writeUInt16LE(0x0021, 8); // ...of January 1st, 1980
  block.writeUInt32LE(crc32(data), 10);
  block.writeUInt32LE(data.length, 14);
  block.writeUInt32LE(data.length, 18);
  block.writeUInt16LE(name.length, 22);
  return block;
}

const signature = (value) => {
  const block = Buffer.alloc(4);
  block.writeUInt32LE(value);
  return block;
};

const entries = [];
const index = [];
let offset = 0;
for (const path of walk()) {
  const name = Buffer.from(path);
  const data = readFileSync(join(source, path));
  const common = facts(name, data);
  const entry = Buffer.concat([signature(0x04034b50), common, name, data]);
  const tail = Buffer.alloc(14); // no comment, first disk, no attributes...
  tail.writeUInt32LE(offset, 10); // ...and where the entry starts
  index.push(Buffer.concat([signature(0x02014b50), Buffer.from([10, 0]), common, tail, name]));
  entries.push(entry);
  offset += entry.length;
}
const directory = Buffer.concat(index);
const end = Buffer.alloc(18);
end.writeUInt16LE(entries.length, 4);
end.writeUInt16LE(entries.length, 6);
end.writeUInt32LE(directory.length, 8);
end.writeUInt32LE(offset, 12);

const { version } = JSON.parse(readFileSync(join(source, 'manifest.json'), 'utf8'));
const file = Buffer.concat([...entries, directory, signature(0x06054b50), end]);
const target = join(root, 'dist', `muse-pro-${version}.zip`);
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(target, file);
console.log(`${target.slice(root.length)}  ${entries.length} files, ${Math.round(file.length / 1024)} KB`);
console.log(`sha256 ${createHash('sha256').update(file).digest('hex')}`);
