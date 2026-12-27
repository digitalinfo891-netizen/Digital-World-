import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  matcher: ["/(en|gu|hi|mr|pa|te|ta)/:path*"],
};
