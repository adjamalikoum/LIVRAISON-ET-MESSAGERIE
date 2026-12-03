import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const HOUR = 3600_000;
const MINUTE = 60_000;

const PASSWORD = "123";

const SIGNATURE_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120"><rect width="320" height="120" fill="#ffffff"/><path d="M28 84 C 48 30, 74 28, 76 74 C 78 95, 98 44, 118 68 C 134 86, 152 46, 174 62 C 198 80, 224 38, 258 64 C 272 74, 286 58, 294 60" fill="none" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round"/></svg>',
  );

const PHOTO_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><rect width="400" height="240" fill="#e2e8f0"/><rect x="110" y="65" width="180" height="120" rx="14" fill="#d97706"/><circle cx="318" cy="185" r="24" fill="#10b981"/><path d="M308 185 l7 7 l14 -14" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/></svg>',
  );

const NOMINAL = [
  "ENREGISTRE",
  "AFFECTE",
  "COLLECTE",
  "EN_TRANSIT",
  "EN_COURS_LIVRAISON",
  "LIVRE",
] as const;

type Status = (typeof NOMINAL)[number] | "DESTINATAIRE_INJOIGNABLE" | "ECHEC_LIVRAISON" | "RETOURNE";

function stepsFor(status: Status): string[] {
  switch (status) {
    case "ENREGISTRE":
      return ["ENREGISTRE"];
    case "AFFECTE":
      return [...NOMINAL.slice(0, 2)];
    case "COLLECTE":
      return [...NOMINAL.slice(0, 3)];
    case "EN_TRANSIT":
      return [...NOMINAL.slice(0, 4)];
    case "EN_COURS_LIVRAISON":
      return [...NOMINAL.slice(0, 5)];
    case "LIVRE":
      return [...NOMINAL];
    case "DESTINATAIRE_INJOIGNABLE":
      return [...NOMINAL.slice(0, 5), "DESTINATAIRE_INJOIGNABLE"];
    case "ECHEC_LIVRAISON":
      return [...NOMINAL.slice(0, 5), "ECHEC_LIVRAISON"];
    case "RETOURNE":
      return [...NOMINAL.slice(0, 5), "ECHEC_LIVRAISON", "RETOURNE"];
    default:
      return ["ENREGISTRE"];
  }
}

const PRICING = [
  {
    zone: "ZONE_1",
    label: "Zone 1 - Locale",
    communes: "Koumassi, Marcory, Treichville",
    standardDelay: "Sous 4h - 6h",
    expressDelay: "Sous 1h30",
    baseFcfa: 1000,
    perKgFcfa: 250,
    expressSurchargeFcfa: 1000,
  },
  {
    zone: "ZONE_2",
    label: "Zone 2 - Proche",
    communes: "Plateau, Cocody, Port-Bouet, AdjamÃ©",
    standardDelay: "Sous 6h - 8h",
    expressDelay: "Sous 2h",
    baseFcfa: 1500,
    perKgFcfa: 350,
    expressSurchargeFcfa: 1500,
  },
  {
    zone: "ZONE_3",
    label: "Zone 3 - Etendue",
    communes: "Yopougon, Abobo, Bingerville, Anyama",
    standardDelay: "Sous 24h",
    expressDelay: "Sous 3h30",
    baseFcfa: 2500,
    perKgFcfa: 500,
    expressSurchargeFcfa: 2000,
  },
];

function computePrice(zone: string, weightKg: number, speed: string): number {
  const rule = PRICING.find((item) => item.zone === zone);
  if (!rule) throw new Error(`Zone inconnue : ${zone}`);
  const billable = Math.max(1, Math.ceil(weightKg));
  const base = rule.baseFcfa + billable * rule.perKgFcfa;
  return speed === "EXPRESS" ? base + rule.expressSurchargeFcfa : base;
}

