export const projectToken = "phc_yNyZ3byjFbHvqfRmrX4YkAvn2TA7rgRzWvxupnE85jUw";
export const postHogStorageName = environment => `mainmatter.posthog.${environment}`;

export function clearPostHogStorage(environment) {
  const name = postHogStorageName(environment);
  const legacyTokenPrefix = `ph_${projectToken}`;

  for (const storageName of ["localStorage", "sessionStorage"]) {
    try {
      const storage = window[storageName];
      for (const key of Object.keys(storage)) {
        // The SDK's window ID lives under the persistence namespace but survives opt-out.
        if (
          key === name ||
          key === `__ph_opt_in_out_${projectToken}` ||
          key.startsWith(`ph_${name}`) ||
          key.startsWith(legacyTokenPrefix)
        ) {
          storage.removeItem(key);
        }
      }
    } catch {
      // Storage can be blocked by the browser.
    }
  }
}
