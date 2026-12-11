import { connectDatabase, disconnectDatabase } from '../config/db';
import { logger } from '../config/logger';
import { CategoryModel } from '../modules/categories/category.model';
import { UserModel } from '../modules/users/user.model';
import { flattenDefaults } from '../seed/defaultCategories';

/**
 * Starter categories added after launch. New accounts get them at sign-up (see
 * `defaultCategories.ts`); seeding only runs then, so this gives them to the
 * accounts that already existed.
 */
const ADDED: readonly { name: string; group: string }[] = [
  { name: 'Food', group: 'Food' },
  { name: 'Received money', group: 'Income' },
  { name: 'Paid back', group: 'Personal' },
];

/**
 * Insert-only and safe to run again: an account that already has a category of
 * that name in that group — active or archived — is left alone, so one someone
 * archived on purpose does not come back.
 *
 * Dry run by default; pass --apply to write.
 *
 *   npm run backfill:categories              # preview
 *   npm run backfill:categories -- --apply   # write
 *   node dist/scripts/addNewCategories.js --apply   # on a server without tsx
 */
async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const defaults = flattenDefaults();
  const rows = ADDED.map((wanted) => {
    const row = defaults.find((d) => d.name === wanted.name && d.group === wanted.group);
    if (!row) throw new Error(`${wanted.name} (${wanted.group}) is not in the defaults`);
    // Half a step ahead of whatever held this position before it was added, so
    // it lands where a new account would have it.
    return { ...row, sortOrder: row.sortOrder - 0.5 };
  });

  await connectDatabase();
  const users = await UserModel.find({}, { _id: 1 }).lean();
  const added: Record<string, number> = {};

  for (const user of users) {
    for (const row of rows) {
      const existing = await CategoryModel.exists({
        userId: user._id,
        name: row.name,
        group: row.group,
      });
      if (existing) continue;
      if (apply) await CategoryModel.create({ ...row, userId: user._id });
      added[row.name] = (added[row.name] ?? 0) + 1;
    }
  }

  logger.info(
    { users: users.length, added, apply },
    apply ? 'Added the new categories' : 'Dry run: would add these (pass --apply to write)',
  );
  await disconnectDatabase();
}

main().catch(async (error: unknown) => {
  logger.error({ err: error }, 'Category backfill failed');
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
