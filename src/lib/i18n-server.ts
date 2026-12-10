import { cookies, headers } from "next/headers";
import { detectLang, LANG_COOKIE, translate } from "./i18n";

export async function getLang() {
  return detectLang((await cookies()).get(LANG_COOKIE)?.value, (await headers()).get("accept-language"));
}
export async function getT() {
  const lang = await getLang();
  return (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
}
