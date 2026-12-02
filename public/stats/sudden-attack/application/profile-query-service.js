import { SaProfileCache } from './sa-profile-cache.js?v=f6218a4a87c9';

export class ProfileQueryService {
  constructor(profileService, profileCache = new SaProfileCache(), options = {}) {
    this.profileService = profileService;
    this.profileCache = profileCache;
    this.freshTtlMs = Number(options.freshTtlMs || 5 * 60 * 1000);
    this.memoryCache = new Map();
    this.pendingRequests = new Map();
    this.cacheVersions = new Map();
  }

  invalidatePlayerProfile(characterName, options = {}) {
    const cacheKey = this.profileCache.buildKey(characterName, options.scope);
    this.cacheVersions.set(cacheKey, (this.cacheVersions.get(cacheKey) || 0) + 1);
    // Keep a tombstone so a failed storage removal cannot revive the old entry.
    this.memoryCache.set(cacheKey, null);
    this.pendingRequests.delete(cacheKey);
    this.profileCache.remove(cacheKey);
  }

  getCachedEntry(cacheKey) {
    if (this.memoryCache.has(cacheKey)) return this.memoryCache.get(cacheKey);

    const storageCached = this.profileCache.get(cacheKey);
    if (storageCached) {
      this.memoryCache.set(cacheKey, storageCached);
    }
    return storageCached;
  }

  setCachedEntry(cacheKey, data, timestamp = Date.now()) {
    const entry = { data, timestamp };
    this.memoryCache.set(cacheKey, entry);
    this.profileCache.set(cacheKey, data, timestamp);
    return entry;
  }

  isFresh(timestamp) {
    return (Date.now() - Number(timestamp || 0)) < this.freshTtlMs;
  }

  async fetchDeduped(cacheKey, characterName, currentRankings = [], options = {}) {
    const { onPlayerReady, onRecentProfileReady, ...fetchOptions } = options;
    const notify = (listener, player) => {
      try { Promise.resolve(listener?.(player)).catch(() => {}); } catch { /* Preview consumers cannot alter a query. */ }
    };
    if (this.pendingRequests.has(cacheKey)) {
      console.log(`[ProfileQueryService] Reusing in-flight request for ${characterName}.`);
      const pending = this.pendingRequests.get(cacheKey);
      if (typeof onPlayerReady === 'function') {
        pending.listeners.add(onPlayerReady);
        if (pending.player) notify(onPlayerReady, pending.player);
      }
      if (typeof onRecentProfileReady === 'function') {
        pending.recentListeners.add(onRecentProfileReady);
        if (pending.recentProfile) notify(onRecentProfileReady, pending.recentProfile);
      }
      return pending.promise;
    }

    const pending = { listeners: new Set(), recentListeners: new Set(), player: null, recentProfile: null, promise: null };
    if (typeof onPlayerReady === 'function') pending.listeners.add(onPlayerReady);
    if (typeof onRecentProfileReady === 'function') pending.recentListeners.add(onRecentProfileReady);
    let resolveRequest, rejectRequest;
    pending.promise = new Promise((resolve, reject) => { resolveRequest = resolve; rejectRequest = reject; })
      .finally(() => {
        if (this.pendingRequests.get(cacheKey) === pending) this.pendingRequests.delete(cacheKey);
        pending.listeners.clear();
        pending.recentListeners.clear();
      });
    this.pendingRequests.set(cacheKey, pending);
    try {
      Promise.resolve(this.profileService.fetchFreshData(characterName, currentRankings, {
        ...fetchOptions,
        onPlayerReady: player => {
          if (this.pendingRequests.get(cacheKey) !== pending) return;
          pending.player = player;
          for (const listener of pending.listeners) notify(listener, player);
        },
        onRecentProfileReady: typeof onRecentProfileReady === 'function' ? profile => {
          if (this.pendingRequests.get(cacheKey) !== pending) return;
          pending.recentProfile = { ...profile, querySource: 'network' };
          for (const listener of pending.recentListeners) notify(listener, pending.recentProfile);
        } : undefined
      })).then(resolveRequest, rejectRequest);
    } catch (error) { rejectRequest(error); }
    return pending.promise;
  }

  async getFullPlayerProfile(characterName, currentRankings = [], onUpdate = null, options = {}) {
    if (options.forceRefresh) {
      this.invalidatePlayerProfile(characterName, options);
    }
    const { forceRefresh, onQueryState, onPlayerReady, onRecentProfileReady, ...fetchOptions } = options;
    const notify = (source, revalidating = false) => {
      try { onQueryState?.({ source, revalidating }); } catch { /* Observers cannot change a query. */ }
    };
    const cacheKey = this.profileCache.buildKey(characterName, options.scope);
    const version = this.cacheVersions.get(cacheKey) || 0;
    const isCurrent = () => (this.cacheVersions.get(cacheKey) || 0) === version;
    const cached = this.getCachedEntry(cacheKey);

    if (cached) {
      if (this.isFresh(cached.timestamp)) {
        notify('fresh_cache');
        console.log(`[ProfileQueryService] Fresh cache hit for ${characterName}. Skipping revalidation.`);
        return { ...cached.data, isStale: false, cacheTime: cached.timestamp, querySource: 'fresh_cache' };
      }

      console.log(`[ProfileQueryService] Cache hit for ${characterName}. Returning stale data and revalidating.`);
      notify('stale_cache', true);

      this.fetchDeduped(cacheKey, characterName, currentRankings, fetchOptions).then((freshData) => {
        if (!isCurrent()) return;
        const updated = this.setCachedEntry(cacheKey, freshData);
        if (onUpdate) {
          const changed = JSON.stringify(freshData) !== JSON.stringify(cached.data);
          console.log(`[ProfileQueryService] Background revalidation completed for ${characterName}.`);
          onUpdate({ ...freshData, isStale: false, cacheTime: updated.timestamp, querySource: 'network' }, { changed });
        }
      }).catch((err) => {
        if (!isCurrent()) return;
        console.warn('[ProfileQueryService] Background revalidation failed:', err);
        if (onUpdate) onUpdate(null, { error: err });
      });

      return { ...cached.data, isStale: true, cacheTime: cached.timestamp, querySource: 'stale_cache' };
    }

    let freshData;
    notify('network');
    try {
      freshData = await this.fetchDeduped(cacheKey, characterName, currentRankings, {
        ...fetchOptions,
        onPlayerReady: player => { if (isCurrent()) onPlayerReady?.(player); },
        onRecentProfileReady: typeof onRecentProfileReady === 'function'
          ? profile => { if (isCurrent()) onRecentProfileReady(profile); } : undefined
      });
    } catch (error) {
      if (isCurrent()) throw error;
    }
    // A refresh supersedes earlier requests, including their failures and cache writes.
    if (!isCurrent()) {
      return this.getFullPlayerProfile(characterName, currentRankings, onUpdate, { ...fetchOptions, onQueryState, onPlayerReady, onRecentProfileReady });
    }
    const cachedEntry = this.setCachedEntry(cacheKey, freshData);
    return { ...freshData, isStale: false, cacheTime: cachedEntry.timestamp, querySource: 'network' };
  }
}
