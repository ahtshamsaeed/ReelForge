import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const { url, publishableKey } = getSupabaseConfig();
  let supabaseResponse = NextResponse.next({ request });
  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
        for (const [name, value] of Object.entries(headers)) {
          supabaseResponse.headers.set(name, value);
        }
      },
    },
  });

  const { data, error } = await supabase.auth.getClaims();
  if (error && error.name !== "AuthSessionMissingError") {
    throw error;
  }

  supabaseResponse.headers.set("Cache-Control", "private, no-store");
  const authenticated = Boolean(data?.claims?.sub);
  const pathname = request.nextUrl.pathname;
  const isAuthPage = pathname === "/login" || pathname === "/signup";
  const isProtectedPage =
    pathname === "/dashboard" ||
    pathname.startsWith("/topics") ||
    pathname.startsWith("/create") ||
    pathname.startsWith("/editor") ||
    pathname.startsWith("/calendar") ||
    pathname.startsWith("/settings") ||
    pathname === "/reset-password";

  if (!authenticated && isProtectedPage) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.search = "";
    redirectUrl.searchParams.set(
      "next",
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
    );
    return copyAuthResponse(supabaseResponse, NextResponse.redirect(redirectUrl));
  }

  if (authenticated && isAuthPage) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/dashboard";
    redirectUrl.search = "";
    return copyAuthResponse(supabaseResponse, NextResponse.redirect(redirectUrl));
  }

  return supabaseResponse;
}

function copyAuthResponse(source: NextResponse, destination: NextResponse) {
  for (const cookie of source.cookies.getAll()) {
    destination.cookies.set(cookie);
  }
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = source.headers.get(header);
    if (value) {
      destination.headers.set(header, value);
    }
  }
  return destination;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/topics/:path*",
    "/create/:path*",
    "/editor/:path*",
    "/calendar/:path*",
    "/settings/:path*",
    "/login",
    "/signup",
    "/reset-password",
    "/auth/callback",
  ],
};
