// Frozen booking offer. Preserve this module and route for previous orders.
// Any change of deposit, deadlines or cancellation policy requires a new version.
export const localV1 = Object.freeze({
  version: "local-v1",
  path: "/zasady/local-v1/",
  depositPercent: 30,
  fastHours: 2,
  transferHours: 24,
  changeDays: 7,
} as const);
