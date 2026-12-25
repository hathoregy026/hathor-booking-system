import { getServiceWorkerKillBootScript } from "@/lib/browser-cache-reset";

/** Inline boot: kill stale SW/cache, then hard-reload if /api/deploy-id disagrees with this page. */
export function getDeployBootScript(deployId: string): string {
  const swKill = getServiceWorkerKillBootScript();
  // The navigation entry exposes the live marker only on public responses.
  // Fall back to the existing uncached endpoint on reloads, restores, stale
  // HTML, private routes and browsers that omit the timing information.
  const checkNavigation = `try{var nav=performance.getEntriesByType("navigation")[0];if(nav&&nav.type==="navigate"&&nav.transferSize>0&&nav.responseStatus===200&&!nav.workerStart&&nav.serverTiming.some(function(m){return m.name==="hathor-deploy"&&m.description===pageId;}))return;}catch(e){}`;
  return `${swKill}(function(){try{var pageId=${JSON.stringify(deployId)};if(!pageId||pageId==="dev")return;${checkNavigation}fetch("/api/deploy-id?t="+Date.now(),{cache:"no-store",headers:{"x-hathor-page-deploy":pageId,"Accept":"application/json"}}).then(function(res){return res.json();}).then(function(data){if(!data||!data.id||data.id==="dev"||data.id===pageId)return;try{var g="hathor-reload-guard-"+data.id;if(sessionStorage.getItem(g)==="1")return;sessionStorage.setItem(g,"1");}catch(e){}var u=new URL(location.href);u.searchParams.set("_d",data.id);location.replace(u.toString());}).catch(function(){});}catch(e){}})();`;
}
