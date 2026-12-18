const request = require("supertest");
const bcrypt = require("bcryptjs");
const app = require("../app");
const User = require("../models/User");
const PG = require("../models/PG");
const Room = require("../models/Room");
const Complaint = require("../models/Complaint");

const makeUser = async (email, role = "owner", extra = {}) => {
  const password = await bcrypt.hash("password123", 10);
  const user = await User.create({ name: email, email, password, role, ...extra });
  const login = await request(app).post("/api/auth/login").send({ email, password: "password123" });
  return { user, token: login.body.token };
};
const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe("Cross-tenant authorization (IDOR) regressions", () => {
  let a, b, pg, room;
  beforeEach(async () => {
    a = await makeUser("a@test.com");
    b = await makeUser("b@test.com");
    pg = await PG.create({ name: "A's PG", address: "x", city: "c", owner: a.user._id });
    room = await Room.create({ roomNumber: "1", capacity: 2, rent: 5000, pg: pg._id });
  });

  it("blocks another owner from reading a PG's payments", async () => {
    const res = await request(app).get(`/api/payments/pg/${pg._id}`).set(auth(b.token));
    expect(res.statusCode).toBe(403);
  });

  it("blocks another owner from deleting a room", async () => {
    const res = await request(app).delete(`/api/rooms/${room._id}`).set(auth(b.token));
    expect(res.statusCode).toBe(403);
    expect(await Room.exists({ _id: room._id })).toBeTruthy();
  });

  it("blocks another owner from allocating residents into a room", async () => {
    const res = await request(app)
      .post(`/api/rooms/${room._id}/allocate`)
      .set(auth(b.token))
      .send({ residentEmail: "new@test.com", residentName: "New" });
    expect(res.statusCode).toBe(403);
  });

  it("blocks another owner from updating a complaint", async () => {
    const resident = await makeUser("r@test.com", "resident", { assignedPG: pg._id, assignedRoom: room._id });
    const complaint = await Complaint.create({ title: "t", description: "d", resident: resident.user._id, pg: pg._id });
    const res = await request(app).put(`/api/complaints/${complaint._id}/status`).set(auth(b.token)).send({ status: "resolved" });
    expect(res.statusCode).toBe(403);
  });

  it("blocks another owner from listing staff / expenses / announcements", async () => {
    for (const path of ["staff", "expenses", "announcements"]) {
      const res = await request(app).get(`/api/${path}/pg/${pg._id}`).set(auth(b.token));
      expect(res.statusCode).toBe(403);
    }
  });

  it("only lets residents of a PG review it", async () => {
    const outsider = await makeUser("out@test.com", "resident");
    const res = await request(app).put(`/api/reviews/pg/${pg._id}`).set(auth(outsider.token)).send({ rating: 5, comment: "nice" });
    expect(res.statusCode).toBe(403);

    const insider = await makeUser("in@test.com", "resident", { assignedPG: pg._id });
    const ok = await request(app).put(`/api/reviews/pg/${pg._id}`).set(auth(insider.token)).send({ rating: 4, comment: "good" });
    expect(ok.statusCode).toBe(201);
  });
});

describe("Auth hardening", () => {
  it("rejects access tokens of deactivated accounts", async () => {
    const { user, token } = await makeUser("gone@test.com", "resident");
    await User.findByIdAndUpdate(user._id, { isActive: false });
    const res = await request(app).get("/api/auth/me").set(auth(token));
    expect(res.statusCode).toBe(403);
  });

  it("strips Mongo operators from query strings (Express 5)", async () => {
    await PG.create({ name: "Findable", address: "x", city: "Pune", owner: (await makeUser("o@test.com")).user._id });
    const res = await request(app).get("/api/pg?city[$ne]=zzz");
    expect(res.statusCode).toBe(200);
  });

  it("treats search input as a literal string, not a regex", async () => {
    const res = await request(app).get("/api/pg?search=" + encodeURIComponent("(a+)+$"));
    expect(res.statusCode).toBe(200);
    expect(res.body.pgs).toEqual([]);
  });
});
