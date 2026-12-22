import { lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ProvisionKeys } from './keys.js';
import type { ProcessResult, RunProcessOptions } from './process.js';

type Run = (command: string, args: readonly string[], options: RunProcessOptions) => Promise<ProcessResult>;

// PROGRAMDATA and PROGRAMFILES* are how rustc finds the MSVC linker on Windows; without them it runs the
// `link` on Git Bash's PATH (GNU coreutils) and every contract build fails.
const TOOL_ENV = new Set([
  ...'PATH PATHEXT SYSTEMROOT WINDIR COMSPEC HOME USERPROFILE APPDATA LOCALAPPDATA TEMP TMP TMPDIR'.split(' '),
  ...'PROGRAMDATA PROGRAMFILES PROGRAMFILES(X86) LANG LC_ALL CARGO_HOME RUSTUP_HOME XDG_CACHE_HOME'.split(' '),
]);
export function toolEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(env).filter(([name]) => TOOL_ENV.has(name.toUpperCase())));
}

function nested(base: string, value: string): boolean {
  const r = path.relative(base, value);
  return r !== '..' && !r.startsWith(`..${path.sep}`) && !path.isAbsolute(r);
}

// Resolve against the operator's checkout, never against process.cwd(). Reject links, including dangling ones.
export function checkedPath(root: string, input: string, kind: 'file' | 'dir'): string {
  const p = path.resolve(root, input);
  if (!input.trim() || input.includes('\0') || input.split(/[\\/]/).includes('..') ||
      !nested(root, p) || p === path.resolve(root)) throw new Error('invalid provision path: outside checkout or not a child');
  const segments = path.relative(root, p).split(path.sep);
  let here = path.resolve(root);
  for (const [i, name] of segments.entries()) {
    if (/^\.(?:git|hg|svn)(?:[. ]*)$/i.test(name)) throw new Error('invalid provision path: repository metadata');
    if (process.platform === 'win32' && (/[<>:"|?*\x00-\x1f~]/.test(name) || /[. ]$/.test(name) ||
        /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))) throw new Error('invalid provision path on Windows');
    here = path.join(here, name);
    const st = lstatSync(here, { throwIfNoEntry: false });
    if (st && (st.isSymbolicLink() || ((i < segments.length - 1 || kind === 'dir') ? !st.isDirectory() : (!st.isFile() || st.nlink > 1)))) {
      throw new Error('invalid provision path: symlink or unexpected file type');
    }
  }
  return p;
}

export function checkLayout(work: string, env: string, deployment: string): void {
  const outputs = [env, deployment, path.join(work, 'wizard-config.json'), path.join(work, 'wizard')];
  for (const [i, a] of outputs.entries()) {
    if ((i < 2 && nested(a, work)) || outputs.some((b, j) => j !== i && (nested(a, b) || nested(b, a)))) {
      throw new Error('invalid provision path: overlapping destinations');
    }
  }
}

// On Windows Node's mode bits cannot restrict access. Use trusted system binaries, plaintext-free argv and
// a numeric SID (works for localized installations); refuse to proceed if either ACL preflight step fails.
async function restrictHome(home: string, platform: NodeJS.Platform, env: NodeJS.ProcessEnv, run: Run): Promise<void> {
  if (platform !== 'win32') return; // mkdtemp creates mode 0700 on POSIX
  const win = Object.entries(env).find(([name]) => name.toUpperCase() === 'SYSTEMROOT')?.[1];
  if (!win || !path.win32.isAbsolute(win)) throw new Error('cannot secure Windows Stellar config: missing SystemRoot');
  const opts: RunProcessOptions = { cwd: home, env, shell: false, log: () => {} };
  const binary = (name: string): string => path.win32.join(win, 'System32', name);
  const who = await run(binary('whoami.exe'), ['/user', '/fo', 'csv', '/nh'], opts);
  const sid = /,"(S-1-(?:\d+-)*\d+)"\s*$/i.exec(who.stdout)?.[1];
  if (who.code !== 0 || !sid) throw new Error('cannot secure Windows Stellar config: account SID unavailable');
  const acl = await run(binary('icacls.exe'), [home, '/inheritancelevel:r', '/grant:r', `*${sid}:(OI)(CI)F`], opts);
  if (acl.code !== 0) throw new Error('cannot secure Windows Stellar config: private ACL required');
}

export const ADMIN_ALIAS = 'fire-drill-admin';
export const MANAGER_ALIAS = 'fire-drill-manager';

// Only this fresh OS-temp directory is removed; never remove an input path or the user's Stellar home.
export async function withPrivateHome<T>(root: string, platform: NodeJS.Platform, env: NodeJS.ProcessEnv, run: Run,
  body: (home: string) => Promise<T>): Promise<T> {
  if (nested(root, tmpdir())) throw new Error('private Stellar temp directory must be outside the checkout');
  const home = mkdtempSync(path.join(tmpdir(), 'issuer-drill-cli-'));
  try {
    await restrictHome(home, platform, env, run);
    return await body(home);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

export async function withAliases<T>(home: string, keys: ProvisionKeys, run: () => Promise<T>): Promise<T> {
  try {
    stageAliases(home, keys);
    return await run();
  } finally {
    rmSync(path.join(home, 'identity'), { recursive: true, force: true });
  }
}

function stageAliases(home: string, keys: ProvisionKeys): void {
  const dir = path.join(home, 'identity');
  mkdirSync(dir, { mode: 0o700 });
  for (const [name, role] of [[ADMIN_ALIAS, 'admin'], [MANAGER_ALIAS, 'manager']] as const) {
    writeFileSync(path.join(dir, `${name}.toml`), `secret_key = ${JSON.stringify(keys.roles[role].secret())}\n`,
      { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  }
}
