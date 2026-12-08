export const MAX_DELIVERY_ATTEMPTS = 5;

const BASE_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 60_000;

export type FailedDelivery =
  | { status: "pending"; retryInMs: number }
  | { status: "failed" };

export const afterFailedDelivery = (
  attempts: number,
  retryable: boolean
): FailedDelivery => {
  if (!retryable || attempts >= MAX_DELIVERY_ATTEMPTS) {
    return { status: "failed" };
  }

  return {
    status: "pending",
    retryInMs: Math.min(BASE_BACKOFF_MS * 2 ** (attempts - 1), MAX_BACKOFF_MS),
  };
};
