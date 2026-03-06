import { NextResponse } from "next/server";
import { corsHeaders } from "@/lib/cors";

// FIX (exam): JWT is stateless. Logout can be handled client-side by deleting token.
export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function POST() {
  return NextResponse.json({ message: "Logout successful" }, { status: 200, headers: corsHeaders });
}