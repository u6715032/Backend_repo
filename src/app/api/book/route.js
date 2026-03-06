import { NextResponse } from "next/server";
import { getClientPromise } from "@/lib/mongodb";
import { corsHeaders } from "@/lib/cors";
import { requireAuth } from "@/lib/auth";

// FIX (exam): Implement list/create book API required by paper.

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

export async function GET(req) {
  try {
    const user = await requireAuth(req);

    const { searchParams } = new URL(req.url);
    const title = searchParams.get("title");
    const author = searchParams.get("author");

    const filter = {};
    if (title) filter.title = { $regex: title, $options: "i" };
    if (author) filter.author = { $regex: author, $options: "i" };

    // USER can't see deleted; ADMIN can
    if (user.role !== "ADMIN") {
      filter.status = { $ne: "DELETED" };
    }

    const client = await getClientPromise();
    const db = client.db();

    const books = await db.collection("books").find(filter).toArray();
    return NextResponse.json(books, { status: 200, headers: corsHeaders });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Internal Server Error" },
      { status: err?.status || 500, headers: corsHeaders }
    );
  }
}

export async function POST(req) {
  try {
    const user = await requireAuth(req);
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: corsHeaders });
    }

    const body = await req.json();
    const { title, author, quantity, location } = body || {};

    if (!title || !author || quantity === undefined || !location) {
      return NextResponse.json(
        { error: "Missing required fields: title, author, quantity, location" },
        { status: 400, headers: corsHeaders }
      );
    }

    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty < 0) {
      return NextResponse.json({ error: "quantity must be >= 0" }, { status: 400, headers: corsHeaders });
    }

    const client = await getClientPromise();
    const db = client.db();

    const doc = {
      title: String(title).trim(),
      author: String(author).trim(),
      quantity: qty,
      location: String(location).trim(),
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await db.collection("books").insertOne(doc);
    return NextResponse.json({ _id: result.insertedId, ...doc }, { status: 201, headers: corsHeaders });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Internal Server Error" },
      { status: err?.status || 500, headers: corsHeaders }
    );
  }
}