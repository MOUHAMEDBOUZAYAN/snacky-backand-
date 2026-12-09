import {
  OrderStatus,
  OrderType,
  Prisma,
  PrismaClient,
  ReservationStatus,
  UserRole,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

/** English names in DB; app localizes via stable slug (ar/fr/en). */
const SEED_CATEGORIES = [
  { name: 'Sandwich', slug: 'sandwich', sortOrder: 1 },
  { name: 'Tacos', slug: 'tacos', sortOrder: 2 },
  { name: 'Pastichio', slug: 'pastichio', sortOrder: 3 },
  { name: 'Drinks', slug: 'drinks', sortOrder: 4 },
  { name: 'Pizza', slug: 'pizza', sortOrder: 5 },
  { name: 'Fried', slug: 'fried', sortOrder: 6 },
] as const;

type SeedCategorySlug = (typeof SEED_CATEGORIES)[number]['slug'];

type SeedMenuItem = {
  name: string;
  description: string;
  price: string;
};

/** Prices in Moroccan Dirham (whole numbers). */
const SEED_MENU_ITEMS: Record<SeedCategorySlug, SeedMenuItem[]> = {
  sandwich: [
    {
      name: 'Sandwich Poulet',
      description: 'Poulet grillé, salade et sauce maison',
      price: '30',
    },
    {
      name: 'Sandwich Viande Hachée',
      description: 'Viande hachée assaisonnée et fromage',
      price: '35',
    },
    {
      name: 'Sandwich Thon',
      description: 'Thon, salade et mayonnaise',
      price: '30',
    },
    {
      name: 'Sandwich Mixte',
      description: 'Poulet, viande hachée et fromage',
      price: '40',
    },
  ],
  tacos: [
    {
      name: 'Tacos Poulet',
      description: 'Poulet, frites et sauce fromagère',
      price: '35',
    },
    {
      name: 'Tacos Viande',
      description: 'Viande hachée, frites et sauce',
      price: '40',
    },
    {
      name: 'Tacos Gratiné',
      description: 'Viande, frites et fromage gratiné',
      price: '45',
    },
    {
      name: 'Tacos Mixte',
      description: 'Poulet et viande, frites et sauce',
      price: '50',
    },
  ],
  pastichio: [
    {
      name: 'Pastichio Poulet',
      description: 'Couches de pâtes, poulet et béchamel',
      price: '40',
    },
    {
      name: 'Pastichio Viande',
      description: 'Pâtes, viande hachée et béchamel',
      price: '45',
    },
  ],
  drinks: [
    {
      name: 'Coca-Cola',
      description: 'Boisson gazeuse fraîche',
      price: '10',
    },
    {
      name: "Jus d'Orange",
      description: "Jus d'orange frais",
      price: '15',
    },
    {
      name: 'Eau Minérale',
      description: "Bouteille d'eau minérale",
      price: '5',
    },
    {
      name: 'Thé',
      description: 'Thé à la menthe',
      price: '10',
    },
  ],
  pizza: [
    {
      name: 'Pizza Margherita',
      description: 'Tomate, mozzarella et basilic',
      price: '45',
    },
    {
      name: 'Pizza 4 Saisons',
      description: 'Quatre garnitures classiques',
      price: '60',
    },
    {
      name: 'Pizza Thon',
      description: 'Thon, olives et fromage',
      price: '55',
    },
    {
      name: 'Pizza Végétarienne',
      description: 'Légumes de saison et mozzarella',
      price: '50',
    },
  ],
  fried: [
    {
      name: 'Frites',
      description: 'Frites croustillantes',
      price: '15',
    },
    {
      name: 'Nuggets',
      description: 'Nuggets de poulet panés',
      price: '25',
    },
    {
      name: 'Onion Rings',
      description: "Anneaux d'oignon frits",
      price: '20',
    },
  ],
};

async function seedAdmin() {
  const phone = process.env.ADMIN_PHONE;
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const fullName = process.env.ADMIN_FULL_NAME ?? 'Snacky Admin';

  if (!phone || !email || !password) {
    console.warn(
      'Skipping admin seed: set ADMIN_PHONE, ADMIN_EMAIL, and ADMIN_PASSWORD in .env',
    );
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const normalizedEmail = email.toLowerCase();

  const existing =
    (await prisma.user.findUnique({ where: { email: normalizedEmail } })) ??
    (await prisma.user.findUnique({ where: { phone } }));

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        phone,
        email: normalizedEmail,
        passwordHash,
        fullName,
        role: UserRole.ADMIN,
      },
    });
  } else {
    await prisma.user.create({
      data: {
        phone,
        email: normalizedEmail,
        passwordHash,
        fullName,
        role: UserRole.ADMIN,
      },
    });
  }

  console.log(`Seeded ADMIN user ${normalizedEmail} (${phone})`);
}

