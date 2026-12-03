import assert from 'node:assert/strict';
import {
  createSession,
  deleteExpiredSessions,
  deleteGuestbookEntry,
  deleteLiveMessage,
  deleteSession,
  deleteWishlistReservation,
  ensureSchema,
  getLivePresenceSnapshot,
  getPostStats,
  getSession,
  guestbookCooldownRemaining,
  insertGuestbookEntry,
  insertLiveMessage,
  listGuestbookEntries,
  listLiveMessages,
  listWishlistReservations,
  liveChatCooldownRemaining,
  pingDatabase,
  pruneExpiredLivePresence,
  registerPostView,
  removeLivePresence,
  reserveWishlistItem,
  resolveThreadRoot,
  setPostReaction,
  sql,
  upsertLivePresence,
} from '../src/server/db';

async function waitForDatabase(): Promise<void> {
  for (let attempt = 1; attempt <= 30; attempt++) {
    try {
      await pingDatabase();
      return;
    } catch (error) {
      if (attempt === 30) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}

async function verifyDatabase(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL must be set to verify Postgres integration');
  }

  await waitForDatabase();

  // verify ensureSchema is idempotent
  await ensureSchema();
  await ensureSchema();

  const user = {
    githubId: 900001,
    login: 'ci-verifier',
    avatarUrl: 'https://avatars.githubusercontent.com/u/900001',
  };

  // sessions
  await createSession('ci-session-token', user);
  const loadedSession = await getSession('ci-session-token');
  assert.deepEqual(loadedSession, user);
  await deleteSession('ci-session-token');
  assert.equal(await getSession('ci-session-token'), null);
  await deleteExpiredSessions();

  // guestbook threads + cooldown + cascade delete
  const root = await insertGuestbookEntry('ci root message', user, '127.0.0.1', null);
  const reply = await insertGuestbookEntry('ci reply message', user, '127.0.0.1', root.id);
  assert.equal(await resolveThreadRoot(reply.id), root.id);
  assert.ok((await guestbookCooldownRemaining(user.githubId)) > 0);
  const entries = await listGuestbookEntries();
  const foundRoot = entries.find((entry) => entry.id === root.id);
  assert.equal(foundRoot?.replies.length, 1);
  assert.equal(await deleteGuestbookEntry(root.id), true);

  // wishlist reservation + duplicate conflict + cancel
  const reservation = await reserveWishlistItem(
    'fuji-xe5',
    null,
    user,
    'ci-cancel-token',
    '127.0.0.1'
  );
  assert.equal(reservation?.itemId, 'fuji-xe5');
  const duplicate = await reserveWishlistItem(
    'fuji-xe5',
    'other',
    null,
    'other-token',
    '127.0.0.2'
  );
  assert.equal(duplicate, null);
  const reservations = await listWishlistReservations();
  assert.ok(reservations.some((item) => item.itemId === 'fuji-xe5'));
  assert.equal(await deleteWishlistReservation('fuji-xe5'), true);

  // posts views & reactions
  await registerPostView('ci-post', '127.0.0.1');
  await setPostReaction('ci-post', '🔥', '127.0.0.1', true);
  const afterReact = await getPostStats('ci-post', '127.0.0.1');
  assert.equal(afterReact.views, 1);
  assert.equal(afterReact.reactions['🔥'], 1);
  assert.deepEqual(afterReact.reacted, ['🔥']);
  const afterUnreact = await setPostReaction('ci-post', '🔥', '127.0.0.1', false);
  assert.deepEqual(afterUnreact.reacted, []);

  // live presence + live chat messages
  await upsertLivePresence('ci-conn-1', 'ci-client-1', '/wishlist', user);
  const snapshot = await getLivePresenceSnapshot();
  assert.ok(
    snapshot.users.some(
      (online) => online.githubId === user.githubId && online.page === '/wishlist'
    )
  );
  await removeLivePresence('ci-conn-1');
  await pruneExpiredLivePresence();

  const liveMsg = await insertLiveMessage('ci live hello', user);
  assert.ok((await liveChatCooldownRemaining(user.githubId)) > 0);
  const liveFeed = await listLiveMessages();
  assert.ok(liveFeed.some((item) => item.id === liveMsg.id));
  assert.equal(await deleteLiveMessage(liveMsg.id), true);

  console.log('Postgres schema and queries verified');
}

try {
  await verifyDatabase();
} finally {
  await sql.end({ timeout: 5 });
}
