import {randomBytes} from "node:crypto";
import {ApiError} from "./githubService.js";

let model = null;
const memory = []; // Development only; nothing written to a local JSON file.
export let storageMode = "memory";

export async function initializeStore() {
  if (process.env.MONGODB_URI) {
    const mongoose = (await import("mongoose")).default;
    await mongoose.connect(process.env.MONGODB_URI, {serverSelectionTimeoutMS: 10000, ...(process.env.VERCEL ? {maxPoolSize:5, minPoolSize:0} : {})});
    model = (await import("../models/Analysis.js")).default;
    await model.init();
    storageMode = "mongodb";
  }
}

function scope(session) {
  if (!session || !/^[a-f0-9]{64}$/.test(session.id || "") ||
      !(session.expiresAt instanceof Date) || !Number.isFinite(session.expiresAt.getTime()) ||
      session.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(401, "Your temporary session has expired. Refresh to start a new session.");
  }
  if (session.kind === "account") {
    if (!/^[a-f0-9]{24}$/.test(session.accountId || "")) throw new ApiError(401,"Account session is invalid.");
    return {accountId:session.accountId,sessionId:{$exists:false}};
  }
  return {sessionId: session.id, accountId:{$exists:false}, expiresAt: {$gt: new Date()}};
}
function prune() {
  const now = Date.now();
  for (let i = memory.length - 1; i >= 0; i--) {
    if (memory[i].expiresAt && memory[i].expiresAt.getTime() <= now) memory.splice(i, 1);
  }
}
function publicReport(item) {
  if (!item) return null;
  const {sessionId, accountId, expiresAt, __v, files, metadataComplete, ...safe} = item;
  return safe;
}
function owned(item,session) {
  return session.kind === "account"
    ? item.accountId===session.accountId && !item.sessionId
    : item.sessionId===session.id && !item.accountId && item.expiresAt>new Date();
}
function summary(item) {
  const {_id, repository, analysisMode, branch, pullRequestNumber, pullRequestTitle,
    riskScore, riskLevel, totalFindings, createdAt, isDemo, aiStatus} = item;
  return {_id, repository, analysisMode, branch, pullRequestNumber, pullRequestTitle,
    riskScore, riskLevel, totalFindings, createdAt, isDemo, aiStatus};
}

export async function saveReport(session, report) {
  scope(session);
  const safe = publicReport(report);
  const item = {...safe, ...(session.kind === "account" ? {accountId:session.accountId} : {sessionId:session.id,expiresAt:session.expiresAt})};
  if (model) return publicReport((await model.create(item)).toObject());
  prune();
  const entry = {...item, _id: randomBytes(12).toString("hex"), createdAt: new Date().toISOString()};
  memory.unshift(entry);
  // The development fallback is bounded; production uses MongoDB.
  if (memory.length > 500) memory.length = 500;
  return publicReport(entry);
}
export async function listReports(session) {
  const filter = scope(session);
  prune();
  const items = model ? await model.find(filter).sort({createdAt: -1}).limit(500).lean()
    : memory.filter(x => owned(x,session)).slice(0, 500);
  return items.map(summary);
}
export async function getReport(session, id) {
  const filter = scope(session);
  prune();
  const item = model ? await model.findOne({...filter, _id: id}).lean()
    : memory.find(x => owned(x,session) && x._id === id);
  return publicReport(item);
}
export async function deleteReport(session, id) {
  const filter = scope(session);
  if (model) return Boolean(await model.findOneAndDelete({...filter, _id: id}));
  prune();
  const i = memory.findIndex(x => owned(x,session) && x._id === id);
  if (i < 0) return false;
  memory.splice(i, 1);
  return true;
}
