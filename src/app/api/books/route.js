import { NextResponse } from "next/server";
import { corsHeaders } from "@/lib/cors";
import * as bookRoute from "../book/route";

// FIX (exam): Add OPTIONS for CORS preflight on /api/books alias route.

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

export async function GET(request) {
  return bookRoute.GET(request);
}

export async function POST(request) {
  return bookRoute.POST(request);
}