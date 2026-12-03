import type { DeliverySpeed } from "../domain/constants";

export interface PricingLike {
  baseFcfa: number;
  perKgFcfa: number;
  expressSurchargeFcfa: number;
}

export function computePrice(rule: PricingLike, weightKg: number, speed: DeliverySpeed): number {
  const billableKg = Math.max(1, Math.ceil(Number(weightKg) || 0));
  const base = rule.baseFcfa + billableKg * rule.perKgFcfa;
  return speed === "EXPRESS" ? base + rule.expressSurchargeFcfa : base;
}
