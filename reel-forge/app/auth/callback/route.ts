import { NextResponse, type NextRequest } from "next/server";
import { getSafeRedirectPath } from "@/lib/supabase/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const nextPath = getSafeRedirectPath(request.nextUrl.searchParams.get("next"));

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(new URL(nextPath, request.url));
    }

    console.error("Supabase auth callback failed:", error.message);
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("authError", "confirmation");
  return NextResponse.redirect(loginUrl);
}