async function seedDemoDriver() {
  const phone = process.env.DRIVER_PHONE ?? '+15550002222';
  const email = (process.env.DRIVER_EMAIL ?? 'livreur@snacky.local').toLowerCase();
  const password = process.env.DRIVER_PASSWORD ?? 'DriverPass123!';
  const fullName = process.env.DRIVER_FULL_NAME ?? 'Snacky Livreur';
  const commissionPercent = Number(process.env.DRIVER_COMMISSION_PERCENT ?? '20');

  const passwordHash = await bcrypt.hash(password, 12);

  const existing =
    (await prisma.user.findUnique({ where: { email } })) ??
    (await prisma.user.findUnique({ where: { phone } }));

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        phone,
        email,
        passwordHash,
        fullName,
        role: UserRole.LIVREUR,
        commissionPercent: new Prisma.Decimal(commissionPercent),
      },
    });
  } else {
    await prisma.user.create({
      data: {
        phone,
        email,
        passwordHash,
        fullName,
        role: UserRole.LIVREUR,
        commissionPercent: new Prisma.Decimal(commissionPercent),
      },
    });
  }

  console.log(
    `Seeded LIVREUR user ${email} (${phone}) commission=${commissionPercent}%`,
  );
}

async function upsertCategory(
  name: string,
  slug: string,
  sortOrder: number,
) {
  return prisma.category.upsert({
    where: { slug },
    update: { name, sortOrder, isActive: true },
    create: { name, slug, sortOrder, isActive: true },
  });
}

async function upsertMenuItem(
  categoryId: string,
  item: SeedMenuItem,
) {
  const existing = await prisma.menuItem.findFirst({
    where: { categoryId, name: item.name },
  });

  const data = {
    description: item.description,
    price: new Prisma.Decimal(item.price),
    imageUrl: null as string | null,
    isAvailable: true,
  };

  if (existing) {
    return prisma.menuItem.update({
      where: { id: existing.id },
      data,
    });
  }

  return prisma.menuItem.create({
    data: {
      name: item.name,
      categoryId,
      ...data,
    },
  });
}

type SeedOption = {
  name: string;
  priceDelta: string;
  sortOrder: number;
};

type SeedCategoryOptions = {
  sizes: SeedOption[];
  sauces: SeedOption[];
  extras: SeedOption[];
};

const SHARED_SANDWICH_TACOS_SIZES: SeedOption[] = [
  { name: 'Normal', priceDelta: '0', sortOrder: 1 },
  { name: 'XL', priceDelta: '10', sortOrder: 2 },
  { name: '2XL', priceDelta: '20', sortOrder: 3 },
];

const SHARED_SAUCES: SeedOption[] = [
  { name: 'Algérienne', priceDelta: '0', sortOrder: 1 },
  { name: 'Blanche', priceDelta: '0', sortOrder: 2 },
  { name: 'Ketchup', priceDelta: '0', sortOrder: 3 },
  { name: 'Mayonnaise', priceDelta: '0', sortOrder: 4 },
  { name: 'Harissa', priceDelta: '0', sortOrder: 5 },
];

