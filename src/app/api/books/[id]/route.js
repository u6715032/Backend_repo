import { NextResponse } from "next/server";
import { corsHeaders } from "@/lib/cors";
import * as bookIdRoute from "../../book/[id]/route";

// FIX (exam): Add OPTIONS for CORS preflight on /api/books/:id alias route.

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

export async function GET(request, context) {
  return bookIdRoute.GET(request, context);
}

export async function PATCH(request, context) {
  return bookIdRoute.PATCH(request, context);
}

export async function DELETE(request, context) {
  return bookIdRoute.DELETE(request, context);
}