// Hash bytes or UTF-8 text without loading the transaction or filesystem layer.
import { createHash } from 'node:crypto';

export const contentDigest = bytes => createHash('sha256').update(bytes).digest('hex');
export const contentRevision = bytes => 'sha256:' + contentDigest(bytes);
