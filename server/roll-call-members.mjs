import { createHash } from 'node:crypto';

// The Events API identifies players by their in-game names across occurrences.
// Hash the normalized name before using it as a MongoDB document field.
export function memberKey(name) {
  return createHash('sha256').update(name.normalize('NFKC').trim().toLowerCase()).digest('hex');
}

export async function rememberSignup(db, gameName) {
  const name = gameName.trim().slice(0, 40);
  await db.collection('rollcallmembers').updateOne(
    { _id: memberKey(name) }, { $setOnInsert: { name }, $unset: { deleted: "" } }, { upsert: true },
  );
}