/** Category-scoped options. Empty arrays = no options (e.g. drinks). */
const SEED_OPTIONS: Record<SeedCategorySlug, SeedCategoryOptions> = {
  sandwich: {
    sizes: SHARED_SANDWICH_TACOS_SIZES,
    sauces: SHARED_SAUCES,
    extras: [
      { name: 'Fromage', priceDelta: '5', sortOrder: 1 },
      { name: 'Œuf', priceDelta: '5', sortOrder: 2 },
      { name: 'Oignons', priceDelta: '2', sortOrder: 3 },
    ],
  },
  tacos: {
    sizes: SHARED_SANDWICH_TACOS_SIZES,
    sauces: SHARED_SAUCES,
    extras: [
      { name: 'Fromage', priceDelta: '5', sortOrder: 1 },
      { name: 'Viande sup', priceDelta: '15', sortOrder: 2 },
    ],
  },
  pizza: {
    sizes: [
      { name: 'Petite', priceDelta: '0', sortOrder: 1 },
      { name: 'Moyenne', priceDelta: '15', sortOrder: 2 },
      { name: 'Grande', priceDelta: '30', sortOrder: 3 },
    ],
    sauces: [],
    extras: [
      { name: 'Fromage', priceDelta: '10', sortOrder: 1 },
      { name: 'Champignons', priceDelta: '8', sortOrder: 2 },
    ],
  },
  pastichio: {
    sizes: [
      { name: 'Normal', priceDelta: '0', sortOrder: 1 },
      { name: 'Grande', priceDelta: '15', sortOrder: 2 },
    ],
    sauces: [],
    extras: [{ name: 'Fromage', priceDelta: '5', sortOrder: 1 }],
  },
  drinks: {
    sizes: [],
    sauces: [],
    extras: [],
  },
  fried: {
    sizes: [
      { name: 'Petite', priceDelta: '0', sortOrder: 1 },
      { name: 'Grande', priceDelta: '10', sortOrder: 2 },
    ],
    sauces: [],
    extras: [{ name: 'Cheese sauce', priceDelta: '5', sortOrder: 1 }],
  },
};

async function upsertOption(
  model: 'size' | 'sauce' | 'extra',
  categoryId: string,
  option: SeedOption,
) {
  const data = {
    priceDelta: new Prisma.Decimal(option.priceDelta),
    sortOrder: option.sortOrder,
    isActive: true,
  };

  if (model === 'size') {
    const existing = await prisma.size.findFirst({
      where: { categoryId, name: option.name },
    });
    if (existing) {
      return prisma.size.update({ where: { id: existing.id }, data });
    }
    return prisma.size.create({
      data: { name: option.name, categoryId, ...data },
    });
  }

  if (model === 'sauce') {
    const existing = await prisma.sauce.findFirst({
      where: { categoryId, name: option.name },
    });
    if (existing) {
      return prisma.sauce.update({ where: { id: existing.id }, data });
    }
    return prisma.sauce.create({
      data: { name: option.name, categoryId, ...data },
    });
  }

  const existing = await prisma.extra.findFirst({
    where: { categoryId, name: option.name },
  });
  if (existing) {
    return prisma.extra.update({ where: { id: existing.id }, data });
  }
  return prisma.extra.create({
    data: { name: option.name, categoryId, ...data },
  });
}

