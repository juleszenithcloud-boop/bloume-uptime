export const dynamic = "force-dynamic";
/** Embeddable widget: <div id="bloume-status"></div><script src="https://HOST/api/public/widget/SLUG" async></script> */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const origin = new URL(req.url).origin;
  const js = `(function(){var el=document.getElementById("bloume-status");if(!el)return;var S=${JSON.stringify(slug)},O=${JSON.stringify(origin)};
fetch(O+"/api/public/status/"+S).then(function(r){return r.json()}).then(function(d){
var m={operational:["All systems operational","#3ecf8e"],degraded:["Partial disruption","#f5a524"],outage:["Major outage","#f31260"],maintenance:["Maintenance","#7c83ff"]}[d.overall]||["Unknown","#8a8f98"];
var a=document.createElement("a");a.href=O+"/status/"+S;a.target="_blank";a.rel="noopener";
a.style.cssText="display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border:1px solid #2a2b31;border-radius:999px;font:500 13px system-ui,sans-serif;color:inherit;text-decoration:none";
a.innerHTML='<span style="width:8px;height:8px;border-radius:50%;background:'+m[1]+'"></span>'+m[0];el.appendChild(a)}).catch(function(){})})();`;
  return new Response(js, { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=60", "access-control-allow-origin": "*" } });
}