interface ParcelSpec {
  code: string;
  client?: string;
  driver?: string;
  type: "COLIS" | "DOCUMENT";
  weightKg: number;
  zone: "ZONE_1" | "ZONE_2" | "ZONE_3";
  speed: "STANDARD" | "EXPRESS";
  paymentMethod: string;
  status: Status;
  hoursAgo: number;
  fragile?: boolean;
  urgent?: boolean;
  remarks?: string;
  recipient: { name: string; phone: string; address: string; commune: string };
  sender?: { name: string; phone: string; address: string; commune: string };
  proof?: "SIGNATURE" | "PHOTO" | "CODE";
  confirmationCode?: string;
  messages?: Array<{ from: "client" | "driver"; body: string; minutesAfter: number }>;
  notify?: boolean;
}

const SPECS: ParcelSpec[] = [
  {
    code: "ASL-7K4Q-92XM",
    client: "abidjanchic",
    driver: "koffi",
    type: "COLIS",
    weightKg: 2.5,
    zone: "ZONE_1",
    speed: "EXPRESS",
    paymentMethod: "MOBILE_MONEY",
    status: "EN_COURS_LIVRAISON",
    hoursAgo: 3,
    fragile: true,
    recipient: { name: "Fatou Diallo", phone: "+225 07 11 22 33 44", address: "Rue des Jardins, Cocody", commune: "Cocody" },
    proof: undefined,
    messages: [
      { from: "client", body: "Bonjour, le colis part bien aujourd'hui ?", minutesAfter: 5 },
      { from: "driver", body: "Oui, je suis en route, arrivÃ©e prÃ©vue dans 30 min.", minutesAfter: 9 },
    ],
    notify: true,
  },
  {
    code: "ASL-3PR8-1VTA",
    client: "mariam",
    driver: "aminata",
    type: "DOCUMENT",
    weightKg: 1,
    zone: "ZONE_2",
    speed: "STANDARD",
    paymentMethod: "A_LA_LIVRAISON",
    status: "LIVRE",
    hoursAgo: 26,
    recipient: { name: "Koffi Yao", phone: "+225 05 44 55 66 77", address: "Boulevard VGE, Marcory", commune: "Marcory" },
    proof: "CODE",
    confirmationCode: "4821",
    notify: true,
  },
  {
    code: "ASL-9WD2-5KLM",
    client: "ivoireconseil",
    driver: "moussa",
    type: "COLIS",
    weightKg: 6,
    zone: "ZONE_3",
    speed: "EXPRESS",
    paymentMethod: "FACTURE_MENSUELLE",
    status: "EN_TRANSIT",
    hoursAgo: 5,
    recipient: { name: "Aya Bamba", phone: "+225 01 23 45 67 89", address: "CitÃ© Sicogi, Yopougon", commune: "Yopougon" },
    notify: true,
  },
  {
    code: "ASL-6HN4-8QRT",
    driver: "nadia",
    type: "COLIS",
    weightKg: 3,
    zone: "ZONE_1",
    speed: "STANDARD",
    paymentMethod: "A_EXPEDITION",
    status: "AFFECTE",
    hoursAgo: 1,
    sender: { name: "Boutique Koumassi", phone: "+225 07 00 00 11 11", address: "MarchÃ© de Koumassi", commune: "Koumassi" },
    recipient: { name: "Ibrahim TraorÃ©", phone: "+225 05 01 02 03 04", address: "Rue 12, Treichville", commune: "Treichville" },
  },
  {
    code: "ASL-2BC7-4YUI",
    client: "abidjanchic",
    type: "COLIS",
    weightKg: 1.2,
    zone: "ZONE_2",
    speed: "STANDARD",
    paymentMethod: "MOBILE_MONEY",
    status: "ENREGISTRE",
    hoursAgo: 0.5,
    recipient: { name: "Grace Koffi", phone: "+225 07 55 44 33 22", address: "AngrÃ© 8e tranche", commune: "Cocody" },
  },
  {
    code: "ASL-5FG3-7PLK",
    client: "mariam",
    driver: "sekou",
    type: "DOCUMENT",
    weightKg: 1,
    zone: "ZONE_1",
    speed: "EXPRESS",
    paymentMethod: "A_LA_LIVRAISON",
    status: "LIVRE",
    hoursAgo: 50,
    recipient: { name: "Mariam TourÃ©", phone: "+225 01 98 76 54 32", address: "Zone 4, Marcory", commune: "Marcory" },
    proof: "SIGNATURE",
    notify: true,
  },
  {
    code: "ASL-8ZX1-3VBN",
    client: "ivoireconseil",
    driver: "koffi",
    type: "COLIS",
    weightKg: 8,
    zone: "ZONE_3",
    speed: "STANDARD",
    paymentMethod: "FACTURE_MENSUELLE",
    status: "DESTINATAIRE_INJOIGNABLE",
    hoursAgo: 30,
    recipient: { name: "Serge N'Guessan", phone: "+225 05 12 34 56 78", address: "Abobo BaoulÃ©", commune: "Abobo" },
    notify: true,
  },
  {
    code: "ASL-4RT6-9MNB",
    driver: "aminata",
    type: "COLIS",
    weightKg: 2,
    zone: "ZONE_2",
    speed: "EXPRESS",
    paymentMethod: "A_EXPEDITION",
    status: "COLLECTE",
    hoursAgo: 2,
    sender: { name: "Pharmacie du Plateau", phone: "+225 07 66 77 88 99", address: "Avenue Chardy, Plateau", commune: "Plateau" },
    recipient: { name: "Djeneba CissÃ©", phone: "+225 01 11 22 33 44", address: "Riviera Palmeraie", commune: "Cocody" },
  },
  {
    code: "ASL-1QW5-6TYU",
    client: "abidjanchic",
    driver: "moussa",
    type: "COLIS",
    weightKg: 4,
    zone: "ZONE_1",
    speed: "STANDARD",
    paymentMethod: "MOBILE_MONEY",
    status: "LIVRE",
    hoursAgo: 8,
    recipient: { name: "Kader Ouattara", phone: "+225 05 77 88 99 00", address: "Rue du Canal, Koumassi", commune: "Koumassi" },
    proof: "PHOTO",
    notify: true,
  },
  {
    code: "ASL-7LK2-2HGF",
    client: "mariam",
    driver: "nadia",
    type: "COLIS",
    weightKg: 5,
    zone: "ZONE_3",
    speed: "STANDARD",
    paymentMethod: "A_LA_LIVRAISON",
    status: "RETOURNE",
    hoursAgo: 72,
    recipient: { name: "Ange Kouadio", phone: "+225 07 33 44 55 66", address: "Bingerville centre", commune: "Bingerville" },
    notify: true,
  },
  {
    code: "ASL-3NM8-5KJH",
    client: "ivoireconseil",
    type: "DOCUMENT",
    weightKg: 1,
    zone: "ZONE_2",
    speed: "STANDARD",
    paymentMethod: "FACTURE_MENSUELLE",
    status: "ENREGISTRE",
    hoursAgo: 0.2,
    recipient: { name: "Direction GÃ©nÃ©rale", phone: "+225 01 00 11 22 33", address: "Immeuble Alpha 2000, Plateau", commune: "Plateau" },
  },
  {
    code: "ASL-6TY4-1RWE",
    client: "abidjanchic",
    driver: "sekou",
    type: "COLIS",
    weightKg: 3.2,
    zone: "ZONE_1",
    speed: "EXPRESS",
    paymentMethod: "MOBILE_MONEY",
    status: "ECHEC_LIVRAISON",
    hoursAgo: 20,
    recipient: { name: "Yasmine Bamba", phone: "+225 05 22 33 44 55", address: "Rue 8, Treichville", commune: "Treichville" },
    notify: true,
  },
  {
    code: "ASL-9PL5-8ZXC",
    client: "mariam",
    driver: "koffi",
    type: "COLIS",
    weightKg: 1.8,
    zone: "ZONE_2",
    speed: "STANDARD",
    paymentMethod: "A_LA_LIVRAISON",
    status: "EN_COURS_LIVRAISON",
    hoursAgo: 4,
    recipient: { name: "Awa Sylla", phone: "+225 07 99 88 77 66", address: "Cocody AngrÃ© chÃ¢teau", commune: "Cocody" },
    notify: true,
  },
  {
    code: "ASL-2VBN-7MKA",
    client: "ivoireconseil",
    driver: "aminata",
    type: "COLIS",
    weightKg: 7.5,
    zone: "ZONE_3",
    speed: "EXPRESS",
    paymentMethod: "FACTURE_MENSUELLE",
    status: "AFFECTE",
    hoursAgo: 1.5,
    recipient: { name: "SociÃ©tÃ© Ivoire BÃ¢tir", phone: "+225 01 44 55 66 77", address: "Zone industrielle, Yopougon", commune: "Yopougon" },
  },
];