async function seedCategoryOptions(
  categories: Map<SeedCategorySlug, { id: string; slug: string }>,
) {
  for (const { slug } of SEED_CATEGORIES) {
    const category = categories.get(slug);
    if (!category) continue;

    const opts = SEED_OPTIONS[slug];
    const sizeNames = new Set(opts.sizes.map((o) => o.name));
    const sauceNames = new Set(opts.sauces.map((o) => o.name));
    const extraNames = new Set(opts.extras.map((o) => o.name));

    for (const size of opts.sizes) {
      await upsertOption('size', category.id, size);
    }
    for (const sauce of opts.sauces) {
      await upsertOption('sauce', category.id, sauce);
    }
    for (const extra of opts.extras) {
      await upsertOption('extra', category.id, extra);
    }

    // Remove stale options not in seed (idempotent catalog reset).
    const [existingSizes, existingSauces, existingExtras] = await Promise.all([
      prisma.size.findMany({
        where: { categoryId: category.id },
        select: { id: true, name: true },
      }),
      prisma.sauce.findMany({
        where: { categoryId: category.id },
        select: { id: true, name: true },
      }),
      prisma.extra.findMany({
        where: { categoryId: category.id },
        select: { id: true, name: true },
      }),
    ]);

    await Promise.all([
      prisma.size.deleteMany({
        where: {
          id: {
            in: existingSizes
              .filter((r) => !sizeNames.has(r.name))
              .map((r) => r.id),
          },
        },
      }),
      prisma.sauce.deleteMany({
        where: {
          id: {
            in: existingSauces
              .filter((r) => !sauceNames.has(r.name))
              .map((r) => r.id),
          },
        },
      }),
      prisma.extra.deleteMany({
        where: {
          id: {
            in: existingExtras
              .filter((r) => !extraNames.has(r.name))
              .map((r) => r.id),
          },
        },
      }),
    ]);
  }
}

async function seedCatalog() {
  const seedSlugs = SEED_CATEGORIES.map((c) => c.slug);

  const staleCategories = await prisma.category.findMany({
    where: { slug: { notIn: [...seedSlugs] } },
    select: { id: true },
  });

  if (staleCategories.length > 0) {
    const staleCategoryIds = staleCategories.map((c) => c.id);
    // Options cascade on category delete, but clear menu items first (Restrict).
    await prisma.menuItem.deleteMany({
      where: { categoryId: { in: staleCategoryIds } },
    });
    await prisma.category.deleteMany({
      where: { id: { in: staleCategoryIds } },
    });
  }

  const categories = new Map<SeedCategorySlug, { id: string; slug: string }>();

  for (const { name, slug, sortOrder } of SEED_CATEGORIES) {
    const category = await upsertCategory(name, slug, sortOrder);
    categories.set(slug, category);
  }

  const seededItemKeys = new Set<string>();

  for (const { slug } of SEED_CATEGORIES) {
    const category = categories.get(slug);
    if (!category) continue;

    for (const item of SEED_MENU_ITEMS[slug]) {
      await upsertMenuItem(category.id, item);
      seededItemKeys.add(`${category.id}:${item.name}`);
    }

    const itemsInCategory = await prisma.menuItem.findMany({
      where: { categoryId: category.id },
      select: { id: true, name: true },
    });

    const staleIds = itemsInCategory
      .filter((row) => !seededItemKeys.has(`${category.id}:${row.name}`))
      .map((row) => row.id);

    if (staleIds.length > 0) {
      await prisma.menuItem.deleteMany({ where: { id: { in: staleIds } } });
    }
  }

  return categories;
}

