import mongoose from "mongoose";

const schema = new mongoose.Schema({
  sessionId: {type: String, select: false},
  accountId: {type: String, select: false},
  expiresAt: {type: Date, select: false},
  repository: {type: String, required: true},
  repositoryUrl: String,
  analysisMode: {type: String, enum: ["pr", "branch"], default: "pr"},
  branch: String, branchUrl: String, branchFileCount: Number,
  branchEligibleFiles: Number, branchExcludedFiles: Number,
  pullRequestNumber: Number, pullRequestTitle: String,
  headSha: String, author: String, prUrl: String,
  additions: Number, deletions: Number, changedFiles: Number, testFilesChanged: Boolean,
  isDemo: Boolean, riskScore: Number, riskLevel: String,
  riskBreakdown: mongoose.Schema.Types.Mixed,
  findings: [mongoose.Schema.Types.Mixed], totalFindings: Number,
  analysisCoverage: mongoose.Schema.Types.Mixed,
  aiStatus: String, aiSummary: String,
  aiRecommendations: [mongoose.Schema.Types.Mixed], status: String
}, {timestamps: true, strict: true});
schema.index({accountId: 1, createdAt: -1});
schema.index({sessionId: 1, createdAt: -1});
schema.index({expiresAt: 1}, {expireAfterSeconds: 0});
export default mongoose.model("Analysis", schema);
