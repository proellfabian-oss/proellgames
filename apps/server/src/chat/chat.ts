import { randomUUID } from 'node:crypto';
import type { ChatMessage } from '@spiele/shared';
import { UserError } from '../errors.ts';
import { RateLimiter } from '../realtime/rate-limit.ts';
import type { Room } from '../rooms/rooms.ts';
import type { RoomStore } from '../rooms/store.ts';

/** Raumchat. Gehört zum Raum, nicht zum Spiel, und überlebt deshalb jeden Spielwechsel. */
export class Chat {
  private store: RoomStore;
  readonly limiter = new RateLimiter(6, 1);

  constructor(store: RoomStore) {
    this.store = store;
  }

  send(room: Room, playerId: string, text: string): ChatMessage {
    if (!this.limiter.take(playerId)) throw new UserError('Bitte etwas langsamer schreiben.');
    const name = room.members.find((m) => m.id === playerId)!.name;
    const message = { id: randomUUID(), playerId, name, text, at: Date.now() };
    this.store.addMessage(room.id, message);
    return message;
  }

  history(room: Room): Promise<ChatMessage[]> {
    return this.store.history(room.id);
  }
}
