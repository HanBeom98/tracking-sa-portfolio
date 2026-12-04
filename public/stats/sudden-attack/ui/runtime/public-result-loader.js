// Do not download result-only elements for visitors who have not started a search.
// Return null once ready so an already-loaded search keeps its synchronous setup.
export function createPublicResultLoader(load = () => import('../components/register-common.js?v=8356ebf4f682')) {
  let ready = false;
  let pending = null;
  return function loadResultComponents() {
    if (ready) return null;
    if (!pending) {
      pending = Promise.resolve().then(load).then(() => {
        ready = true;
      }).catch(error => {
        pending = null;
        throw error;
      });
    }
    return pending;
  };
}

export const loadPublicResultComponents = createPublicResultLoader();
