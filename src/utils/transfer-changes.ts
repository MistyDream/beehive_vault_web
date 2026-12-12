import type {
  CreateTransferRequest,
  Transfer,
  UpdateTransferMovementRequest,
  UpdateTransferRequest,
} from '~/types/transfer';

export function transferChanges(
  input: CreateTransferRequest,
  current: Transfer,
): UpdateTransferRequest {
  const patch: UpdateTransferRequest = {};
  if (input.amount !== current.amount) patch.amount = input.amount;
  for (const role of ['source', 'destination'] as const) {
    const movement = input[role];
    const previous = current[role];
    const changes: UpdateTransferMovementRequest = {};
    if (movement.accountId !== previous.accountId) {
      changes.accountId = movement.accountId;
    }
    if (movement.bookingDate !== previous.bookingDate) {
      changes.bookingDate = movement.bookingDate;
    }
    if (movement.label !== previous.label) changes.label = movement.label;
    if (movement.note !== previous.note) changes.note = movement.note;
    if (Object.keys(changes).length) patch[role] = changes;
  }
  return patch;
}
