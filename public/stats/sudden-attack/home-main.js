import { createSaApplication } from './application/sa-app-composition.js?v=a6cb9df74af4';
import { resolvePublicSearchError } from './application/search-error-messages.js?v=f144a1023de0';
import { updateSwrUI, saveSearch, renderRecentSearches, renderFavoriteSearches, toggleFavoriteSearch, isFavoriteSearch, renderFavoriteSearchButton, clearRecentSearches, removeFavoriteSearch } from './ui/utils/ui-helpers.js?v=aa6fb8c07fa4';
import { createPublicSearchView } from './ui/runtime/public-search-view.js?v=84b1233f0d45';
import { initPublicSearchHistory } from './ui/runtime/public-search-history.js?v=f4b9537b9b92';
import { createViewRequestTracker } from './ui/runtime/view-request-tracker.js?v=aaecae213a30';
import { createSearchMeasurement } from './ui/runtime/search-measurement.js?v=7fbbf02f4af2';
import { createActionMeasurement } from './ui/runtime/action-measurement.js?v=7e8a332ee53e';
import { loadPublicResultComponents } from './ui/runtime/public-result-loader.js?v=2a5ce2f06283';
import { createShareCardController, createShareCardModel } from './ui/share-card.js?v=60636e96cb06';
import { recordOperation, requestFailureCode } from '../../shared/http-request.js?v=ec5d6ef2cc66';

import './ui/runtime/compact-search-controller.js?v=de48542e254d';

const { pageUseCases } = createSaApplication();
const actionMeasurement = createActionMeasurement({ windowRef: window,
  getAnalytics: () => window.trackingSaProductAnalytics });

const searchInput = document.getElementById('characterName');
const searchBtn = document.getElementById('searchBtn');
const refreshBtn = document.getElementById('refreshBtn');
const compareBtn = document.getElementById('compareBtn');
const favoriteBtn = document.getElementById('favoriteBtn');
const resetBtn = document.getElementById('resetSearchBtn');
const loading = document.getElementById('loading');
const loadingText = document.getElementById('loadingText');
const recentSearchesContainer = document.getElementById('recentSearches');
const favoriteSearchesContainer = document.getElementById('favoriteSearches');
const searchGuide = document.getElementById('searchGuide');
const profileSection = document.getElementById('playerProfile');
const statsSection = document.getElementById('statsSummary');
const historySection = document.getElementById('matchHistory');
const swrStatus = document.getElementById('swrStatus');
const resultsShell = document.getElementById('resultsShell');
const resultsMeta = document.getElementById('resultsMeta');
const shareCardController = createShareCardController({
  startMeasurement: actionMeasurement.startShare,
  panel: document.getElementById('shareCardPanel'),
  preview: document.getElementById('shareCardPreview'),
  shareButton: document.getElementById('shareCardBtn'),
  copyButton: document.getElementById('copyResultLinkBtn'),
  downloadButton: document.getElementById('downloadShareImageBtn'),
  status: document.getElementById('shareCardStatus'),
  profileImageInput: document.getElementById('shareProfileImageInput'),
  resetProfileImageButton: document.getElementById('resetShareProfileImageBtn'),
  profileAdjustments: document.getElementById('shareProfileAdjustments'),
  profileZoomInput: document.getElementById('shareProfileZoom'),
  profileZoomValue: document.getElementById('shareProfileZoomValue'),
  resetProfilePositionButton: document.getElementById('resetShareProfilePositionBtn')
});

const vsModal = document.getElementById('vsModal');
const vsTargetName = document.getElementById('vsTargetName');
const startVsBtn = document.getElementById('startVsBtn');
const closeVsModalBtn = document.getElementById('closeVsModalBtn');
const vsFeedback = document.getElementById('vsFeedback');

let currentRankings = [];
let primaryUserData = null;
let activeSeasonMode = 'current';
let activeMatchCategory = 'all';
let isSearching = false;
let isComparing = false;
const viewRequests = createViewRequestTracker();
const searchMeasurement = createSearchMeasurement({ windowRef: window, documentRef: document,
  getAnalytics: () => window.trackingSaProductAnalytics });
const STORAGE_KEY = 'sa_recent_searches';
const FAVORITES_STORAGE_KEY = 'sa_favorite_searches';

