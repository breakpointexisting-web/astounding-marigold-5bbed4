/**
 * Seed du dataset complet — Agence de location Maroc
 * - 3 catégories de véhicules (Citadine / SUV / Premium)
 * - 14 véhicules réels, marque/modèle normalisés (une seule casse :
 *   « Hyundai Tucson », jamais « HYUNDAI Tucson »), plaques marocaines
 *   UNIQUES (vérifiées avant insertion)
 * - 12 clients marocains (avec CIN, permis)
 * - Réservations cohérentes avec les totaux du tableau de bord :
 *   3 locations en cours (dont 1 retour en retard de 25 jours),
 *   1 véhicule immobilisé (atelier), 25 dossiers non facturés pour
 *   148 367 MAD TTC, 0 facture impayée, et 1 réservation confirmée dont
 *   le départ est passé sans remise des clés (affichée « Départ en
 *   retard », jamais « Départ prévu »).
 * - 8 enregistrements de maintenance (passés et à venir)
 */

import { PrismaClient, type Client, type Vehicle } from "@prisma/client";
import { duplicatePlates, normalizeVehicleName } from "../src/lib/cockpit/fleet-rules";

const db = new PrismaClient();

async function main() {
  console.log("🧹 Nettoyage de la base...");
  await db.maintenanceRecord.deleteMany();
  await db.reservation.deleteMany();
  await db.vehicle.deleteMany();
  await db.client.deleteMany();
  await db.vehicleCategory.deleteMany();

  // =================== Catégories ===================
  console.log("📦 Création des catégories...");
  const categories = await db.$transaction([
    db.vehicleCategory.create({
      data: {
        name: "Citadine",
        description: "Voitures pratiques pour déplacements urbains quotidiens",
        basePriceDay: 320,
        price3to6Days: 290,
        price7plusDays: 260,
        icon: "car-front",
      },
    }),
    db.vehicleCategory.create({
      data: {
        name: "SUV",
        description: "Véhicules spacieux pour familles et aventures",
        basePriceDay: 600,
        price3to6Days: 560,
        price7plusDays: 520,
        icon: "truck",
      },
    }),
    db.vehicleCategory.create({
      data: {
        name: "Premium",
        description: "Haut de gamme pour clientèle exigeante",
        basePriceDay: 900,
        price3to6Days: 850,
        price7plusDays: 800,
        icon: "crown",
      },
    }),
  ]);

  // =================== Véhicules ===================
  console.log("🚗 Création des véhicules...");
  const vehicles = [
    // Catégories : 0 = Citadine, 1 = SUV, 2 = Premium.
    {
      plate: "12345-A-6",
      brand: "Dacia",
      model: "Logan",
      year: 2023,
      color: "Blanc",
      categoryId: categories[0].id,
      fuelType: "diesel",
      transmission: "manuelle",
      seats: 5,
      doors: 4,
      mileage: 45230,
      status: "available",
      insuranceExpiry: new Date("2027-03-15"),
      technicalInspection: new Date("2027-01-20"),
      vignetteExpiry: new Date("2027-02-28"),
      purchaseDate: new Date("2023-04-01"),
      hasAdBlue: true,
      lastAdBlueFillMileage: 40000,
      nextAdBlueMileage: 50000,
      purchasePrice: 110000,
    },
    {
      plate: "23456-B-7",
      brand: "Dacia",
      model: "Sandero",
      year: 2022,
      color: "Gris",
      categoryId: categories[0].id,
      fuelType: "essence",
      transmission: "manuelle",
      seats: 5,
      doors: 5,
      mileage: 67890,
      status: "rented",
      insuranceExpiry: new Date("2026-12-10"),
      technicalInspection: new Date("2026-11-15"),
      vignetteExpiry: new Date("2026-12-31"),
      purchaseDate: new Date("2022-05-15"),
      purchasePrice: 105000,
    },
    {
      plate: "34567-C-8",
      brand: "Renault",
      model: "Clio 5",
      year: 2024,
      color: "Rouge",
      categoryId: categories[0].id,
      fuelType: "essence",
      transmission: "manuelle",
      seats: 5,
      doors: 5,
      mileage: 18200,
      status: "available",
      insuranceExpiry: new Date("2027-06-30"),
      technicalInspection: new Date("2027-04-10"),
      vignetteExpiry: new Date("2027-03-31"),
      purchaseDate: new Date("2024-02-20"),
      purchasePrice: 145000,
    },
    {
      plate: "45678-D-9",
      brand: "Hyundai",
      model: "i10",
      year: 2023,
      color: "Bleu",
      categoryId: categories[0].id,
      fuelType: "essence",
      transmission: "manuelle",
      seats: 5,
      doors: 5,
      mileage: 32100,
      status: "available",
      insuranceExpiry: new Date("2026-11-20"),
      technicalInspection: new Date("2026-10-15"),
      vignetteExpiry: new Date("2026-12-31"),
      purchaseDate: new Date("2023-06-10"),
      purchasePrice: 130000,
    },
    {
      plate: "56789-E-1",
      brand: "Volkswagen",
      model: "Polo",
      year: 2023,
      color: "Noir",
      categoryId: categories[0].id,
      fuelType: "essence",
      transmission: "automatique",
      seats: 5,
      doors: 5,
      mileage: 28900,
      status: "maintenance",
      insuranceExpiry: new Date("2027-02-28"),
      technicalInspection: new Date("2027-01-15"),
      vignetteExpiry: new Date("2027-01-31"),
      purchaseDate: new Date("2023-07-01"),
      purchasePrice: 175000,
    },
    {
      plate: "67890-F-2",
      brand: "Peugeot",
      model: "208",
      year: 2024,
      color: "Vert",
      categoryId: categories[0].id,
      fuelType: "essence",
      transmission: "manuelle",
      seats: 5,
      doors: 5,
      mileage: 12400,
      status: "available",
      insuranceExpiry: new Date("2027-05-15"),
      technicalInspection: new Date("2027-03-20"),
      vignetteExpiry: new Date("2027-02-28"),
      purchaseDate: new Date("2024-01-10"),
      purchasePrice: 165000,
    },
    {
      plate: "78901-G-3",
      brand: "Peugeot",
      model: "3008",
      year: 2023,
      color: "Gris métallisé",
      categoryId: categories[1].id,
      fuelType: "diesel",
      transmission: "automatique",
      seats: 5,
      doors: 4,
      mileage: 41200,
      status: "available",
      insuranceExpiry: new Date("2027-04-10"),
      technicalInspection: new Date("2027-02-28"),
      vignetteExpiry: new Date("2027-01-15"),
      purchaseDate: new Date("2023-03-20"),
      hasAdBlue: true,
      lastAdBlueFillMileage: 40000,
      nextAdBlueMileage: 50000,
      purchasePrice: 220000,
    },
    {
      plate: "89012-H-4",
      brand: "Volkswagen",
      model: "Tiguan",
      year: 2024,
      color: "Bleu nuit",
      categoryId: categories[1].id,
      fuelType: "diesel",
      transmission: "automatique",
      seats: 5,
      doors: 5,
      mileage: 15600,
      status: "rented",
      insuranceExpiry: new Date("2027-07-31"),
      technicalInspection: new Date("2027-05-10"),
      vignetteExpiry: new Date("2027-04-30"),
      purchaseDate: new Date("2024-04-05"),
      hasAdBlue: true,
      lastAdBlueFillMileage: 10000,
      nextAdBlueMileage: 20000,
      purchasePrice: 240000,
    },
    {
      plate: "90123-I-5",
      brand: "Hyundai",
      model: "Tucson",
      year: 2024,
      color: "Blanc nacré",
      categoryId: categories[1].id,
      fuelType: "diesel",
      transmission: "automatique",
      seats: 5,
      doors: 5,
      mileage: 21800,
      status: "available",
      insuranceExpiry: new Date("2027-08-15"),
      technicalInspection: new Date("2027-06-20"),
      vignetteExpiry: new Date("2027-05-31"),
      purchaseDate: new Date("2024-03-15"),
      hasAdBlue: true,
      lastAdBlueFillMileage: 20000,
      nextAdBlueMileage: 30000,
      purchasePrice: 380000,
    },
    {
      plate: "01234-J-6",
      brand: "Kia",
      model: "Sportage",
      year: 2023,
      color: "Gris titanium",
      categoryId: categories[1].id,
      fuelType: "diesel",
      transmission: "automatique",
      seats: 5,
      doors: 5,
      mileage: 38500,
      status: "available",
      insuranceExpiry: new Date("2026-12-20"),
      technicalInspection: new Date("2026-11-10"),
      vignetteExpiry: new Date("2027-01-15"),
      purchaseDate: new Date("2023-05-22"),
      hasAdBlue: true,
      lastAdBlueFillMileage: 30000,
      nextAdBlueMileage: 40000,
      purchasePrice: 360000,
    },
    {
      plate: "13579-K-7",
      brand: "Dacia",
      model: "Duster",
      year: 2023,
      color: "Beige désert",
      categoryId: categories[1].id,
      fuelType: "diesel",
      transmission: "manuelle",
      seats: 5,
      doors: 5,
      mileage: 52300,
      status: "rented",
      insuranceExpiry: new Date("2027-01-31"),
      technicalInspection: new Date("2026-12-15"),
      vignetteExpiry: new Date("2026-12-31"),
      purchaseDate: new Date("2023-02-10"),
      hasAdBlue: true,
      lastAdBlueFillMileage: 50000,
      nextAdBlueMileage: 60000,
      purchasePrice: 195000,
    },
    {
      plate: "24680-L-8",
      brand: "Mercedes-Benz",
      model: "Classe C",
      year: 2024,
      color: "Noir obsidienne",
      categoryId: categories[2].id,
      fuelType: "diesel",
      transmission: "automatique",
      seats: 5,
      doors: 4,
      mileage: 14200,
      status: "available",
      insuranceExpiry: new Date("2027-09-30"),
      technicalInspection: new Date("2027-07-15"),
      vignetteExpiry: new Date("2027-06-30"),
      purchaseDate: new Date("2024-05-01"),
      hasAdBlue: true,
      lastAdBlueFillMileage: 10000,
      nextAdBlueMileage: 20000,
      purchasePrice: 520000,
    },
    {
      plate: "97531-M-9",
      brand: "BMW",
      model: "Série 3",
      year: 2023,
      color: "Blanc alpin",
      categoryId: categories[2].id,
      fuelType: "essence",
      transmission: "automatique",
      seats: 5,
      doors: 4,
      mileage: 24800,
      status: "available",
      insuranceExpiry: new Date("2027-03-10"),
      technicalInspection: new Date("2027-01-25"),
      vignetteExpiry: new Date("2027-02-15"),
      purchaseDate: new Date("2023-06-15"),
      purchasePrice: 490000,
    },
    {
      plate: "86420-N-1",
      brand: "Audi",
      model: "A4",
      year: 2022,
      color: "Blanc",
      categoryId: categories[2].id,
      fuelType: "diesel",
      transmission: "manuelle",
      seats: 2,
      doors: 3,
      mileage: 78900,
      status: "available",
      insuranceExpiry: new Date("2026-11-30"),
      technicalInspection: new Date("2026-10-31"),
      vignetteExpiry: new Date("2026-12-31"),
      purchaseDate: new Date("2022-08-01"),
      hasAdBlue: true,
      lastAdBlueFillMileage: 70000,
      nextAdBlueMileage: 80000,
      purchasePrice: 165000,
    },
  ];

  // Unicité des plaques (même règle que l'index SQL) : on échoue AVANT
  // d'écrire plutôt que de laisser deux véhicules porter la même plaque.
  const duplicates = duplicatePlates(vehicles.map((v) => v.plate));
  if (duplicates.length) throw new Error(`Plaques en doublon dans le seed : ${duplicates.join(", ")}`);

  const createdVehicles: Vehicle[] = [];
  for (const v of vehicles) {
    // Une seule casse pour la marque et le modèle.
    const { brand, model } = normalizeVehicleName(v.brand, v.model);
    const vehicle = await db.vehicle.create({ data: { ...v, brand, model } });
    createdVehicles.push(vehicle);
  }

  // =================== Clients ===================
  console.log("👥 Création des clients...");
  const clients = [
    {
      type: "individual",
      firstName: "Youssef",
      lastName: "El Amrani",
      cin: "EE123456",
      phone: "+212 661-234567",
      email: "youssef.elamrani@gmail.com",
      address: "12 Rue Mohammed V",
      city: "Casablanca",
      nationality: "Marocaine",
      licenseNumber: "MAR-2018-012345",
      licenseIssueDate: new Date("2018-03-15"),
      licenseExpiryDate: new Date("2028-03-15"),
      kycStatus: "verified",
    },
    {
      type: "individual",
      firstName: "Fatima",
      lastName: "Benjelloun",
      cin: "AB987654",
      phone: "+212 662-345678",
      email: "fatima.benjelloun@gmail.com",
      address: "45 Avenue Hassan II",
      city: "Rabat",
      nationality: "Marocaine",
      licenseNumber: "MAR-2019-045678",
      licenseIssueDate: new Date("2019-06-20"),
      licenseExpiryDate: new Date("2029-06-20"),
      kycStatus: "verified",
    },
    {
      type: "individual",
      firstName: "Karim",
      lastName: "Tazi",
      cin: "CD456789",
      phone: "+212 663-456789",
      email: "karim.tazi@gmail.com",
      address: "78 Boulevard Zerktouni",
      city: "Casablanca",
      nationality: "Marocaine",
      licenseNumber: "MAR-2020-078901",
      licenseIssueDate: new Date("2020-01-10"),
      licenseExpiryDate: new Date("2030-01-10"),
      kycStatus: "verified",
    },
    {
      type: "company",
      firstName: "Sara",
      lastName: "Bennani",
      companyName: "Atlas Logistics SARL",
      cin: "EF234567",
      phone: "+212 522-987654",
      email: "sara@atlaslogistics.ma",
      address: "Zone Industrielle Sidi Bernoussi",
      city: "Casablanca",
      nationality: "Marocaine",
      licenseNumber: "MAR-2017-011223",
      licenseIssueDate: new Date("2017-09-05"),
      licenseExpiryDate: new Date("2027-09-05"),
      kycStatus: "verified",
    },
    {
      type: "individual",
      firstName: "Omar",
      lastName: "Fassi",
      cin: "GH345678",
      phone: "+212 664-567890",
      email: "omar.fassi@gmail.com",
      address: "23 Rue de Marrakech",
      city: "Marrakech",
      nationality: "Marocaine",
      licenseNumber: "MAR-2016-022334",
      licenseIssueDate: new Date("2016-11-25"),
      licenseExpiryDate: new Date("2026-11-25"),
      kycStatus: "verified",
    },
    {
      type: "individual",
      firstName: "Nadia",
      lastName: "Cherkaoui",
      cin: "IJ567890",
      phone: "+212 665-678901",
      email: "nadia.cherkaoui@gmail.com",
      address: "67 Avenue des FAR",
      city: "Tanger",
      nationality: "Marocaine",
      licenseNumber: "MAR-2019-033445",
      licenseIssueDate: new Date("2019-04-18"),
      licenseExpiryDate: new Date("2029-04-18"),
      kycStatus: "verified",
    },
    {
      type: "individual",
      firstName: "Mehdi",
      lastName: "Alaoui",
      cin: "KL678901",
      phone: "+212 666-789012",
      email: "mehdi.alaoui@gmail.com",
      address: "34 Rue Ibn Sina",
      city: "Fès",
      nationality: "Française",
      licenseNumber: "MAR-2021-044556",
      licenseIssueDate: new Date("2021-07-22"),
      licenseExpiryDate: new Date("2031-07-22"),
      kycStatus: "pending",
    },
    {
      type: "individual",
      firstName: "Sophie",
      lastName: "Dubois",
      passportNumber: "FR12AB345",
      phone: "+33 6 12 34 56 78",
      email: "sophie.dubois@email.fr",
      address: "15 Rue de Rivoli",
      city: "Paris",
      nationality: "Française",
      licenseNumber: "FR-2018-998877",
      licenseIssueDate: new Date("2018-05-10"),
      licenseExpiryDate: new Date("2028-05-10"),
      licenseCountry: "France",
      kycStatus: "verified",
    },
    {
      type: "individual",
      firstName: "Rachid",
      lastName: "Berrada",
      cin: "MN789012",
      phone: "+212 667-890123",
      email: "rachid.berrada@gmail.com",
      address: "89 Boulevard d'Anfa",
      city: "Casablanca",
      nationality: "Marocaine",
      licenseNumber: "MAR-2015-055667",
      licenseIssueDate: new Date("2015-08-30"),
      licenseExpiryDate: new Date("2025-08-30"),
      kycStatus: "verified",
      blacklisted: true,
      blacklistReason: "Retard de retour de 5 jours sur location précédente",
    },
    {
      type: "company",
      firstName: "Imane",
      lastName: "Sefrioui",
      companyName: "TechMaroc Solutions SA",
      cin: "OP890123",
      phone: "+212 522-123456",
      email: "imane@techmaroc.ma",
      address: "Technopark Casablanca",
      city: "Casablanca",
      nationality: "Marocaine",
      licenseNumber: "MAR-2018-066778",
      licenseIssueDate: new Date("2018-12-15"),
      licenseExpiryDate: new Date("2028-12-15"),
      kycStatus: "verified",
    },
    {
      type: "individual",
      firstName: "Hassan",
      lastName: "Ibrahimi",
      cin: "QR901234",
      phone: "+212 668-901234",
      email: "hassan.ibrahimi@gmail.com",
      address: "12 Rue Al Massira",
      city: "Agadir",
      nationality: "Marocaine",
      licenseNumber: "MAR-2019-077889",
      licenseIssueDate: new Date("2019-02-28"),
      licenseExpiryDate: new Date("2029-02-28"),
      kycStatus: "verified",
    },
    {
      type: "individual",
      firstName: "Leila",
      lastName: "Wahbi",
      cin: "ST012345",
      phone: "+212 669-012345",
      email: "leila.wahbi@gmail.com",
      address: "56 Avenue Mohammed VI",
      city: "Marrakech",
      nationality: "Marocaine",
      licenseNumber: "MAR-2020-088990",
      licenseIssueDate: new Date("2020-09-12"),
      licenseExpiryDate: new Date("2030-09-12"),
      kycStatus: "verified",
    },
  ];

  const createdClients: Client[] = [];
  for (const c of clients) {
    const client = await db.client.create({ data: c });
    createdClients.push(client);
  }

  // =================== Réservations ===================
  console.log("📋 Création des réservations...");
  const now = new Date();
  const tvaRate = 0;

  // Helper pour créer une réservation
  async function createReservation(
    vehicleIdx: number,
    clientIdx: number,
    startOffsetDays: number,
    durationDays: number,
    status: string,
    paymentStatus = "paid",
    options?: string,
    overrideTotalTTC?: number
  ) {
    const vehicle = createdVehicles[vehicleIdx];
    const client = createdClients[clientIdx];
    const category = await db.vehicleCategory.findUnique({ where: { id: vehicle.categoryId } });
    if (!category) throw new Error("Catégorie introuvable");

    // Tarif dégressif
    let dailyPriceHT = category.basePriceDay;
    if (durationDays >= 7 && category.price7plusDays) dailyPriceHT = category.price7plusDays;
    else if (durationDays >= 3 && category.price3to6Days) dailyPriceHT = category.price3to6Days;

    const subtotalHT = overrideTotalTTC ?? dailyPriceHT * durationDays;
    const tvaAmount = 0;
    const totalTTC = subtotalHT;
    const depositAmount = Math.round(dailyPriceHT * 2); // caution = 2 jours

    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() + startOffsetDays);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + durationDays);

    const ref = `RES-2026-${String(createdReservations.length + 1).padStart(4, "0")}`;

    const reservation = await db.reservation.create({
      data: {
        reference: ref,
        vehicleId: vehicle.id,
        clientId: client.id,
        startDate,
        endDate,
        dailyPriceHT,
        days: durationDays,
        subtotalHT,
        tvaRate,
        tvaAmount,
        totalTTC,
        depositAmount,
        status,
        paymentStatus,
        paidAmount: paymentStatus === "paid" ? totalTTC : (paymentStatus === "partial" ? Math.round(totalTTC / 2) : 0),
        paymentMethod: paymentStatus === "paid" ? "card" : paymentStatus === "partial" ? "cash" : null,
        options: options || null,
        startMileage: status === "active" || status === "completed" ? vehicle.mileage : null,
        endMileage: status === "completed" ? vehicle.mileage + durationDays * 200 : null,
        checkoutNotes: status === "active" || status === "completed" ? "Véhicule en bon état, pas de dommages visibles" : null,
        checkinNotes: status === "completed" ? "Retour en bon état, plein fait" : null,
      },
    });
    createdReservations.push(reservation);
    return reservation;
  }

  const createdReservations: any[] = [];

  // Réservations terminées et payées (historique)
  await createReservation(0, 0, -30, 5, "completed");
  await createReservation(2, 1, -25, 3, "completed");
  await createReservation(6, 2, -20, 7, "completed", "paid", "GPS");
  await createReservation(8, 3, -15, 4, "completed", "paid");

  // Locations en cours (3 véhicules « rented ») — clés remises.
  await createReservation(1, 4, -4, 4, "active", "paid", "Siège bébé"); // retour aujourd'hui
  await createReservation(7, 5, -1, 5, "active", "partial", "GPS");
  await createReservation(10, 9, -32, 7, "active", "unpaid"); // retour dépassé de 25 jours

  // Confirmée, départ passé SANS remise des clés : le tableau de bord
  // l'affiche « Départ en retard » (jamais « Départ prévu »).
  await createReservation(5, 6, -38, 61, "confirmed", "partial");

  // À venir
  await createReservation(3, 7, 3, 4, "confirmed", "partial", "GPS");
  await createReservation(11, 8, 5, 7, "confirmed", "paid");
  await createReservation(0, 10, 7, 2, "pending", "paid");

  // Dossiers non facturés : la lecture « réservations non facturées » du
  // tableau de bord (non annulées, non soldées, sans facture) doit donner
  // exactement 25 dossiers pour 148 367 MAD TTC. On complète l'histoire
  // ci-dessus par des locations terminées non encore facturées.
  const UNBILLED_TARGET = { count: 25, amount: 148_367 };
  const unbilledSoFar = createdReservations.filter((r) => r.paymentStatus !== "paid");
  const balanceSoFar = unbilledSoFar.reduce((sum, r) => sum + (r.totalTTC - r.paidAmount), 0);
  const missing = UNBILLED_TARGET.count - unbilledSoFar.length;
  const remaining = UNBILLED_TARGET.amount - balanceSoFar;
  if (missing <= 0 || remaining <= 0) throw new Error("Seed incohérent : cible des dossiers non facturés dépassée");
  const unit = Math.floor(remaining / missing);
  for (let i = 0; i < missing; i++) {
    const amount = i === missing - 1 ? remaining - unit * (missing - 1) : unit;
    const vehicleIdx = [0, 2, 3, 6, 8, 9, 11, 12, 13][i % 9];
    await createReservation(vehicleIdx, i % createdClients.length, -95 + i * 3, 2 + (i % 5), "completed", "unpaid", undefined, amount);
  }
  const unbilled = createdReservations.filter((r) => r.paymentStatus !== "paid");
  const unbilledAmount = unbilled.reduce((sum, r) => sum + (r.totalTTC - r.paidAmount), 0);
  if (unbilled.length !== UNBILLED_TARGET.count || unbilledAmount !== UNBILLED_TARGET.amount) {
    throw new Error(`Seed incohérent : ${unbilled.length} dossiers / ${unbilledAmount} MAD non facturés`);
  }

  // =================== Maintenance ===================
  console.log("🔧 Création des enregistrements de maintenance...");
  const maintenanceRecords = [
    // Passées
    {
      vehicleIdx: 4, // VW Polo
      type: "oil_change",
      title: "Vidange moteur",
      description: "Vidange + filtre à huile, 5W-30",
      scheduledDate: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
      completedDate: new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000),
      status: "completed",
      costHT: 450,
      providerName: "Garage Atlas Auto",
      mileageAtService: 28500,
    },
    {
      vehicleIdx: 1, // Dacia Sandero
      type: "tires",
      title: "Remplacement pneus avant",
      description: "2 pneus Michelin 185/65 R15",
      scheduledDate: new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000),
      completedDate: new Date(now.getTime() - 58 * 24 * 60 * 60 * 1000),
      status: "completed",
      costHT: 1800,
      providerName: "Pneus Center Casablanca",
      mileageAtService: 67000,
    },
    {
      vehicleIdx: 13, // Renault Kangoo
      type: "brakes",
      title: "Remplacement plaquettes de frein",
      description: "Plaquettes avant + disques",
      scheduledDate: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000),
      completedDate: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
      status: "completed",
      costHT: 1200,
      providerName: "Garage Atlas Auto",
      mileageAtService: 78500,
    },
    // En cours (Polo — actuellement en maintenance)
    {
      vehicleIdx: 4,
      type: "repair",
      title: "Réparation embrayage",
      description: "Remplacement kit embrayage — patin glissant",
      scheduledDate: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      completedDate: null,
      status: "in_progress",
      costHT: 3500,
      providerName: "Volkswagen Casablanca",
      mileageAtService: 28900,
    },
    // À venir
    {
      vehicleIdx: 1,
      type: "technical_inspection",
      title: "Visite technique (CTM)",
      description: "Visite technique obligatoire tous les 6 mois",
      scheduledDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      completedDate: null,
      status: "scheduled",
      costHT: 350,
      providerName: "Centre de Contrôle Technique Casablanca",
      mileageAtService: 67890,
    },
    {
      vehicleIdx: 3, // Hyundai i10
      type: "technical_inspection",
      title: "Visite technique (CTM)",
      description: "Visite technique obligatoire — échéance imminente",
      scheduledDate: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000),
      completedDate: null,
      status: "scheduled",
      costHT: 350,
      providerName: "Centre de Contrôle Technique Casablanca",
      mileageAtService: 32100,
    },
    {
      vehicleIdx: 1,
      type: "insurance_renewal",
      title: "Renouvellement assurance auto",
      description: "Renouvellement assurance flotte — Wafa Assurance",
      scheduledDate: new Date(now.getTime() + 25 * 24 * 60 * 60 * 1000),
      completedDate: null,
      status: "scheduled",
      costHT: 4500,
      providerName: "Wafa Assurance",
      mileageAtService: 67890,
    },
    {
      vehicleIdx: 13,
      type: "vignette",
      title: "Vignette annuelle",
      description: "Paiement vignette 2027",
      scheduledDate: new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000),
      completedDate: null,
      status: "scheduled",
      costHT: 800,
      providerName: "Trésorerie Royale",
      mileageAtService: 78900,
    },
  ];

  for (const m of maintenanceRecords) {
    await db.maintenanceRecord.create({
      data: {
        vehicleId: createdVehicles[m.vehicleIdx].id,
        type: m.type,
        title: m.title,
        description: m.description,
        scheduledDate: m.scheduledDate,
        completedDate: m.completedDate,
        status: m.status,
        costHT: m.costHT,
        providerName: m.providerName,
        mileageAtService: m.mileageAtService,
      },
    });
  }

  console.log("✅ Seed terminé !");
  console.log(`   - ${categories.length} catégories`);
  console.log(`   - ${createdVehicles.length} véhicules`);
  console.log(`   - ${createdClients.length} clients`);
  console.log(`   - ${createdReservations.length} réservations`);
  console.log(`   - ${maintenanceRecords.length} enregistrements de maintenance`);
}

main()
  .catch((e) => {
    console.error("Erreur seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
