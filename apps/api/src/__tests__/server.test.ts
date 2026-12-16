import { afterAll, describe, expect, it } from "@jest/globals";
import supertest from "supertest";

import { createApp } from "../app.ts";
import { prisma } from "../lib/prisma.ts";

describe("Workbench API", () => {
  const app = createApp();

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("returns API information from the root route", async () => {
    const response = await supertest(app).get("/").expect(200);

    expect(response.body).toMatchObject({
      success: true,
      data: {
        name: "Workbench API",
        version: "1.0.0",
      },
    });
  });

  it("returns a healthy status when PostgreSQL is available", async () => {
    const response = await supertest(app)
      .get("/api/v1/health")
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe("ok");
    expect(response.body.data.database).toBe("connected");
    expect(typeof response.body.data.timestamp).toBe("string");
  });

  it("returns a greeting from the versioned hello route", async () => {
    const response = await supertest(app)
      .get("/api/v1/hello/Saveen")
      .expect(200);

    expect(response.body.data.message).toBe("Hello, Saveen!");
  });

  it("keeps the original status endpoint available", async () => {
    const response = await supertest(app).get("/status").expect(200);

    expect(response.body.ok).toBe(true);
  });

  it("keeps the original message endpoint available", async () => {
    const response = await supertest(app).get("/message/jared").expect(200);

    expect(response.body.message).toBe("hello jared");
  });

  it("returns 401 for a protected route without an access token", async () => {
    const response = await supertest(app).get("/api/v1/auth/me").expect(401);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });


  it("serves the public feed without requiring an access token", async () => {
    const response = await supertest(app)
      .get("/api/v1/posts?limit=10")
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(Array.isArray(response.body.data.items)).toBe(true);
    expect(response.body.data.items).toEqual(
      [...response.body.data.items].sort((a: { createdAt: string }, b: { createdAt: string }) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    );
  });

  it("validates registration input before reaching the database", async () => {
    const response = await supertest(app)
      .post("/api/v1/auth/register")
      .send({
        name: "A",
        email: "not-an-email",
        password: "short",
      })
      .expect(400);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects an untrusted origin", async () => {
    const response = await supertest(app)
      .get("/api/v1")
      .set("Origin", "https://untrusted.example")
      .expect(403);

    expect(response.body.error.code).toBe("CORS_ORIGIN_REJECTED");
  });

  it("returns a consistent 404 response for unknown routes", async () => {
    const response = await supertest(app)
      .get("/api/v1/does-not-exist")
      .expect(404);

    expect(response.body).toMatchObject({
      success: false,
      message: "Route not found: GET /api/v1/does-not-exist",
    });
  });

  it("returns a 400 response for malformed JSON", async () => {
    const response = await supertest(app)
      .post("/api/v1/example")
      .set("Content-Type", "application/json")
      .send("{")
      .expect(400);

    expect(response.body.success).toBe(false);
  });
});
