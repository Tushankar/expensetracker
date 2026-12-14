import { connectDatabase, disconnectDatabase } from '../config/db';
import { logger } from '../config/logger';
import { backfillNewCategories } from '../seed/backfillCategories';

/**
 * Gives existing accounts the starter categories added after launch. The server
 * also does this on every boot, so this script is only for previewing it.
 *
 * Dry run by default; pass --apply to write.
 *
 *   npm run backfill:categories              # preview
 *   npm run backfill:categories -- --apply   # write
 *   node dist/scripts/addNewCategories.js --apply   # on a server without tsx
 */
async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  await connectDatabase();
  const added = await backfillNewCategories(apply);
  logger.info({ added, apply }, apply ? 'Category backfill done' : 'Dry run (pass --apply to write)');
  await disconnectDatabase();
}

main().catch(async (error: unknown) => {
  logger.error({ err: error }, 'Category backfill failed');
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
