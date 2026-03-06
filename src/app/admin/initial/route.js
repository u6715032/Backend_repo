import { ensureIndexes } from "@/lib/ensureIndexes";
import { getClientPromise } from "@/lib/mongodb";
import { NextResponse } from "next/server";
import bcrypt from "bcrypt";

// FIX (exam): Seed required users for testing and ensure indexes.
// Required accounts:
// - admin@test.com / admin123 (ADMIN)
// - user@test.com / user123 (USER)

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const challenge = searchParams.get("pass") ?? false;

  if (!challenge) {
    return NextResponse.json({ message: "Invalid usage" }, { status: 400 });
  }

  const pass = process.env.ADMIN_SETUP_PASS;
  if (challenge != pass) {
    return NextResponse.json({ message: "Admin password incorrect" }, { status: 400 });
  }

  await ensureIndexes();

  const client = await getClientPromise();
  const db = client.db();

  const usersCol = db.collection("users");

  // Upsert admin
  const adminEmail = "admin@test.com";
  const adminPass = "admin123";
  const adminHash = await bcrypt.hash(adminPass, 10);

  
  await usersCol.updateOne(
    { email: adminEmail },
    {
      $setOnInsert: {
        email: adminEmail,
        passwordHash: adminHash,
        role: "ADMIN",
        createdAt: new Date(),
      },
      $set: {
        updatedAt: new Date(),
      },
    },
    { upsert: true }
  );

  // Upsert user
  const userEmail = "user@test.com";
  const userPass = "user123";
  const userHash = await bcrypt.hash(userPass, 10);

  
  await usersCol.updateOne(
    { email: userEmail },
    {
      $setOnInsert: {
        email: userEmail,
        passwordHash: userHash,
        role: "USER",
        createdAt: new Date(),
      },
      $set: {
        updatedAt: new Date(),
      },
    },
    { upsert: true }
  );

  return NextResponse.json({ message: "Indexes ensured + users seeded" }, { status: 200 });
}