const view = createPublicSearchView({
  elements: {
    searchInput,
    searchBtn,
    refreshBtn,
    compareBtn,
    favoriteBtn,
    resetBtn,
    loading,
    loadingText,
    recentSearchesContainer,
    favoriteSearchesContainer,
    searchGuide,
    profileSection,
    statsSection,
    historySection,
    swrStatus,
    resultsShell,
    resultsMeta
  },
  getPrimaryUserData: () => primaryUserData,
  getActiveSeasonMode: () => activeSeasonMode,
  setActiveSeasonMode: (mode) => {
    activeSeasonMode = mode;
  },
  getActiveMatchCategory: () => activeMatchCategory,
  onMatchCategoryChange: async (category) => {
    if (!primaryUserData?.player) return;
    const profile = primaryUserData;
    const isCurrent = viewRequests.capture();
    if (category !== 'all' && !profile.matchCategoryViews?.[category]) {
      const categoryView = await pageUseCases.loadPublicMatchCategory(profile.player, category);
      if (!isCurrent() || primaryUserData !== profile) return null;
      profile.matchCategoryViews = {
        ...(profile.matchCategoryViews || {}),
        [category]: categoryView
      };
    }
    if (!isCurrent() || primaryUserData !== profile) return null;
    activeSeasonMode = 'current';
    activeMatchCategory = category;
    return profile;
  },
  onLoadMoreMatches: async (category, currentMatches) => {
    if (!primaryUserData?.player || !currentMatches?.length) return { matches: [], hasMore: false };
    const oldest = currentMatches.reduce((value, match) => {
      const timestamp = new Date(match?.matchDate).getTime();
      return Number.isNaN(timestamp) ? value : Math.min(value, timestamp);
    }, Number.POSITIVE_INFINITY);
    if (!Number.isFinite(oldest)) return { matches: [], hasMore: false };
    return pageUseCases.loadOlderPublicMatches(primaryUserData.player, category, new Date(oldest).toISOString());
  },
  loadPlayerActivity: (player, onProgress) => pageUseCases.loadPlayerActivity(player, onProgress),
  loadPlayerActivityDay: (player, matches, dateKey) => pageUseCases.loadPlayerActivityDay(player, matches, dateKey),
  syncFavoriteButton,
  onProfileRendered: (profile, summaryElement) => searchMeasurement.rendered(profile.querySource, summaryElement),
  onShareProfileChange: (profile, profileView) => {
    shareCardController.render(profile
      ? createShareCardModel(profile, profileView, window.location.href)
      : null);
  },
  onExitVs: () => {
    if (!view.restoreProfile()) return;
    viewRequests.invalidate();
    actionMeasurement.cancelVs();
    isComparing = false;
    view.setSearchPending(false);
    view.finishLoading();
  },
  onSeasonChange: () => {
    if (primaryUserData) view.renderProfile(primaryUserData);
  }
});

function renderSearchCollections() {
  renderRecentSearches(recentSearchesContainer, STORAGE_KEY, (name) => handleSearch(name, false, false, 'recent'), () => {
    clearRecentSearches(STORAGE_KEY);
    renderSearchCollections();
  }, '최근 검색한 플레이어가 없습니다.');
  renderFavoriteSearches(
    favoriteSearchesContainer,
    FAVORITES_STORAGE_KEY,
    (name) => handleSearch(name, false, false, 'favorite'),
    (name) => {
      const wasFavorite = isFavoriteSearch(FAVORITES_STORAGE_KEY, name);
      removeFavoriteSearch(FAVORITES_STORAGE_KEY, name);
      renderSearchCollections();
      if (primaryUserData?.player?.nickname === name) syncFavoriteButton(name);
      actionMeasurement.favoriteChanged('favorite_chip', wasFavorite, isFavoriteSearch(FAVORITES_STORAGE_KEY, name));
    },
    (name) => {
      runFavoriteVsCompare(name);
    },
    '즐겨찾기에 추가한 플레이어가 없습니다.'
  );
  view.updateSearchGuide();
}

