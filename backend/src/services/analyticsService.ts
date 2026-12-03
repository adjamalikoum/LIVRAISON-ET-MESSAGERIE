import { prisma } from "../db/prisma";
import {
  ACTIVE_LOAD_STATUSES,
  PARCEL_STATUSES,
  type ParcelStatus,
} from "../domain/constants";

export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function endOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

export async function getDailySummary(dateInput?: string) {
  const day = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(day.getTime())) {
    throw new Error("Date invalide");
  }
  const from = startOfDay(day);
  const to = endOfDay(day);

  const [createdToday, byStatus, deliveredToday, failedEvents, revenueAgg, lateCount] =
    await Promise.all([
      prisma.parcel.count({ where: { createdAt: { gte: from, lte: to } } }),
      prisma.parcel.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.parcel.count({ where: { deliveredAt: { gte: from, lte: to } } }),
      prisma.statusEvent.count({
        where: {
          timestamp: { gte: from, lte: to },
          status: { in: ["ECHEC_LIVRAISON", "DESTINATAIRE_INJOIGNABLE", "RETOURNE"] },
        },
      }),
      prisma.parcel.aggregate({
        where: { createdAt: { gte: from, lte: to } },
        _sum: { priceFcfa: true },
      }),
      prisma.parcel.count({
        where: {
          expectedEta: { lt: new Date() },
          status: { notIn: ["LIVRE", "RETOURNE"] },
        },
      }),
    ]);

  const statusCounts = Object.fromEntries(
    PARCEL_STATUSES.map((status) => [status, 0]),
  ) as Record<ParcelStatus, number>;
  for (const row of byStatus) {
    if (row.status in statusCounts) {
      statusCounts[row.status as ParcelStatus] = row._count._all;
    }
  }

  const inProgress = ACTIVE_LOAD_STATUSES.reduce(
    (total, status) => total + statusCounts[status],
    0,
  );

  const totalParcels = Object.values(statusCounts).reduce((total, n) => total + n, 0);

  return {
    date: from.toISOString().slice(0, 10),
    createdToday,
    deliveredToday,
    failedToday: failedEvents,
    inProgress,
    late: lateCount,
    revenueTodayFcfa: revenueAgg._sum.priceFcfa ?? 0,
    totalParcels,
    byStatus: statusCounts,
  };
}

export async function getDriverPerformance(fromInput?: string, toInput?: string) {
  const from = fromInput ? startOfDay(new Date(fromInput)) : startOfDay(new Date());
  const to = toInput ? endOfDay(new Date(toInput)) : endOfDay(new Date());

  const drivers = await prisma.user.findMany({
    where: { role: "DRIVER" },
    select: { id: true, fullName: true, zone: true, status: true, rating: true },
  });
  if (drivers.length === 0) return [];

  const ids = drivers.map((driver) => driver.id);

  const [grouped, revenue] = await Promise.all([
    prisma.parcel.groupBy({
      by: ["assignedDriverId", "status"],
      where: { assignedDriverId: { in: ids }, createdAt: { gte: from, lte: to } },
      _count: { _all: true },
    }),
    prisma.parcel.groupBy({
      by: ["assignedDriverId"],
      where: {
        assignedDriverId: { in: ids },
        status: "LIVRE",
        deliveredAt: { gte: from, lte: to },
      },
      _sum: { priceFcfa: true },
    }),
  ]);

  const revenueByDriver = new Map(
    revenue.map((row) => [row.assignedDriverId, row._sum.priceFcfa ?? 0]),
  );

  return drivers
    .map((driver) => {
      const rows = grouped.filter((row) => row.assignedDriverId === driver.id);
      const count = (status: ParcelStatus) =>
        rows.find((row) => row.status === status)?._count._all ?? 0;
      const delivered = count("LIVRE");
      const failed = count("ECHEC_LIVRAISON") + count("DESTINATAIRE_INJOIGNABLE");
      const returned = count("RETOURNE");
      const active = ACTIVE_LOAD_STATUSES.reduce((total, status) => total + count(status), 0);
      const attempts = delivered + failed + returned;
      return {
        driverId: driver.id,
        driverName: driver.fullName,
        zone: driver.zone,
        status: driver.status,
        rating: driver.rating,
        delivered,
        failed,
        returned,
        active,
        totalAssigned: rows.reduce((total, row) => total + row._count._all, 0),
        successRate: attempts > 0 ? Math.round((delivered / attempts) * 100) : 0,
        revenueFcfa: revenueByDriver.get(driver.id) ?? 0,
      };
    })
    .sort((a, b) => b.delivered - a.delivered);
}

export async function getDailySeries(days = 14) {
  const safeDays = Math.min(90, Math.max(1, days));
  const start = startOfDay(new Date());
  start.setDate(start.getDate() - (safeDays - 1));

  const parcels = await prisma.parcel.findMany({
    where: { createdAt: { gte: start } },
    select: { createdAt: true, deliveredAt: true, priceFcfa: true },
  });

  const buckets = new Map<
    string,
    { date: string; created: number; delivered: number; revenueFcfa: number }
  >();
  for (let i = 0; i < safeDays; i += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    const key = day.toISOString().slice(0, 10);
    buckets.set(key, { date: key, created: 0, delivered: 0, revenueFcfa: 0 });
  }

  for (const parcel of parcels) {
    const createdKey = parcel.createdAt.toISOString().slice(0, 10);
    const bucket = buckets.get(createdKey);
    if (bucket) {
      bucket.created += 1;
      bucket.revenueFcfa += parcel.priceFcfa;
    }
    if (parcel.deliveredAt) {
      const deliveredKey = parcel.deliveredAt.toISOString().slice(0, 10);
      const deliveredBucket = buckets.get(deliveredKey);
      if (deliveredBucket) deliveredBucket.delivered += 1;
    }
  }

  return [...buckets.values()];
}

export async function getZoneBreakdown() {
  const rows = await prisma.parcel.groupBy({
    by: ["zone"],
    _count: { _all: true },
    _sum: { priceFcfa: true },
  });
  return rows.map((row) => ({
    zone: row.zone,
    count: row._count._all,
    revenueFcfa: row._sum.priceFcfa ?? 0,
  }));
}
