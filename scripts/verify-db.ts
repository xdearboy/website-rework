import assert from 'node:assert/strict';
import {
  createSession,
  deleteExpiredSessions,
  deleteGuestbookEntry,
  deleteLiveMessage,
  deleteSession,
  deleteWishlistReservation,
  ensureSchema,
  findExistingTrackIds,
  getLivePresenceSnapshot,
  getMusicSnapshot,
  getPostStats,
  getSession,
  guestbookCooldownRemaining,
  insertGuestbookEntry,
  insertLiveMessage,
  listAllGeniusAlbums,
  listAllGeniusSongs,
  listGuestbookEntries,
  listLikedMusicTracks,
  listLiveMessages,
  listTrackIdsMissingYmCredits,
  listWishlistReservations,
  liveChatCooldownRemaining,
  pingDatabase,
  pruneExpiredLivePresence,
  registerPostView,
  removeLivePresence,
  replaceMusicLikes,
  reserveWishlistItem,
  resolveThreadRoot,
  saveTrackYmCredits,
  setPostReaction,
  sql,
  tryAcquireMusicSyncLock,
  updateMusicSnapshotProgress,
  upsertGeniusAlbum,
  upsertGeniusSong,
  upsertLivePresence,
  upsertMusicTracksBatch,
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

  // music tables, lock & caches
  assert.equal(await tryAcquireMusicSyncLock('ci-test'), true);
  assert.equal(await tryAcquireMusicSyncLock('ci-test-2'), false);
  await upsertMusicTracksBatch([
    {
      trackId: 'ci-track-1',
      title: 'CI Track',
      artists: ['CI Artist'],
      albumId: 'ci-album-1',
      albumTitle: 'CI Album',
      albumTrackCount: 1,
      year: 2025,
      genre: 'rusrap',
      durationMs: 180000,
      labels: ['CI Label'],
      explicit: false,
      available: true,
      hasClip: false,
      version: null,
    },
  ]);
  await replaceMusicLikes([
    { trackId: 'ci-track-1', likedAt: '2025-01-01T00:00:00Z', position: 0 },
  ]);
  assert.ok((await findExistingTrackIds(['ci-track-1'])).has('ci-track-1'));
  assert.ok((await listTrackIdsMissingYmCredits(10)).includes('ci-track-1'));
  await saveTrackYmCredits('ci-track-1', { 'Автор музыки': ['CI Producer'] });
  const likedTracks = await listLikedMusicTracks();
  assert.ok(likedTracks.some((t) => t.trackId === 'ci-track-1'));
  await upsertGeniusAlbum({
    ymAlbumId: 'ci-album-1',
    geniusAlbumId: 999,
    notFound: false,
    data: { name: 'CI Album', performanceGroups: { Artwork: ['CI Designer'] }, tracks: [] },
  });
  await upsertGeniusSong({
    ymTrackId: 'ci-track-1',
    geniusSongId: 888,
    notFound: false,
    data: { producers: ['CI Prod'], customPerformances: { 'Mixing Engineer': ['CI Mixer'] } },
  });
  assert.ok((await listAllGeniusAlbums()).has('ci-album-1'));
  assert.ok((await listAllGeniusSongs()).has('ci-track-1'));
  await updateMusicSnapshotProgress({
    state: 'idle',
    stage: 'done',
    libraryRevision: 1,
    analysis: null,
    markSynced: true,
  });
  const snap = await getMusicSnapshot();
  assert.equal(snap.libraryRevision, 1);
  await sql`DELETE FROM music_likes WHERE track_id = 'ci-track-1'`;
  await sql`DELETE FROM music_tracks WHERE track_id = 'ci-track-1'`;
  await sql`DELETE FROM music_genius_albums WHERE ym_album_id = 'ci-album-1'`;
  await sql`DELETE FROM music_genius_songs WHERE ym_track_id = 'ci-track-1'`;
  await sql`DELETE FROM music_snapshots WHERE id = 'owner'`;

  console.log('Postgres schema and queries verified');
}

try {
  await verifyDatabase();
} finally {
  await sql.end({ timeout: 5 });
}
