/**
 * Settling a RabbitMQ delivery without ever throwing (plan 91, 1.8-118).
 *
 * `channel.ack` / `channel.nack` throw once the channel is closed (the broker dropped the
 * connection while the message was being handled). Called from a `consume` callback — usually an
 * `async` one — the throw became an unhandled rejection and the process exited (analytics was down
 * for four hours on dev). The delivery is not lost: an unsettled message goes back to the queue
 * when the channel closes, so the only right thing is to log and go on.
 *
 * Typed structurally — any channel with `ack` / `nack` (amqplib's `Channel`, `ConfirmChannel`,
 * amqp-connection-manager's wrapper) — so this package needs no broker dependency.
 */

/** What to do with the delivery: done, try again later, or give up on it (dead-letter / drop). */
export type SettleHow = 'ack' | 'requeue' | 'drop';

export interface SettleChannel<M> {
  ack(message: M): void;
  nack(message: M, allUpTo?: boolean, requeue?: boolean): void;
}

export interface SettleLogger {
  warn(message: string): void;
}

/** Ack or nack one delivery; a closed channel is logged, never thrown. Returns whether it went out. */
export function settleMessage<M>(
  channel: SettleChannel<M>,
  message: M,
  how: SettleHow,
  logger: SettleLogger = console,
): boolean {
  try {
    if (how === 'ack') channel.ack(message);
    else channel.nack(message, false, how === 'requeue');
    return true;
  } catch (err) {
    logger.warn(
      `[rabbitmq] could not ${how} a message (the broker redelivers it): ${err instanceof Error ? err.message : String(err)}`,
    );
    return false;
  }
}
