/**
 * Runs in <head> before the page paints (see app/layout.tsx). The launch splash plays
 * on every full load of the home page, reloads included. Other pages and reduced
 * motion get <html data-launch="off">, so CSS hides the splash from the first frame.
 * Moving around inside the app doesn't replay it: the splash sets the same flag
 * when it finishes, and client-side navigation keeps it.
 */
export const LAUNCH_SCRIPT = `(function(){var d=document.documentElement;try{if(location.pathname!=='/'||matchMedia('(prefers-reduced-motion: reduce)').matches){d.dataset.launch='off'}}catch(e){d.dataset.launch='off'}})();`;
