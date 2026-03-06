import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getClientPromise } from "@/lib/mongodb";
import { corsHeaders } from "@/lib/cors";
import { requireAuth } from "@/lib/auth";

// FIX (exam): Next.js 16 dynamic route params are a Promise -> must await before using.
// FIX (exam): PATCH/DELETE use updateOne + findOne for reliable results across drivers.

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

async function getIdFromContext(context) {
  // Next.js 16: context.params is a Promise
  const p = context?.params ? await context.params : null;
  return p?.id;
}

export async function GET(req, context) {
  try {
    const user = await requireAuth(req);

    const id = await getIdFromContext(context);
    const oid = toObjectId(id);
    if (!oid) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400, headers: corsHeaders });
    }

    const client = await getClientPromise();
    const db = client.db();

    const book = await db.collection("books").findOne({ _id: oid });
    if (!book) {
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: corsHeaders });
    }

    // USER can't access deleted book
    if (user.role !== "ADMIN" && book.status === "DELETED") {
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: corsHeaders });
    }

    return NextResponse.json(book, { status: 200, headers: corsHeaders });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Internal Server Error" },
      { status: err?.status || 500, headers: corsHeaders }
    );
  }
}

export async function PATCH(req, context) {
  try {
    const user = await requireAuth(req);
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: corsHeaders });
    }

    const id = await getIdFromContext(context);
    const oid = toObjectId(id);
    if (!oid) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400, headers: corsHeaders });
    }

    const body = await req.json();

    const update = {};
    if (body?.title !== undefined) update.title = String(body.title).trim();
    if (body?.author !== undefined) update.author = String(body.author).trim();
    if (body?.location !== undefined) update.location = String(body.location).trim();

    if (body?.quantity !== undefined) {
      const qty = Number(body.quantity);
      if (!Number.isFinite(qty) || qty < 0) {
        return NextResponse.json({ error: "quantity must be >= 0" }, { status: 400, headers: corsHeaders });
      }
      update.quantity = qty;
    }

    update.updatedAt = new Date();

    const client = await getClientPromise();
    const db = client.db();

    const result = await db.collection("books").updateOne({ _id: oid }, { $set: update });
    if (!result.matchedCount) {
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: corsHeaders });
    }

    const book = await db.collection("books").findOne({ _id: oid });
    return NextResponse.json(book, { status: 200, headers: corsHeaders });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Internal Server Error" },
      { status: err?.status || 500, headers: corsHeaders }
    );
  }
}

export async function DELETE(req, context) {
  try {
    const user = await requireAuth(req);
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: corsHeaders });
    }

    const id = await getIdFromContext(context);
    const oid = toObjectId(id);
    if (!oid) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400, headers: corsHeaders });
    }

    const client = await getClientPromise();
    const db = client.db();

    const result = await db.collection("books").updateOne(
      { _id: oid },
      { $set: { status: "DELETED", updatedAt: new Date() } }
    );

    if (!result.matchedCount) {
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: corsHeaders });
    }

    const book = await db.collection("books").findOne({ _id: oid });
    return NextResponse.json({ message: "Deleted (soft)", book }, { status: 200, headers: corsHeaders });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Internal Server Error" },
      { status: err?.status || 500, headers: corsHeaders }
    );
  }
}