async function handleSearch(nameOverride = null, skipHistory = false, forceRefresh = false, entryPoint = 'in_page') {
  const name = (nameOverride || searchInput.value).trim();
  if (!name) return;
  if (!vsModal.classList.contains('hidden')) closeVsModal(false);
  setVsPending(false);
  vsTargetName.value = '';
  clearVsFeedback();
  const startedAt = Date.now();
  let outcome = 'OK';
  const isCurrent = viewRequests.start();
  actionMeasurement.supersedeVs();
  const measurement = searchMeasurement.start(entryPoint, isCurrent);
  let freshProfile = null;
  let recentProfile = null;
  let revalidationFailed = false;
  primaryUserData = null;
  if (nameOverride) searchInput.value = name;
  activeSeasonMode = 'current';
  activeMatchCategory = 'all';
  isSearching = true;
  isComparing = false;
  view.setSearchPending(true);

  try {
    view.showLoading(name);
    updateSwrUI(swrStatus, 'hide');

    if (!skipHistory) {
      const newUrl = new URL(window.location);
      newUrl.searchParams.set('n', name);
      window.history.pushState({ name }, '', newUrl);
    }

    const componentsReady = loadPublicResultComponents();
    if (componentsReady) {
      await componentsReady;
      if (!isCurrent()) return;
    }

    const onFreshData = (fresh, update = {}) => {
      if (!isCurrent()) return;
      view.finishLoading();
      if (update.error) {
        revalidationFailed = true;
        updateSwrUI(swrStatus, 'error');
        measurement.revalidated(update.error);
        return;
      }
      freshProfile = fresh;
      primaryUserData = fresh;
      view.renderProfile(fresh);
      updateSwrUI(swrStatus, 'fresh');
      measurement.revalidated();
    };

    const result = await pageUseCases.loadPlayerProfile(name, currentRankings, onFreshData,
      { scope: 'public', forceRefresh, onQueryState: measurement.queryState,
        onPlayerReady: player => {
          if (isCurrent() && !primaryUserData && !freshProfile && !recentProfile) view.renderPlayerPreview(player);
        },
        onRecentProfileReady: profile => {
          if (!isCurrent() || primaryUserData || freshProfile) return;
          recentProfile = profile;
          view.renderProfile(profile);
        }
      });
    if (!isCurrent()) return;
    const profile = freshProfile || result;
    primaryUserData = profile;
    saveSearch(STORAGE_KEY, profile.player.nickname);
    renderSearchCollections();
    syncFavoriteButton(profile.player.nickname);
    if (freshProfile) return;
    view.renderProfile(profile);

    if (result.isStale) {
      view.finishLoading();
      updateSwrUI(swrStatus, revalidationFailed ? 'error' : 'stale', result.cacheTime);
    } else {
      view.finishLoading();
      updateSwrUI(swrStatus, 'hide');
      measurement.complete();
    }

  } catch (error) {
    if (!isCurrent()) return;
    primaryUserData = null;
    view.showSearchError(resolvePublicSearchError(error));
    outcome = requestFailureCode(error);
    measurement.fail(error);
  } finally {
    if (isCurrent()) {
      recordOperation('public_search', { code: outcome, durationMs: Date.now() - startedAt });
      isSearching = false;
      view.setSearchPending(false);
    }
  }
}

async function handleRefresh() {
  if (!primaryUserData || isSearching) return;
  pageUseCases.invalidatePublicMatchCategories(primaryUserData.player.ouid);
  await handleSearch(primaryUserData.player.nickname, true, true, 'refresh');
}

function syncFavoriteButton(name) {
  if (!favoriteBtn || !name) return;
  renderFavoriteSearchButton(favoriteBtn, isFavoriteSearch(FAVORITES_STORAGE_KEY, name));
}

function handleCompareClick() {
  if (!primaryUserData || isComparing) return;
  openVsModal();
}

function clearVsFeedback() {
  if (vsFeedback) { vsFeedback.textContent = ''; vsFeedback.hidden = true; }
  vsTargetName.removeAttribute('aria-invalid');
}

function showVsError(error) {
  const detail = typeof error === 'string' ? { title: error, message: '' } : resolvePublicSearchError(error);
  if (vsFeedback) {
    vsFeedback.setAttribute('role', 'alert');
    vsFeedback.textContent = `${detail.title} ${detail.message}`.trim();
    vsFeedback.hidden = false;
  }
  vsTargetName.setAttribute('aria-invalid', 'true');
}

function setVsPending(pending) {
  vsTargetName.disabled = pending;
  startVsBtn.disabled = pending;
  startVsBtn.textContent = pending ? '비교 중…' : '비교 시작';
  vsModal.setAttribute('aria-busy', String(pending));
  if (pending && vsFeedback) {
    vsFeedback.setAttribute('role', 'status');
    vsFeedback.textContent = `${vsTargetName.value.trim()}님의 전적을 불러오는 중입니다. 닫기로 취소할 수 있습니다.`;
    vsFeedback.hidden = false;
  }
}

async function executeVsMode() {
  return compareWithPlayer(vsTargetName.value.trim(), 'modal');
}

async function runFavoriteVsCompare(targetName) {
  if (!primaryUserData || isSearching || isComparing || !targetName) return;
  vsTargetName.value = targetName;
  openVsModal();
  return compareWithPlayer(targetName, 'favorite_chip');
}

