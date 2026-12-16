import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import supertest from "supertest";

import { createApp } from "../app.ts";
import { prisma } from "../lib/prisma.ts";

const runDatabaseTests = process.env.RUN_DB_TESTS === "true";
const databaseSuite = runDatabaseTests ? describe : describe.skip;

databaseSuite("Workbench persistent platform flows", () => {
  const app = createApp();
  const unique = randomUUID();
  const firstEmail = `workbench-first-${unique}@example.test`;
  const secondEmail = `workbench-second-${unique}@example.test`;
  const password = "A-strong-test-password-2026";

  let firstUserId = "";
  let secondUserId = "";
  let firstAccessToken = "";
  let secondAccessToken = "";
  let secondRefreshCookie = "";
  let postId = "";
  let commentId = "";
  let conversationId = "";

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    const first = await supertest(app)
      .post("/api/v1/auth/register")
      .send({
        name: "Integration User One",
        email: firstEmail,
        password,
      })
      .expect(201);

    const second = await supertest(app)
      .post("/api/v1/auth/register")
      .send({
        fullName: "Integration User Two",
        email: secondEmail,
        password,
      })
      .expect(201);

    firstUserId = first.body.data.user.id;
    secondUserId = second.body.data.user.id;
    firstAccessToken = first.body.data.accessToken;
    secondAccessToken = second.body.data.accessToken;
    const setCookieHeader = second.headers["set-cookie"];
    const secondCookies = Array.isArray(setCookieHeader)
      ? setCookieHeader
      : setCookieHeader
        ? [setCookieHeader]
        : [];
    const refreshCookie = secondCookies.find((cookie) => cookie.startsWith("workbench_refresh="));
    expect(refreshCookie).toBeDefined();
    secondRefreshCookie = refreshCookie!.split(";")[0];

    expect(first.body.data.user.email).toBe(firstEmail);
    expect(first.body.data.user.passwordHash).toBeUndefined();
    expect(first.headers["set-cookie"]).toBeDefined();
  });

  afterAll(async () => {
    if (firstUserId || secondUserId) {
      await prisma.user.deleteMany({
        where: { id: { in: [firstUserId, secondUserId].filter(Boolean) } },
      });
    }
    await prisma.$disconnect();
  });

  it("persists feed, social, notifications and direct-message operations", async () => {
    const createdPost = await supertest(app)
      .post("/api/v1/posts")
      .set(auth(firstAccessToken))
      .send({
        content: "Building a durable Workbench platform #backend #postgresql",
      })
      .expect(201);

    postId = createdPost.body.data.post.id;
    expect(createdPost.body.data.post.content).toContain("#postgresql");

    await supertest(app)
      .post(`/api/v1/posts/${postId}/like`)
      .set(auth(secondAccessToken))
      .expect(201);

    const createdComment = await supertest(app)
      .post(`/api/v1/posts/${postId}/comments`)
      .set(auth(secondAccessToken))
      .send({ content: "This is a persistent comment." })
      .expect(201);

    commentId = createdComment.body.data.comment.id;

    await supertest(app)
      .post(`/api/v1/posts/${postId}/comments`)
      .set(auth(firstAccessToken))
      .send({
        content: "This is a reply.",
        parentId: commentId,
      })
      .expect(201);

    const commentList = await supertest(app)
      .get(`/api/v1/posts/${postId}/comments`)
      .set(auth(firstAccessToken))
      .expect(200);

    expect(commentList.body.data.items[0].replies).toHaveLength(1);

    await supertest(app)
      .post(`/api/v1/posts/${postId}/reshare`)
      .set(auth(secondAccessToken))
      .send({ content: "Sharing this with my network." })
      .expect(201);

    await supertest(app)
      .post(`/api/v1/posts/${postId}/report`)
      .set(auth(secondAccessToken))
      .send({ reason: "SPAM", details: "Integration report." })
      .expect(201);

    await supertest(app)
      .post(`/api/v1/posts/comments/${commentId}/report`)
      .set(auth(firstAccessToken))
      .send({ reason: "OTHER" })
      .expect(201);

    await supertest(app)
      .post(`/api/v1/users/${firstUserId}/follow`)
      .set(auth(secondAccessToken))
      .expect(201);

    const search = await supertest(app)
      .get("/api/v1/search?q=postgresql")
      .set(auth(firstAccessToken))
      .expect(200);

    expect(search.body.data.posts.some((post: { id: string }) => post.id === postId)).toBe(true);

    const notifications = await supertest(app)
      .get("/api/v1/notifications")
      .set(auth(firstAccessToken))
      .expect(200);

    expect(notifications.body.data.unreadCount).toBeGreaterThan(0);

    const conversation = await supertest(app)
      .post("/api/v1/conversations")
      .set(auth(firstAccessToken))
      .send({ participantId: secondUserId })
      .expect(201);

    conversationId = conversation.body.data.conversation.id;

    const sentMessage = await supertest(app)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set(auth(secondAccessToken))
      .send({ content: "Persistent integration message." })
      .expect(201);

    const messageId = sentMessage.body.data.message.id;

    const conversationList = await supertest(app)
      .get("/api/v1/conversations")
      .set(auth(firstAccessToken))
      .expect(200);

    expect(
      conversationList.body.data.items.find(
        (item: { id: string }) => item.id === conversationId,
      )?.unreadCount,
    ).toBe(1);

    await supertest(app)
      .post(`/api/v1/conversations/${conversationId}/read`)
      .set(auth(firstAccessToken))
      .expect(200);

    await supertest(app)
      .patch(`/api/v1/messages/${messageId}`)
      .set(auth(secondAccessToken))
      .send({ content: "Edited persistent message." })
      .expect(200);

    const history = await supertest(app)
      .get(`/api/v1/conversations/${conversationId}/messages`)
      .set(auth(firstAccessToken))
      .expect(200);

    expect(history.body.data.items.at(-1).content).toBe("Edited persistent message.");

    const stats = await supertest(app)
      .get("/api/v1/users/me/stats")
      .set(auth(firstAccessToken))
      .expect(200);

    expect(stats.body.data.posts).toBeGreaterThanOrEqual(1);
    expect(stats.body.data.followers).toBeGreaterThanOrEqual(1);

    const rotated = await supertest(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", secondRefreshCookie)
      .expect(200);

    expect(rotated.body.data.accessToken).toBeDefined();

    // Reusing the old cookie revokes its token family and invalidates access JWTs.
    await supertest(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", secondRefreshCookie)
      .expect(401);

    await supertest(app)
      .get("/api/v1/auth/me")
      .set(auth(secondAccessToken))
      .expect(401);

    await supertest(app)
      .post("/api/v1/auth/logout-all")
      .set(auth(firstAccessToken))
      .expect(200);

    await supertest(app)
      .get("/api/v1/auth/me")
      .set(auth(firstAccessToken))
      .expect(401);
  });
});
