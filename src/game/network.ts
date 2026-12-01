import Peer, { type DataConnection } from 'peerjs';
import { MAX_PLAYERS, generateRoomCode } from './rules';
import type {
  ClientToHostMessage,
  HostToClientMessage,
  MatchSummary,
  NetworkPlayerSnapshot,
  RpsChoice,
} from './types';

export const PEER_PREFIX = 'rps-arena-';

export interface HostCallbacks {
  onReady: (roomCode: string, hostId: string) => void;
  onError: (message: string) => void;
  onPlayerJoined: (peerId: string, name: string, color: string) => boolean;
  onPlayerLeft: (peerId: string) => void;
  onPlayerMove: (peerId: string, x: number, y: number, dirX: number, dirY: number) => void;
  onBattleChoice: (peerId: string, battleId: string, choice: RpsChoice) => void;
}

export class PeerHostManager {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private roomCode = '';
  private roundDurationSec = 180;
  private callbacks: HostCallbacks;
  private destroyed = false;

  constructor(callbacks: HostCallbacks, roundDurationSec = 180) {
    this.callbacks = callbacks;
    this.roundDurationSec = roundDurationSec;
  }

  public start(attempt = 0): void {
    if (this.destroyed) return;
    this.roomCode = generateRoomCode();
    const peerId = `${PEER_PREFIX}${this.roomCode}`;

    try {
      const peer = new Peer(peerId, { debug: 0 });
      this.peer = peer;

      peer.on('open', (id) => {
        if (this.destroyed) return;
        this.callbacks.onReady(this.roomCode, id);
      });

      peer.on('connection', (conn) => {
        this.handleConnection(conn);
      });

      peer.on('error', (err) => {
        if (this.destroyed) return;
        const type = (err as { type?: string }).type;
        if (type === 'unavailable-id' && attempt < 4) {
          peer.destroy();
          this.start(attempt + 1);
          return;
        }
        this.callbacks.onError('네트워크 연결에 실패했습니다. 잠시 후 다시 시도하거나 혼자 연습하기를 이용해 주세요.');
      });
    } catch {
      this.callbacks.onError('PeerJS 초기화에 실패했습니다.');
    }
  }

  private handleConnection(conn: DataConnection): void {
    conn.on('data', (raw) => {
      const msg = raw as ClientToHostMessage;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'JOIN') {
        if (this.connections.size + 1 >= MAX_PLAYERS) {
          this.sendDirect(conn, {
            type: 'ROOM_ERROR',
            reason: 'ROOM_FULL',
            message: '방 인원이 가득 찼습니다 (최대 30명).',
          });
          setTimeout(() => conn.close(), 250);
          return;
        }
        const accepted = this.callbacks.onPlayerJoined(conn.peer, msg.name, msg.color);
        if (!accepted) {
          this.sendDirect(conn, {
            type: 'ROOM_ERROR',
            reason: 'ROOM_FULL',
            message: '방 인원이 가득 찼습니다 (최대 30명).',
          });
          setTimeout(() => conn.close(), 250);
          return;
        }
        this.connections.set(conn.peer, conn);
        this.sendDirect(conn, {
          type: 'JOIN_ACK',
          playerId: conn.peer,
          roomCode: this.roomCode,
          roundDurationSec: this.roundDurationSec,
        });
      } else if (msg.type === 'PLAYER_MOVE') {
        this.callbacks.onPlayerMove(conn.peer, msg.x, msg.y, msg.dirX, msg.dirY);
      } else if (msg.type === 'BATTLE_CHOICE') {
        this.callbacks.onBattleChoice(conn.peer, msg.battleId, msg.choice);
      }
    });

    const cleanup = () => {
      if (this.connections.has(conn.peer)) {
        this.connections.delete(conn.peer);
        this.callbacks.onPlayerLeft(conn.peer);
      }
    };

    conn.on('close', cleanup);
    conn.on('error', cleanup);
  }

  private sendDirect(conn: DataConnection, message: HostToClientMessage): void {
    try {
      if (conn.open) {
        conn.send(message);
      }
    } catch {
      // Ignore transient write errors on closing channels
    }
  }

  public sendToPeer(peerId: string, message: HostToClientMessage): void {
    const conn = this.connections.get(peerId);
    if (conn) {
      this.sendDirect(conn, message);
    }
  }

  public broadcast(message: HostToClientMessage): void {
    for (const conn of this.connections.values()) {
      this.sendDirect(conn, message);
    }
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public getConnectedCount(): number {
    return this.connections.size;
  }

  public destroy(): void {
    this.destroyed = true;
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }
}

