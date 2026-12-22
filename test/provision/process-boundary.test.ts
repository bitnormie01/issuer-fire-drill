import { describe, expect, it } from 'vitest';
import { toolEnv } from '../../src/provision/process-boundary.js';

describe('toolEnv', () => {
  it('keeps the variables rustc needs to find the MSVC linker on Windows', () => {
    const env = { ProgramData: 'C:\\ProgramData', ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\x86' };
    expect(toolEnv(env)).toEqual(env);
  });

  it('drops everything outside the allowlist', () => {
    expect(toolEnv({ PATH: '/usr/bin', FIRE_DRILL_ADMIN_SECRET: 'x', GH_TOKEN: 'y' })).toEqual({ PATH: '/usr/bin' });
  });
});
