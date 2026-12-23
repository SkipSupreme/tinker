/** Where a browser made by Apple treats what a site has stored differently. */

/** Safari on a Mac, and every browser on an iPhone or iPad. */
const isWebKit = (): boolean => 'GestureEvent' in window;

/** Opened from the Home Screen or the Dock. */
const isInstalled = (): boolean => matchMedia('(display-mode: standalone)').matches;

/** It can't see what somebody did here in Safari. https://bugs.webkit.org/show_bug.cgi?id=181849 */
export const hasOwnStorage = (): boolean => isWebKit() && isInstalled();

/** It throws away what a site has stored when nobody has been there for seven days. https://bugs.webkit.org/show_bug.cgi?id=211775 */
export const forgetsInAWeek = (): boolean => isWebKit() && !isInstalled();
