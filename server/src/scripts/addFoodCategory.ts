import { connectDatabase, disconnectDatabase } from '../config/db';
import { logger } from '../config/logger';
import { CategoryModel } from '../modules/categories/category.model';
import { UserModel } from '../modules/users/user.model';

/**
 * Gives every existing account the plain "Food" category that new accounts now
 * start with (see `defaultCategories.ts`). Seeding only runs at sign-up, so
 * people who joined earlier would otherwise never get it.
 *
 * Insert-only and safe to run twice: an account that already has a "Food"
 * category in the Food group — active or archived — is left alone, so one that
 * someone archived on purpose does not come back.
 *
 * Dry run by default; pass --apply to write.
 *
 *   npm run backfill:food              # preview
 *   npm run backfill:food -- --apply   # write
 *   node dist/scripts/addFoodCategory.js --apply   # on a server without tsx
 */
async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  await connectDatabase();

  const users = await UserModel.find({}, { _id: 1 }).lean();
  let added = 0;
  let skipped = 0;

  for (const user of users) {
    const existing = await CategoryModel.exists({ userId: user._id, name: 'Food', group: 'Food' });
    if (existing) {
      skipped += 1;
      continue;
    }
    if (apply) {
      await CategoryModel.create({
        userId: user._id,
        name: 'Food',
        icon: 'food',
        group: 'Food',
        type: 'expense',
        color: 'food',
        isDefault: true,
        isActive: true,
        // Ahead of the rest of the Food group (whose first item is 0).
        sortOrder: -1,
      });
    }
    added += 1;
  }

  logger.info(
    { users: users.length, added, skipped, apply },
    apply ? 'Added the Food category' : 'Dry run: would add the Food category (pass --apply)',
  );
  await disconnectDatabase();
}

main().catch(async (error: unknown) => {
  logger.error({ err: error }, 'Food category backfill failed');
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
