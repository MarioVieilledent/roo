import { existsSync } from 'node:fs';
import path from 'node:path';

// Load the repo-root .env (git-ignored) before anything reads process.env.
// Variables already set in the shell win over the file.
const file = path.resolve(import.meta.dirname, '../../.env');
if (existsSync(file)) process.loadEnvFile(file);
