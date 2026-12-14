import { logger } from '../config/logger';
import { CategoryModel } from '../modules/categories/category.model';
import { UserModel } from '../modules/users/user.model';

import { flattenDefaults } from './defaultCategories';

/**
 * Starter categories added after launch. New accounts get them at sign-up (see
 * `defaultCategories.ts`); seeding only runs then, so this gives them to the
 * accounts that already existed.
 *
 * `sortOrder` places a row between the ones an older account already has, when
 * "half a step ahead of its new position" would land it in the wrong place.
 */
const ADDED: readonly { name: string; group: string; sortOrder?: number }[] = [
  { name: 'Food', group: 'Food' },
  { name: 'Received money', group: 'Income' },
  { name: 'Paid back', group: 'Personal' },
  // Right after Salary (1100) on an older account, ahead of Business (1101).
  { name: 'From Family', group: 'Income', sortOrder: 1100.3 },
  { name: 'Pocket Money', group: 'Income', sortOrder: 1100.6 },
];

/**
 * Insert-only and safe to run again: an account that already has a category of
 * that name in that group — active or archived — is left alone, so one someone
 * archived on purpose does not come back.
 *
 * One `distinct` per row rather than a query per user per row, so running it at
 * every boot costs a handful of reads.
 */
export async function backfillNewCategories(apply: boolean): Promise<Record<string, number>> {
  const defaults = flattenDefaults();
  const rows = ADDED.map((wanted) => {
    const row = defaults.find((d) => d.name === wanted.name && d.group === wanted.group);
    if (!row) throw new Error(`${wanted.name} (${wanted.group}) is not in the defaults`);
    return { ...row, sortOrder: wanted.sortOrder ?? row.sortOrder - 0.5 };
  });

  const users = await UserModel.find({ seededAt: { $exists: true } }, { _id: 1 }).lean();
  const added: Record<string, number> = {};

  for (const row of rows) {
    const having = new Set(
      (await CategoryModel.distinct('userId', { name: row.name, group: row.group })).map(String),
    );
    const missing = users.filter((user) => !having.has(String(user._id)));
    if (missing.length === 0) continue;

    added[row.name] = missing.length;
    if (apply) {
      await CategoryModel.insertMany(
        missing.map((user) => ({ ...row, userId: user._id })),
        { ordered: false },
      );
    }
  }

  if (Object.keys(added).length > 0) {
    logger.info({ users: users.length, added, apply }, apply ? 'added new starter categories' : 'dry run: would add starter categories');
  }
  return added;
}
