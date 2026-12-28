import mongoose from "mongoose";
const schema=new mongoose.Schema({
  repository:{type:String,required:true},repositoryUrl:String,pullRequestNumber:Number,pullRequestTitle:String,
  headSha:String,author:String,prUrl:String,additions:Number,deletions:Number,changedFiles:Number,testFilesChanged:Boolean,
  isDemo:Boolean,riskScore:Number,riskLevel:String,riskBreakdown:mongoose.Schema.Types.Mixed,
  findings:[mongoose.Schema.Types.Mixed],totalFindings:Number,analysisCoverage:mongoose.Schema.Types.Mixed,
  aiStatus:String,aiSummary:String,aiRecommendations:[mongoose.Schema.Types.Mixed],status:String
},{timestamps:true,strict:true});
schema.index({createdAt:-1});
export default mongoose.model("Analysis",schema);
