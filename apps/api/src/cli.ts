// Owner account management (no public sign-up; ADR-0005).
//   node dist/cli.js user:create <username>
//   node dist/cli.js user:password <username>
// The password is read from the terminal without echo, or from HYBRIDX_PASSWORD when not a TTY.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { connect } from '@hybridx/db';
import { createUser, setPassword } from './auth.ts';

async function readPassword(prompt: string): Promise<string> {
  if (!process.stdin.isTTY) {
    const fromEnv = process.env.HYBRIDX_PASSWORD;
    if (!fromEnv) throw new Error('Not a terminal: set HYBRIDX_PASSWORD');
    return fromEnv;
  }
  let muted = false;
  const out = new Writable({
    write(chunk, _enc, cb) {
      if (!muted) process.stdout.write(chunk);
      cb();
    },
  });
  const rl = createInterface({ input: process.stdin, output: out, terminal: true });
  process.stdout.write(prompt);
  muted = true;
  const answer = await new Promise<string>((resolve) => rl.question('', resolve));
  rl.close();
  process.stdout.write('\n');
  return answer;
}

const [cmd, username] = process.argv.slice(2);
if (!cmd || !username || !['user:create', 'user:password'].includes(cmd)) {
  console.error('usage: cli.js user:create|user:password <username>');
  process.exit(2);
}
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');

const password = await readPassword('Password (min 12 chars): ');
const confirm = process.stdin.isTTY ? await readPassword('Repeat: ') : password;
if (password !== confirm) {
  console.error('Passwords differ');
  process.exit(1);
}
const h = connect(url, 1);
try {
  if (cmd === 'user:create') await createUser(h.db, username, password);
  else await setPassword(h.db, username, password);
  console.log(
    cmd === 'user:create'
      ? `Created ${username}`
      : `Password changed for ${username}; all sessions signed out`,
  );
} finally {
  await h.close();
}
