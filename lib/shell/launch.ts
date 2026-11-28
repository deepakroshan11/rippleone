/** Shared by the launch splash (client) and the root layout (server). */
export const LAUNCH_KEY = 'rippleone_launch_seen';

/**
 * Runs in <head> before the page paints. The splash plays only on a first visit to
 * the home page in this tab; otherwise (other pages, return visits, reduced motion)
 * it marks <html data-launch="off"> so CSS hides the splash from the first frame.
 */
export const LAUNCH_SCRIPT = `(function(){var d=document.documentElement;try{if(location.pathname!=='/'||sessionStorage.getItem('${LAUNCH_KEY}')||matchMedia('(prefers-reduced-motion: reduce)').matches){d.dataset.launch='off'}else{sessionStorage.setItem('${LAUNCH_KEY}','1')}}catch(e){d.dataset.launch='off'}})();`;