async function main() {
  console.log("Nettoyage de la base...");
  await prisma.notificationLog.deleteMany();
  await prisma.chatMessage.deleteMany();
  await prisma.attemptProof.deleteMany();
  await prisma.proofOfDelivery.deleteMany();
  await prisma.statusEvent.deleteMany();
  await prisma.parcel.deleteMany();
  await prisma.pricingRule.deleteMany();
  await prisma.user.deleteMany();

  console.log("Creation de la grille tarifaire...");
  for (const rule of PRICING) {
    await prisma.pricingRule.create({ data: rule });
  }

  const passwordHash = bcrypt.hashSync(PASSWORD, 10);

  console.log("Creation des comptes...");
  const usersData = [
    { username: "admin", fullName: "Awa Coulibaly", phone: "+225 07 00 11 22 33", role: "ADMIN" },
    { username: "dispatch", fullName: "Yao KouamÃ©", phone: "+225 07 00 11 22 34", role: "OPERATOR" },
    { username: "abidjanchic", fullName: "Abidjan Chic", phone: "+225 07 09 08 07 06", role: "CLIENT", clientType: "ECOMMERCE", companyName: "Abidjan Chic" },
    { username: "mariam", fullName: "Mariam Konan", phone: "+225 05 09 08 07 06", role: "CLIENT", clientType: "PARTICULIER" },
    { username: "ivoireconseil", fullName: "Ivoire Conseil", phone: "+225 01 02 03 04 05", role: "CLIENT", clientType: "ENTREPRISE", companyName: "Ivoire Conseil SARL" },
    { username: "koffi", fullName: "Koffi Mensah", phone: "+225 07 10 20 30 40", role: "DRIVER", status: "ACTIVE", driverContractType: "SALARIE", vehicleType: "Moto", vehiclePlate: "AB-1234-CI", zone: "ZONE_1", licenseNumber: "CI-2024-001", rating: 4.8, isOnline: true, currentLat: 5.3, currentLng: -3.95 },
    { username: "aminata", fullName: "Aminata CissÃ©", phone: "+225 07 10 20 30 41", role: "DRIVER", status: "ACTIVE", driverContractType: "INDEPENDANT", vehicleType: "Tricycle", vehiclePlate: "AB-5678-CI", zone: "ZONE_2", licenseNumber: "CI-2024-002", rating: 4.6, isOnline: true, currentLat: 5.32, currentLng: -4.0 },
    { username: "moussa", fullName: "Moussa Diarra", phone: "+225 07 10 20 30 42", role: "DRIVER", status: "ACTIVE", driverContractType: "SALARIE", vehicleType: "Voiture", vehiclePlate: "AB-9012-CI", zone: "ZONE_3", licenseNumber: "CI-2024-003", rating: 4.7, isOnline: true, currentLat: 5.35, currentLng: -4.05 },
    { username: "sekou", fullName: "Sekou TraorÃ©", phone: "+225 07 10 20 30 43", role: "DRIVER", status: "ACTIVE", driverContractType: "INDEPENDANT", vehicleType: "Moto", vehiclePlate: "AB-3456-CI", zone: "ZONE_1", licenseNumber: "CI-2024-004", rating: 4.5, isOnline: false, currentLat: 5.31, currentLng: -3.99 },
    { username: "nadia", fullName: "Nadia Bamba", phone: "+225 07 10 20 30 44", role: "DRIVER", status: "ACTIVE", driverContractType: "INDEPENDANT", vehicleType: "Tricycle", vehiclePlate: "AB-7890-CI", zone: "ZONE_3", licenseNumber: "CI-2024-005", rating: 4.9, isOnline: true, currentLat: 5.36, currentLng: -4.08 },
    { username: "ibrahim", fullName: "Ibrahim Sacko", phone: "+225 07 10 20 30 45", role: "DRIVER", status: "PENDING", driverContractType: "INDEPENDANT", vehicleType: "Moto", vehiclePlate: "AB-2468-CI", zone: "ZONE_2", licenseNumber: "CI-2024-006", rating: 0, isOnline: false },
  ];

  const users = new Map<string, Awaited<ReturnType<typeof prisma.user.create>>>();
  for (const data of usersData) {
    const user = await prisma.user.create({
      data: { ...data, passwordHash } as Parameters<typeof prisma.user.create>[0]["data"],
    });
    users.set(user.username, user);
  }

  const admin = users.get("dispatch")!;

  for (const spec of SPECS) {
    const client = spec.client ? users.get(spec.client) : undefined;
    const driver = spec.driver ? users.get(spec.driver) : undefined;
    const base = new Date(Date.now() - spec.hoursAgo * HOUR);
    const statuses = stepsFor(spec.status);

    const statusEvents = statuses.map((status, index) => {
      const isOperatorStep = index <= 1 || !driver;
      const author = isOperatorStep ? admin : driver!;
      return {
        status,
        timestamp: new Date(base.getTime() + index * 25 * MINUTE),
        authorId: author.id,
        authorName: author.fullName,
        authorRole: author.role,
        note:
          status === "ENREGISTRE"
            ? "Colis enregistre"
            : status === "AFFECTE" && driver
              ? `Affecte a ${driver.fullName}`
              : undefined,
      };
    });

    const sender = spec.sender ?? {
      name: client?.companyName ?? client?.fullName ?? "AS LIVRAISON",
      phone: client?.phone ?? "+225 07 00 00 00 00",
      address: "Agence AS LIVRAISON, Koumassi",
      commune: "Koumassi",
    };

    const deliveredStep = statusEvents.find((event) => event.status === "LIVRE");
    const proofRecordedAt = deliveredStep
      ? new Date(deliveredStep.timestamp.getTime() + 5 * MINUTE)
      : new Date(base.getTime() + 30 * MINUTE);

    const messages = (spec.messages ?? []).map((message) => {
      const author = message.from === "client" ? client : driver;
      const senderUser = author ?? admin;
      return {
        senderId: senderUser.id,
        senderName: senderUser.fullName,
        senderRole: senderUser.role,
        body: message.body,
        createdAt: new Date(base.getTime() + message.minutesAfter * MINUTE),
      };
    });

    const notifications =
      spec.notify && (spec.status === "LIVRE" || spec.status === "EN_COURS_LIVRAISON" || spec.status === "ECHEC_LIVRAISON" || spec.status === "DESTINATAIRE_INJOIGNABLE")
        ? [
            {
              channel: "WHATSAPP",
              recipientPhone: spec.recipient.phone,
              message:
                spec.status === "LIVRE"
                  ? `AS LIVRAISON : votre colis ${spec.code} a ete livre. Merci de votre confiance.`
                  : spec.status === "EN_COURS_LIVRAISON"
                    ? `AS LIVRAISON : votre colis ${spec.code} est en cours de livraison.`
                    : `AS LIVRAISON : le colis ${spec.code} n'a pas pu etre livre. Nous vous contactons.`,
              status: "SENT",
              sentAt: new Date(base.getTime() + 40 * MINUTE),
            },
          ]
        : [];

    const hasProof = spec.status === "LIVRE" && Boolean(spec.proof);

    await prisma.parcel.create({
      data: {
        trackingCode: spec.code,
        accessToken: `tk_${spec.code.replace(/-/g, "").toLowerCase()}`,
        clientUserId: client?.id,
        type: spec.type,
        weightKg: spec.weightKg,
        sizeLabel: spec.weightKg > 5 ? "Grand" : "Moyen",
        remarks: spec.remarks ?? "",
        fragile: spec.fragile ?? false,
        urgent: spec.speed === "EXPRESS",
        zone: spec.zone,
        speed: spec.speed,
        priceFcfa: computePrice(spec.zone, spec.weightKg, spec.speed),
        paymentMethod: spec.paymentMethod,
        isPaid: ["MOBILE_MONEY", "A_EXPEDITION"].includes(spec.paymentMethod),
        senderName: sender.name,
        senderPhone: sender.phone,
        senderAddress: sender.address,
        senderCommune: sender.commune,
        recipientName: spec.recipient.name,
        recipientPhone: spec.recipient.phone,
        recipientAddress: spec.recipient.address,
        recipientCommune: spec.recipient.commune,
        status: spec.status,
        assignedDriverId: driver?.id,
        expectedEta: !["LIVRE", "RETOURNE"].includes(spec.status)
          ? new Date(base.getTime() + 4 * HOUR)
          : undefined,
        confirmationCodeExpected: spec.confirmationCode ?? "1234",
        createdById: admin.id,
        createdAt: base,
        deliveredAt: deliveredStep ? deliveredStep.timestamp : undefined,
        cancelledAt: spec.status === "RETOURNE" ? new Date(base.getTime() + 6 * HOUR) : undefined,
        statusEvents: { create: statusEvents },
        messages: messages.length > 0 ? { create: messages } : undefined,
        notifications: notifications.length > 0 ? { create: notifications } : undefined,
        proofs: hasProof
          ? {
              create: {
                method: spec.proof!,
                ...(spec.proof === "SIGNATURE" ? { signatureDataUrl: SIGNATURE_SVG } : {}),
                ...(spec.proof === "PHOTO" ? { photoDataUrl: PHOTO_SVG } : {}),
                ...(spec.proof === "CODE"
                  ? { confirmationCode: spec.confirmationCode ?? "1234" }
                  : {}),
                recipientSignedName: spec.recipient.name,
                recordedAt: proofRecordedAt,
                recordedById: driver?.id ?? admin.id,
                recordedByName: driver?.fullName ?? admin.fullName,
                gpsLat: 5.32,
                gpsLng: -4.01,
                gpsLabel: spec.recipient.commune,
                notes: "Preuve enregistree lors de la livraison.",
              },
            }
          : undefined,
      },
    });
  }

  const counts = {
    users: await prisma.user.count(),
    parcels: await prisma.parcel.count(),
    events: await prisma.statusEvent.count(),
    messages: await prisma.chatMessage.count(),
    notifications: await prisma.notificationLog.count(),
  };

  console.log("Seed termine :", counts);
  console.log(`Comptes de demonstration (mot de passe : ${PASSWORD}) :`);
  console.log("  admin / dispatch / abidjanchic / mariam / ivoireconseil");
  console.log("  koffi / aminata / moussa / sekou / nadia (actifs), ibrahim (en attente)");
}

main()
  .catch((error) => {
    console.error("Echec du seed :", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

