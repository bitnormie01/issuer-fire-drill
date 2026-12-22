import type { ChainPort, SimResult } from '../core/chain-port.js';
import { contractErrorName } from '../core/errors.js';
import { formatUnits, type Check } from '../core/playbook.js';
import type { CheckResult } from '../core/result.js';
import { scToBigInt, scToBool } from '../core/scval.js';
import { incidentInvocation, readInvocation, type ActorBook } from './invocations.js';

function readFailure(sim: SimResult): string {
  return sim.ok ? 'read returned no value' : `read failed: ${contractErrorName(sim.errorCode)}`;
}

function rejection(sim: SimResult): string {
  return sim.ok ? 'allowed' : contractErrorName(sim.errorCode);
}

// Reads and transfer probes run as simulations; nothing here submits a transaction.
export async function evaluateCheck(
  chain: ChainPort,
  check: Check<string>,
  ctx: { tokenId: string; actors: ActorBook; readerAddress: string; phase: 'contained' | 'restored'; symbol?: string },
): Promise<CheckResult> {
  const symbol = ctx.symbol ?? 'FDT';
  const description = describeCheck(check, symbol);
  const result = (pass: boolean, observed: string, atLedger: number): CheckResult => ({
    phase: ctx.phase,
    description,
    pass,
    observed,
    atLedger,
  });
  const tokenId = ctx.tokenId;
  switch (check.kind) {
    case 'frozen': {
      const address = ctx.actors.address(check.actor);
      const sim = await chain.simulate(address, readInvocation('isFrozen', { tokenId, address }));
      if (!sim.ok || sim.returnValue === null) {
        return result(false, readFailure(sim), sim.latestLedger);
      }
      const frozen = scToBool(sim.returnValue);
      return result(frozen === check.expected, String(frozen), sim.latestLedger);
    }
    case 'balance':
    case 'frozenTokens': {
      const address = ctx.actors.address(check.actor);
      const read = check.kind === 'balance' ? 'balance' : 'frozenTokens';
      const sim = await chain.simulate(address, readInvocation(read, { tokenId, address }));
      if (!sim.ok || sim.returnValue === null) {
        return result(false, readFailure(sim), sim.latestLedger);
      }
      const amount = scToBigInt(sim.returnValue);
      return result(amount === check.expected, `${formatUnits(amount)} ${symbol}`, sim.latestLedger);
    }
    case 'paused': {
      const sim = await chain.simulate(ctx.readerAddress, readInvocation('paused', { tokenId, address: null }));
      if (!sim.ok || sim.returnValue === null) {
        return result(false, readFailure(sim), sim.latestLedger);
      }
      const paused = scToBool(sim.returnValue);
      return result(paused === check.expected, String(paused), sim.latestLedger);
    }
    case 'transferRejected': {
      const { spec } = incidentInvocation(
        { kind: 'transfer', from: check.from, to: check.to, amount: check.amount },
        { tokenId, actors: ctx.actors },
      );
      const sim = await chain.simulate(ctx.actors.address(check.from), spec);
      const observed = rejection(sim);
      return result(!sim.ok && observed === check.error, observed, sim.latestLedger);
    }
    case 'transferFromRejected': {
      const { spec } = incidentInvocation(
        { kind: 'transferFrom', spender: check.spender, from: check.from, to: check.to, amount: check.amount },
        { tokenId, actors: ctx.actors },
      );
      const sim = await chain.simulate(ctx.actors.address(check.spender), spec);
      const observed = rejection(sim);
      return result(!sim.ok && observed === check.error, observed, sim.latestLedger);
    }
    case 'transferAllowed': {
      const { spec } = incidentInvocation(
        { kind: 'transfer', from: check.from, to: check.to, amount: check.amount },
        { tokenId, actors: ctx.actors },
      );
      const sim = await chain.simulate(ctx.actors.address(check.from), spec);
      return result(sim.ok, rejection(sim), sim.latestLedger);
    }
  }
}

export function describeCheck(check: Check<string>, symbol = 'FDT'): string {
  switch (check.kind) {
    case 'frozen':
      return check.expected ? `${check.actor} is frozen` : `${check.actor} is not frozen`;
    case 'balance':
      return `balance of ${check.actor} is ${formatUnits(check.expected)} ${symbol}`;
    case 'frozenTokens':
      return `frozen tokens of ${check.actor} are ${formatUnits(check.expected)} ${symbol}`;
    case 'paused':
      return check.expected ? 'token is paused' : 'token is not paused';
    case 'transferRejected':
      return `transfer ${formatUnits(check.amount)} ${symbol} ${check.from} → ${check.to} fails with ${check.error}`;
    case 'transferFromRejected':
      return `transfer_from by ${check.spender} of ${formatUnits(check.amount)} ${symbol} ${check.from} → ${check.to} fails with ${check.error}`;
    case 'transferAllowed':
      return `transfer ${formatUnits(check.amount)} ${symbol} ${check.from} → ${check.to} succeeds`;
  }
}