async function seedSampleOrders(
  itemsByName: Map<string, { id: string; price: Prisma.Decimal }>,
) {
  const sandwichPoulet = itemsByName.get('Sandwich Poulet');
  const cocaCola = itemsByName.get('Coca-Cola');
  const tacosViande = itemsByName.get('Tacos Viande');
  const frites = itemsByName.get('Frites');
  const pizzaMargherita = itemsByName.get('Pizza Margherita');

  if (sandwichPoulet && cocaCola) {
    const total = sandwichPoulet.price.add(cocaCola.price);
    await prisma.order.create({
      data: {
        type: OrderType.PICKUP,
        status: OrderStatus.PENDING,
        note: 'Sans oignons',
        total,
        items: {
          create: [
            {
              menuItemId: sandwichPoulet.id,
              quantity: 1,
              unitPrice: sandwichPoulet.price,
            },
            {
              menuItemId: cocaCola.id,
              quantity: 1,
              unitPrice: cocaCola.price,
            },
          ],
        },
      },
    });
  }

  if (tacosViande && frites && pizzaMargherita) {
    const total = tacosViande.price.add(frites.price).add(pizzaMargherita.price);
    await prisma.order.create({
      data: {
        type: OrderType.DINE_IN,
        status: OrderStatus.PREPARING,
        note: null,
        total,
        items: {
          create: [
            {
              menuItemId: tacosViande.id,
              quantity: 1,
              unitPrice: tacosViande.price,
            },
            {
              menuItemId: frites.id,
              quantity: 1,
              unitPrice: frites.price,
            },
            {
              menuItemId: pizzaMargherita.id,
              quantity: 1,
              unitPrice: pizzaMargherita.price,
            },
          ],
        },
      },
    });
  }
}

async function seedSampleReservations() {
  const inTwoHours = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const tomorrowEvening = new Date();
  tomorrowEvening.setDate(tomorrowEvening.getDate() + 1);
  tomorrowEvening.setHours(19, 0, 0, 0);

  await prisma.reservation.createMany({
    data: [
      {
        dateTime: inTwoHours,
        partySize: 2,
        status: ReservationStatus.PENDING,
        note: 'Window seat if possible',
      },
      {
        dateTime: tomorrowEvening,
        partySize: 4,
        status: ReservationStatus.CONFIRMED,
        note: 'Birthday celebration',
      },
    ],
  });
}

async function main() {
  await seedAdmin();
  await seedDemoDriver();

  // Clear transactional sample data first so catalog cleanup is FK-safe.
  await prisma.pushToken.deleteMany();
  await prisma.orderRating.deleteMany();
  await prisma.orderItemSauce.deleteMany();
  await prisma.orderItemExtra.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.reservation.deleteMany();

  const categories = await seedCatalog();
  await seedCategoryOptions(categories);

  const allItems = await prisma.menuItem.findMany({
    select: { id: true, name: true, price: true },
  });
  const itemsByName = new Map(
    allItems.map((item) => [item.name, { id: item.id, price: item.price }]),
  );

  await seedSampleOrders(itemsByName);
  await seedSampleReservations();

  await prisma.storeSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default' },
  });

  const initialDeliveryPlaces = [
    {
      id: 'place-fst',
      label: 'Devant Bab FST (Faculté des Sciences et Techniques)',
      sortOrder: 0,
    },
    {
      id: 'place-fp',
      label: 'Devant Bab FP (Faculté Polydisciplinaire)',
      sortOrder: 1,
    },
    {
      id: 'place-cite-u',
      label: 'Devant Bab Cité Universitaire principale',
      sortOrder: 2,
    },
    {
      id: 'place-feg',
      label: 'Devant Bab FEG',
      sortOrder: 3,
    },
    {
      id: 'place-ens',
      label: 'Devant Bab ENS',
      sortOrder: 4,
    },
  ] as const;

  for (const place of initialDeliveryPlaces) {
    await prisma.deliveryPlace.upsert({
      where: { id: place.id },
      update: {},
      create: {
        id: place.id,
        label: place.label,
        isActive: true,
        sortOrder: place.sortOrder,
      },
    });
  }

  const categoryCount = await prisma.category.count({
    where: { slug: { in: [...SEED_CATEGORIES.map((c) => c.slug)] } },
  });
  const itemCount = await prisma.menuItem.count();
  const [sizeCount, sauceCount, extraCount] = await Promise.all([
    prisma.size.count(),
    prisma.sauce.count(),
    prisma.extra.count(),
  ]);

  console.log(
    `Seeded ${categoryCount} categories, ${itemCount} menu items, ` +
      `${sizeCount} sizes, ${sauceCount} sauces, ${extraCount} extras, ` +
      `sample orders and reservations`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