async function compareWithPlayer(targetName, source) {
  if (!primaryUserData || isSearching || isComparing) return;
  clearVsFeedback();
  if (!targetName) {
    showVsError('비교할 닉네임을 입력해 주세요.');
    vsTargetName.focus();
    return;
  }
  if (primaryUserData.player.nickname.toLowerCase() === targetName.toLowerCase()) {
    showVsError('자기 자신과는 비교할 수 없습니다. 다른 닉네임을 입력해 주세요.');
    vsTargetName.focus();
    return;
  }
  const primary = primaryUserData;
  searchMeasurement.supersede();
  const isCurrent = viewRequests.start();
  const measurement = actionMeasurement.startVs(source, isCurrent);
  view.invalidatePendingMatches({ restoreControls: true });
  isComparing = true;
  view.setSearchPending(true);
  setVsPending(true);
  updateSwrUI(swrStatus, 'hide');
  let focusTarget = false;
  try {
    const targetData = await pageUseCases.loadPlayerProfile(targetName, currentRankings, null, { scope: 'public' });
    if (!isCurrent()) return;
    if (primary.player.ouid && primary.player.ouid === targetData.player.ouid) {
      measurement.samePlayer();
      showVsError('자기 자신과는 비교할 수 없습니다. 다른 닉네임을 입력해 주세요.');
      focusTarget = true;
      return;
    }
    closeVsModal(false);
    view.renderVs(primary, targetData);
    measurement.success(targetData.querySource);
  } catch (error) {
    if (!isCurrent()) return;
    measurement.fail(error);
    if (vsModal.classList.contains('hidden')) openVsModal();
    showVsError(error);
    focusTarget = true;
  } finally {
    if (isCurrent()) {
      isComparing = false;
      setVsPending(false);
      view.setSearchPending(false);
      view.finishLoading();
      if (focusTarget) vsTargetName.focus();
    }
  }
}

let vsReturnFocus = null;
function openVsModal() {
  vsReturnFocus = document.activeElement || compareBtn;
  clearVsFeedback();
  vsModal.classList.remove('hidden');
  requestAnimationFrame(() => { if (!vsModal.classList.contains('hidden')) vsTargetName.focus(); });
}

function closeVsModal(cancelPending = true) {
  if (cancelPending && isComparing) {
    viewRequests.invalidate();
    actionMeasurement.cancelVs();
    isComparing = false;
    setVsPending(false);
    view.setSearchPending(false);
    view.finishLoading();
  }
  if (cancelPending) setVsPending(false);
  vsModal.classList.add('hidden');
  (vsReturnFocus || compareBtn)?.focus?.({ preventScroll: true });
}

function resetToDefaultState() {
  searchMeasurement.cancel();
  actionMeasurement.cancelVs();
  viewRequests.invalidate();
  isSearching = false;
  isComparing = false;
  primaryUserData = null;
  activeSeasonMode = 'current';
  activeMatchCategory = 'all';
  updateSwrUI(swrStatus, 'hide');
  view.setSearchPending(false);
  view.reset();
  closeVsModal();
  vsTargetName.value = '';
  clearVsFeedback();
}

function resetSearchState(pushHistory = true) {
  resetToDefaultState();
  if (pushHistory) {
    const newUrl = new URL(window.location);
    newUrl.searchParams.delete('n');
    window.history.pushState({}, '', newUrl);
  }
  searchInput.focus();
}

searchBtn.addEventListener('click', () => handleSearch(null, false, false, 'input_button'));
refreshBtn.addEventListener('click', () => handleRefresh());
compareBtn.addEventListener('click', () => handleCompareClick());
resetBtn?.addEventListener('click', () => resetSearchState());
searchInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') handleSearch(null, false, false, 'input_enter');
});
favoriteBtn?.addEventListener('click', () => {
  const nickname = primaryUserData?.player?.nickname;
  if (!nickname) return;
  const wasFavorite = isFavoriteSearch(FAVORITES_STORAGE_KEY, nickname);
  toggleFavoriteSearch(FAVORITES_STORAGE_KEY, nickname);
  syncFavoriteButton(nickname);
  renderSearchCollections();
  actionMeasurement.favoriteChanged('result_button', wasFavorite, isFavoriteSearch(FAVORITES_STORAGE_KEY, nickname));
});
vsTargetName.addEventListener('input', () => { if (!isComparing) clearVsFeedback(); });
startVsBtn.addEventListener('click', () => executeVsMode());
vsTargetName.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') executeVsMode();
});
closeVsModalBtn.addEventListener('click', () => closeVsModal());
vsModal.addEventListener('click', (event) => {
  if (event.target === vsModal) closeVsModal();
});
window.addEventListener('keydown', (event) => {
  if (vsModal.classList.contains('hidden')) return;
  if (event.key === 'Escape') {
    closeVsModal();
    event.preventDefault?.();
  } else if (event.key === 'Tab') {
    const controls = [...vsModal.querySelectorAll('input, button')].filter(control => !control.disabled);
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first?.focus();
    }
  }
});

const warmResultComponents = () => { loadPublicResultComponents()?.catch(() => {}); };
searchInput.addEventListener('focus', warmResultComponents);
searchInput.addEventListener('pointerenter', warmResultComponents);
searchBtn.addEventListener('pointerenter', warmResultComponents);
recentSearchesContainer?.addEventListener('pointerenter', warmResultComponents);
favoriteSearchesContainer?.addEventListener('pointerenter', warmResultComponents);

renderSearchCollections();
initPublicSearchHistory({ handleSearch, resetSearchState });
