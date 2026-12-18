import type { Playbook } from '../core/playbook.js';
import { emergencyHalt } from './emergency-halt.js';
import { lostKey } from './lost-key.js';
import { stolenTokens } from './stolen-tokens.js';

export const PLAYBOOKS: readonly Playbook<string>[] = [stolenTokens, lostKey, emergencyHalt];

export function getPlaybook(id: string): Playbook<string> {
  const found = PLAYBOOKS.find((playbook) => playbook.id === id);
  if (found === undefined) {
    throw new Error(`unknown playbook "${id}"; valid: ${PLAYBOOKS.map((playbook) => playbook.id).join(', ')}`);
  }
  return found;
}