export interface ClientCallbacks {
  onJoined: (playerId: string, roomCode: string, roundDurationSec: number) => void;
  onWorldState: (payload: {
    remainingTime: number;
    leaderId: string | null;
    players: Record<string, NetworkPlayerSnapshot>;
  }) => void;
  onBattleStart: (payload: Extract<HostToClientMessage, { type: 'BATTLE_START' }>) => void;
  onBattleResult: (payload: Extract<HostToClientMessage, { type: 'BATTLE_RESULT' }>) => void;
  onGameEnd: (summary: MatchSummary) => void;
  onHostDisconnected: (reason: string) => void;
  onError: (message: string) => void;
}

export class PeerClientManager {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private callbacks: ClientCallbacks;
  private destroyed = false;
  private joined = false;
  private connectTimer: number | null = null;

  constructor(callbacks: ClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(roomCode: string, name: string, color: string): void {
    if (this.destroyed) return;
    const hostPeerId = `${PEER_PREFIX}${roomCode}`;

    try {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;

      this.connectTimer = window.setTimeout(() => {
        if (!this.joined && !this.destroyed) {
          this.callbacks.onError(`방 코드 [${roomCode}]에 연결할 수 없습니다. 방장의 코드를 다시 확인해 주세요.`);
          this.destroy();
        }
      }, 9000);

      peer.on('open', (myId) => {
        if (this.destroyed) return;
        const conn = peer.connect(hostPeerId, { reliable: true });
        this.conn = conn;

        conn.on('open', () => {
          if (this.destroyed) return;
          const joinMsg: ClientToHostMessage = {
            type: 'JOIN',
            id: myId,
            name,
            color,
          };
          conn.send(joinMsg);
        });

        conn.on('data', (raw) => {
          const msg = raw as HostToClientMessage;
          if (!msg || typeof msg !== 'object') return;

          if (msg.type === 'JOIN_ACK') {
            this.joined = true;
            if (this.connectTimer !== null) {
              clearTimeout(this.connectTimer);
              this.connectTimer = null;
            }
            this.callbacks.onJoined(msg.playerId, msg.roomCode, msg.roundDurationSec);
          } else if (msg.type === 'ROOM_ERROR') {
            if (this.connectTimer !== null) {
              clearTimeout(this.connectTimer);
              this.connectTimer = null;
            }
            this.callbacks.onError(msg.message);
            this.destroy();
          } else if (msg.type === 'WORLD_STATE') {
            this.callbacks.onWorldState({
              remainingTime: msg.remainingTime,
              leaderId: msg.leaderId,
              players: msg.players,
            });
          } else if (msg.type === 'BATTLE_START') {
            this.callbacks.onBattleStart(msg);
          } else if (msg.type === 'BATTLE_RESULT') {
            this.callbacks.onBattleResult(msg);
          } else if (msg.type === 'GAME_END') {
            this.callbacks.onGameEnd(msg.summary);
          }
        });

        conn.on('close', () => {
          if (this.destroyed) return;
          if (this.joined) {
            this.callbacks.onHostDisconnected('방장과의 연결이 종료되어 게임이 마감되었습니다.');
          }
        });

        conn.on('error', () => {
          if (this.destroyed) return;
          if (this.joined) {
            this.callbacks.onHostDisconnected('방장과의 연결이 끊어졌습니다.');
          } else {
            this.callbacks.onError(`방 코드 [${roomCode}]에 입장할 수 없습니다.`);
          }
        });
      });

      peer.on('error', (err) => {
        if (this.destroyed) return;
        const type = (err as { type?: string }).type;
        if (type === 'peer-unavailable') {
          this.callbacks.onError(`방 코드 [${roomCode}]를 찾을 수 없습니다. 방장이 먼저 방을 만들었는지 확인해 주세요.`);
        } else {
          this.callbacks.onError('네트워크 연결 중 오류가 발생했습니다.');
        }
        this.destroy();
      });
    } catch {
      this.callbacks.onError('멀티플레이 연결 초기화에 실패했습니다.');
    }
  }

  public sendMove(id: string, x: number, y: number, dirX: number, dirY: number): void {
    if (!this.conn || !this.conn.open) return;
    try {
      const msg: ClientToHostMessage = {
        type: 'PLAYER_MOVE',
        id,
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        dirX: Math.round(dirX * 100) / 100,
        dirY: Math.round(dirY * 100) / 100,
      };
      this.conn.send(msg);
    } catch {
      // ignore transient write errors
    }
  }

  public sendBattleChoice(battleId: string, choice: RpsChoice): void {
    if (!this.conn || !this.conn.open) return;
    try {
      const msg: ClientToHostMessage = {
        type: 'BATTLE_CHOICE',
        battleId,
        choice,
      };
      this.conn.send(msg);
    } catch {
      // ignore
    }
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.connectTimer !== null) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }
}
