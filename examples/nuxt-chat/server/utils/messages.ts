import type { Message } from '#shared/chat';

/** 데이터베이스를 대신한다. */
const rooms = new Map<string, Message[]>();

export const readMessages = (room: string) => rooms.get(room) ?? [];

export function addMessage(room: string, message: Omit<Message, 'id'>) {
  const messages = readMessages(room);
  const added = { id: messages.length + 1, ...message };
  rooms.set(room, [...messages, added]);
  return added;
}
