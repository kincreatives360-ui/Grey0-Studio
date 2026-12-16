// Conflict-free Replicated Data Type (LWW-Element-Map) + Peer Presence engine
// for real-time Studio collaboration over BroadcastChannel or pluggable WebSocket.

export interface LWWEntry<T = unknown> {
  value: T;
  clock: number;
  peerId: string;
  deleted?: boolean;
}

export interface PeerPresence {
  peerId: string;
  name: string;
  color: string;
  activeShotId: string | null;
  selectedLayerId: string | null;
  frame: number;
  updatedAt: number;
}

export type CollabMessage =
  | { type: 'patch'; peerId: string; entries: Record<string, LWWEntry> }
  | { type: 'presence'; presence: PeerPresence }
  | { type: 'leave'; peerId: string }
  | { type: 'sync-request'; peerId: string };

export interface CollabTransport {
  send: (msg: CollabMessage) => void;
  subscribe: (handler: (msg: CollabMessage) => void) => () => void;
  close: () => void;
}

/**
 * Pure Last-Write-Wins Element Map CRDT with Lamport clocks and deterministic
 * peerId tie-breaking (commutative, associative, idempotent merge).
 */
export class LWWMapCRDT {
  readonly peerId: string;
  private clock = 0;
  private entries = new Map<string, LWWEntry>();

  constructor(peerId: string) {
    this.peerId = peerId;
  }

  set<T>(key: string, value: T): LWWEntry<T> {
    this.clock += 1;
    const entry: LWWEntry<T> = {
      value,
      clock: this.clock,
      peerId: this.peerId,
      deleted: false,
    };
    this.entries.set(key, entry);
    return entry;
  }

  delete(key: string): LWWEntry<null> {
    this.clock += 1;
    const entry: LWWEntry<null> = {
      value: null,
      clock: this.clock,
      peerId: this.peerId,
      deleted: true,
    };
    this.entries.set(key, entry);
    return entry;
  }

  get<T = unknown>(key: string): T | undefined {
    const e = this.entries.get(key);
    if (!e || e.deleted) return undefined;
    return e.value as T;
  }

  snapshot(): Record<string, LWWEntry> {
    const out: Record<string, LWWEntry> = {};
    for (const [k, v] of this.entries) out[k] = v;
    return out;
  }

  /**
   * Merges remote entries. Returns the list of keys whose winning value changed.
   */
  merge(remote: Record<string, LWWEntry>): string[] {
    if (!remote || typeof remote !== 'object') return [];
    const changed: string[] = [];
    for (const [key, incoming] of Object.entries(remote)) {
      if (
        !incoming ||
        typeof incoming !== 'object' ||
        typeof incoming.clock !== 'number' ||
        !Number.isFinite(incoming.clock) ||
        incoming.clock < 0 ||
        typeof incoming.peerId !== 'string'
      ) {
        continue;
      }
      if (incoming.clock > this.clock) this.clock = incoming.clock;
      const cur = this.entries.get(key);
      const wins =
        !cur ||
        incoming.clock > cur.clock ||
        (incoming.clock === cur.clock && incoming.peerId > cur.peerId);
      if (wins) {
        this.entries.set(key, incoming);
        changed.push(key);
      }
    }
    return changed;
  }
}

export function createBroadcastTransport(roomId: string): CollabTransport | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  const ch = new BroadcastChannel(`grey0-collab:${roomId}`);
  return {
    send: (msg) => {
      try { ch.postMessage(msg); } catch { /* channel closed or unclonable payload */ }
    },
    subscribe: (handler) => {
      const listener = (ev: MessageEvent<CollabMessage>) => handler(ev.data);
      ch.addEventListener('message', listener);
      return () => ch.removeEventListener('message', listener);
    },
    close: () => {
      try { ch.close(); } catch {}
    },
  };
}

function makePeerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `peer_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `peer_${Math.random().toString(36).slice(2, 10)}`;
}

export class StudioCollabSession {
  readonly crdt: LWWMapCRDT;
  private transport: CollabTransport | null;
  private unsub: (() => void) | null = null;
  private peers = new Map<string, PeerPresence>();
  private onChangeListeners = new Set<(keys: string[]) => void>();
  private onPresenceListeners = new Set<(peers: PeerPresence[]) => void>();

  constructor(
    roomId: string,
    peerId = makePeerId(),
    transport?: CollabTransport | null,
  ) {
    this.crdt = new LWWMapCRDT(peerId);
    this.transport = transport !== undefined ? transport : createBroadcastTransport(roomId);
    if (this.transport) {
      this.unsub = this.transport.subscribe((msg) => this.handleMessage(msg));
      this.transport.send({ type: 'sync-request', peerId: this.crdt.peerId });
    }
  }

  private handleMessage(msg: CollabMessage): void {
    if (!msg) return;
    if (msg.type === 'patch') {
      if (msg.peerId === this.crdt.peerId) return;
      const changed = this.crdt.merge(msg.entries);
      if (changed.length > 0) {
        this.onChangeListeners.forEach((fn) => fn(changed));
      }
    } else if (msg.type === 'presence') {
      if (!msg.presence || msg.presence.peerId === this.crdt.peerId) return;
      this.peers.set(msg.presence.peerId, msg.presence);
      this.emitPresence();
    } else if (msg.type === 'leave') {
      if (this.peers.delete(msg.peerId)) {
        this.emitPresence();
      }
    } else if (msg.type === 'sync-request' && msg.peerId !== this.crdt.peerId) {
      this.transport?.send({
        type: 'patch',
        peerId: this.crdt.peerId,
        entries: this.crdt.snapshot(),
      });
    }
  }

  private emitPresence(): void {
    const active = this.getActivePeers();
    this.onPresenceListeners.forEach((fn) => fn(active));
  }

  setField<T>(key: string, value: T): void {
    const entry = this.crdt.set(key, value);
    this.transport?.send({
      type: 'patch',
      peerId: this.crdt.peerId,
      entries: { [key]: entry },
    });
  }

  deleteField(key: string): void {
    const entry = this.crdt.delete(key);
    this.transport?.send({
      type: 'patch',
      peerId: this.crdt.peerId,
      entries: { [key]: entry },
    });
  }

  broadcastPresence(patch: Omit<PeerPresence, 'peerId' | 'updatedAt'>): void {
    const presence: PeerPresence = {
      ...patch,
      peerId: this.crdt.peerId,
      updatedAt: Date.now(),
    };
    this.transport?.send({ type: 'presence', presence });
  }

  getActivePeers(staleMs = 15_000): PeerPresence[] {
    const cutoff = Date.now() - staleMs;
    const out: PeerPresence[] = [];
    for (const [id, p] of this.peers) {
      if (p.updatedAt < cutoff) this.peers.delete(id);
      else out.push(p);
    }
    return out;
  }

  onChange(fn: (keys: string[]) => void): () => void {
    this.onChangeListeners.add(fn);
    return () => this.onChangeListeners.delete(fn);
  }

  onPresence(fn: (peers: PeerPresence[]) => void): () => void {
    this.onPresenceListeners.add(fn);
    return () => this.onPresenceListeners.delete(fn);
  }

  dispose(): void {
    this.transport?.send({ type: 'leave', peerId: this.crdt.peerId });
    this.unsub?.();
    this.unsub = null;
    this.transport?.close();
    this.transport = null;
    this.peers.clear();
    this.onChangeListeners.clear();
    this.onPresenceListeners.clear();
  }
}
