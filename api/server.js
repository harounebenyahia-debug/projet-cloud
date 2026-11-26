const express = require("express");
const os = require("os");
const { MongoClient, ObjectId } = require("mongodb");
const { createClient } = require("redis");

const PORT = process.env.PORT || 3000;
const MONGO_URL = process.env.MONGO_URL || "mongodb://mongo:27017/tasksdb";
const REDIS_URL = process.env.REDIS_URL || "redis://redis:6379";

const app = express();
app.use(express.json());

let tasks, redis;

async function retry(fn, name) {
  for (let i = 1; i <= 30; i++) {
    try { return await fn(); }
    catch (e) { console.log(`[${name}] attente (${i}/30): ${e.message}`); await new Promise(r => setTimeout(r, 2000)); }
  }
  throw new Error(`${name} indisponible`);
}

// Sante : utilisee par les probes Kubernetes / healthcheck Docker
app.get("/api/health", (_req, res) => res.json({ status: "ok", pod: os.hostname() }));

// Compteur de visites (Redis) + nom du conteneur/pod qui repond (demo scalabilite)
app.get("/api/info", async (_req, res) => {
  const visits = await redis.incr("visits");
  res.json({ visits, served_by: os.hostname() });
});

app.get("/api/tasks", async (_req, res) => {
  const list = await tasks.find().sort({ _id: -1 }).toArray();
  res.json(list);
});

app.post("/api/tasks", async (req, res) => {
  const title = (req.body.title || "").trim();
  if (!title) return res.status(400).json({ error: "title requis" });
  const r = await tasks.insertOne({ title, createdAt: new Date() });
  res.status(201).json({ _id: r.insertedId, title });
});

app.delete("/api/tasks/:id", async (req, res) => {
  await tasks.deleteOne({ _id: new ObjectId(req.params.id) });
  res.status(204).end();
});

(async () => {
  const mongo = await retry(() => MongoClient.connect(MONGO_URL), "mongo");
  tasks = mongo.db().collection("tasks");
  redis = createClient({ url: REDIS_URL });
  await retry(() => redis.connect(), "redis");
  app.listen(PORT, () => console.log(`API sur le port ${PORT}`));
})().catch(e => { console.error(e); process.exit(1); });