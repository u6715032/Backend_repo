import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getClientPromise } from "@/lib/mongodb";
import { corsHeaders } from "@/lib/cors";
import { requireAuth } from "@/lib/auth";

// FIX (exam): Implement Borrow APIs:
// - GET /api/borrow  (ADMIN: all, USER: only own)
// - POST /api/borrow (Create request, status INIT or CLOSE-NO-AVAILABLE-BOOK)

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

function toObjectId(id) {
  try {
    return new ObjectId(id);
  } catch {
    return null;
  }
}

export async function GET(req) {
  try {
    const user = await requireAuth(req);

    const client = await getClientPromise();
    const db = client.db();

    const filter = user.role === "ADMIN" ? {} : { userId: user.userId };
    const requests = await db
      .collection("borrow_requests")
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json(requests, { status: 200, headers: corsHeaders });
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

    // Allow USER (and ADMIN if you want). Usually USER makes requests.
    const body = await req.json();
    const { bookId, targetDate } = body || {};

    if (!bookId || !targetDate) {
      return NextResponse.json(
        { error: "Missing required fields: bookId, targetDate" },
        { status: 400, headers: corsHeaders }
      );
    }

    const oid = toObjectId(bookId);
    if (!oid) {
      return NextResponse.json({ error: "Invalid bookId" }, { status: 400, headers: corsHeaders });
    }

    const client = await getClientPromise();
    const db = client.db();

    const book = await db.collection("books").findOne({ _id: oid });
    if (!book) {
      return NextResponse.json({ error: "Book not found" }, { status: 404, headers: corsHeaders });
    }

    // Users cannot borrow deleted books
    if (book.status === "DELETED") {
      return NextResponse.json({ error: "Book not found" }, { status: 404, headers: corsHeaders });
    }

    const hasStock = Number(book.quantity) > 0;

    const doc = {
      userId: user.userId,
      bookId: String(book._id),
      bookTitle: book.title,
      bookAuthor: book.author,
      createdAt: new Date(),
      targetDate: new Date(targetDate),
      status: hasStock ? "INIT" : "CLOSE-NO-AVAILABLE-BOOK",
    };

    const result = await db.collection("borrow_requests").insertOne(doc);

    return NextResponse.json(
      { _id: result.insertedId, ...doc },
      { status: 201, headers: corsHeaders }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Internal Server Error" },
      { status: err?.status || 500, headers: corsHeaders }
    );
  }
}