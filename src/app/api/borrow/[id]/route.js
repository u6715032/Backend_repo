import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getClientPromise } from "@/lib/mongodb";
import { corsHeaders } from "@/lib/cors";
import { requireAuth } from "@/lib/auth";

// FIX (exam): Update borrow request status.
// - ADMIN can set: ACCEPTED, CANCEL-ADMIN
// - USER can set: CANCEL-USER (only their own requests)
// When ADMIN sets ACCEPTED: decrease book quantity by 1 (if available).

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
  const p = context?.params ? await context.params : null; // Next 16
  return p?.id;
}

export async function PATCH(req, context) {
  try {
    const user = await requireAuth(req);

    const id = await getIdFromContext(context);
    const reqOid = toObjectId(id);
    if (!reqOid) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400, headers: corsHeaders });
    }

    const body = await req.json();
    const { status } = body || {};

    const allowedStatuses = ["ACCEPTED", "CANCEL-ADMIN", "CANCEL-USER"];
    if (!allowedStatuses.includes(status)) {
      return NextResponse.json(
        { error: `Invalid status. Allowed: ${allowedStatuses.join(", ")}` },
        { status: 400, headers: corsHeaders }
      );
    }

    const client = await getClientPromise();
    const db = client.db();

    const existing = await db.collection("borrow_requests").findOne({ _id: reqOid });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: corsHeaders });
    }

    // Permissions
    if (user.role === "ADMIN") {
      // ADMIN can ACCEPTED or CANCEL-ADMIN
      if (status === "CANCEL-USER") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: corsHeaders });
      }
    } else {
      // USER can only cancel own request
      if (existing.userId !== user.userId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: corsHeaders });
      }
      if (status !== "CANCEL-USER") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: corsHeaders });
      }
    }

    // If ACCEPTED, decrease book quantity if possible
    if (user.role === "ADMIN" && status === "ACCEPTED") {
      const bookOid = toObjectId(existing.bookId);
      if (!bookOid) {
        return NextResponse.json({ error: "Invalid bookId on request" }, { status: 500, headers: corsHeaders });
      }

      const book = await db.collection("books").findOne({ _id: bookOid });
      if (!book || book.status === "DELETED") {
        return NextResponse.json({ error: "Book not found" }, { status: 404, headers: corsHeaders });
      }

      if (Number(book.quantity) <= 0) {
        // Mark request as closed-no-available
        await db.collection("borrow_requests").updateOne(
          { _id: reqOid },
          { $set: { status: "CLOSE-NO-AVAILABLE-BOOK", updatedAt: new Date() } }
        );

        const updated = await db.collection("borrow_requests").findOne({ _id: reqOid });
        return NextResponse.json(updated, { status: 200, headers: corsHeaders });
      }

      // Decrement quantity
      await db.collection("books").updateOne(
        { _id: bookOid, quantity: { $gt: 0 } },
        { $inc: { quantity: -1 }, $set: { updatedAt: new Date() } }
      );
    }

    // Update request status
    await db.collection("borrow_requests").updateOne(
      { _id: reqOid },
      { $set: { status, updatedAt: new Date() } }
    );

    const updated = await db.collection("borrow_requests").findOne({ _id: reqOid });
    return NextResponse.json(updated, { status: 200, headers: corsHeaders });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Internal Server Error" },
      { status: err?.status || 500, headers: corsHeaders }
    );
  }
}