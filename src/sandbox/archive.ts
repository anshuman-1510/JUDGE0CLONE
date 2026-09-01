import * as tar from 'tar-stream';
import * as fs from 'fs';
import * as path from 'path';
import { Readable } from 'stream';

/**
 * Extracts a tar archive (provided as a Buffer) into destDir, rejecting any
 * entry that would escape destDir via path traversal or an absolute path.
 */
export function extractArchiveSafely(archiveBuffer: Buffer, destDir: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const extract = tar.extract();

    extract.on('entry', (header, stream, next) => {
      const entryName = header.name;

      if (path.isAbsolute(entryName)) {
        stream.resume();
        return reject(new Error(`Rejected archive entry with absolute path: ${entryName}`));
      }

      const resolved = path.resolve(destDir, entryName);
      if (!resolved.startsWith(path.resolve(destDir) + path.sep) && resolved !== path.resolve(destDir)) {
        stream.resume();
        return reject(new Error(`Rejected archive entry with path traversal: ${entryName}`));
      }

      if (header.type === 'directory') {
        fs.mkdirSync(resolved, { recursive: true });
        stream.resume();
        return next();
      }

      fs.mkdirSync(path.dirname(resolved), { recursive: true });
      const out = fs.createWriteStream(resolved, { mode: 0o644 });
      stream.pipe(out);
      stream.on('end', () => next());
      stream.on('error', reject);
      return undefined;
    });

    extract.on('finish', () => resolve());
    extract.on('error', reject);

    Readable.from(archiveBuffer).pipe(extract);
  });
}
