const EXPLORER = 'https://stellar.expert/explorer/testnet';

// stellar.expert links outlive RPC retention (about 7 days). Simulated runs have nothing to link.
export function txUrl(mode: 'testnet' | 'simulated', hash: string): string | null {
  return mode === 'testnet' ? `${EXPLORER}/tx/${hash}` : null;
}

export function contractUrl(mode: 'testnet' | 'simulated', contractId: string): string | null {
  return mode === 'testnet' ? `${EXPLORER}/contract/${contractId}` : null;
}

export function accountUrl(mode: 'testnet' | 'simulated', address: string): string | null {
  return mode === 'testnet' ? `${EXPLORER}/account/${address}` : null;
}
